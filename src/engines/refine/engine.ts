import { createMatting } from '../matting/run'
import { Budget, Sources } from '../color/cache'
import { pause, type Execute } from '../color/tasks'
import { createQuick } from '../quick/engine'
import { at, tile, build, walk, disjoint, type Mask, type Tiles } from '../selection/mask'
import { scale } from '../transform/matrix'
import { readPlane, writePlane, resample } from '../selection/filters'
import { operation, workBox } from '../modify/pipeline'
import { protect } from '../modify/components'
import { plan, step, matteDefaults } from '../modify/settings'
import { correct } from '../modify/matte'
import { maps, range, gradients, decontaminate } from './analysis'
import { footprint, paint, quickOptions, stroke, enforce } from './brush'
import { hasColor, type Settings, type Analysis, type Job, type Reply, type Frame } from './model'
import type { Bounds } from '../../core/types/geometry'
import type { Read } from '../color/sample'
export function globalPlan(s: Settings) {
  return plan(
    [
      ...(s.islands ? [step('moIslands', { min: s.islands })] : []),
      ...(s.holes ? [step('moHoles', { max: s.holes })] : []),
      ...(s.noise ? [step('moOpen', { r: s.noise, shape: 'moDiamond' })] : []),
      ...(s.jagged ? [step('moSmooth', { r: s.jagged })] : []),
      ...(s.smooth
        ? [step('moSmooth', { r: Math.ceil(s.smooth / 5), amount: Math.min(100, s.smooth * 10) })]
        : []),
      ...(s.feather ? [step('moFeather', { r: s.feather })] : []),
      ...(s.contrast ? [step('moContrast', { amount: s.contrast })] : []),
      ...(s.shift
        ? [step('moShift', { shift: s.shift, relative: true, reference: s.radius || 10 })]
        : []),
    ],
    { thin: s.thin, protect: true },
  )
}
export async function globalMask(f: Frame, signal: AbortSignal) {
  const { working: m, fg, bg, settings } = f,
    p = globalPlan(settings)
  if (!p.steps.length || !m.count) return enforce(m, fg, bg)
  const { x, y, width: w, height: h } = workBox(m, p)
  let a: Uint8Array = readPlane(m, x, y, w, h)
  for (const s of p.steps) {
    signal.throwIfAborted()
    const next = operation(a, w, s, p)
    if (p.thin && a !== next && s.op !== 'moFeather' && s.op !== 'moContrast')
      protect(a, next, w, p)
    a = next
    await pause()
  }
  return enforce(writePlane(m, x, y, w, h, a), fg, bg)
}
const bounds = (b: Bounds, m: Mask, pad: number) => {
  const x = Math.max(0, b.x - pad),
    y = Math.max(0, b.y - pad)
  return {
    x,
    y,
    width: Math.min(m.width, b.x + b.width + pad) - x,
    height: Math.min(m.height, b.y + b.height + pad) - y,
  }
}
function plane(mask: Mask, b: Bounds) {
  return readPlane(mask, b.x, b.y, b.width, b.height)
}
function extract(a: Uint8Array, box: Bounds, b: Bounds) {
  const out = new Uint8Array(b.width * b.height)
  for (let y = 0; y < b.height; y++) {
    const j = (b.y - box.y + y) * box.width + b.x - box.x
    out.set(a.subarray(j, j + b.width), y * b.width)
  }
  return out
}
function mixed(m: Mask, b: Bounds) {
  let v = -1
  for (let y = b.y >> 8; y <= (b.y + b.height - 1) >> 8; y++)
    for (let x = b.x >> 8; x <= (b.x + b.width - 1) >> 8; x++) {
      const t = m.tiles[y * 32 + x] ?? m.base
      if (typeof t !== 'number' || (t !== 0 && t !== 255) || (v !== -1 && v !== t)) return true
      v = t
    }
  return false
}
type Context = {
  read: Read
  signal: AbortSignal
  progress: (n: number) => void
  cache: Budget<ReturnType<typeof gradients>>
  revision: string
}
async function analyze(
  q: Job,
  m: Mask,
  ctx: Context,
  pass: 'edge' | 'local' | 'color',
  brush?: Mask,
): Promise<Analysis> {
  const { frame: f, diagnostic: diag } = q,
    { read, signal, progress, cache } = ctx
  const local = pass === 'local',
    color = pass === 'color',
    s = { ...f.settings }
  if (!color) {
    s.decontaminate = false
    s.matte = 'smOff'
  }
  if (local) s.radius = q.stroke!.brush.radius
  if (color) {
    s.smart = false
    s.radius = s.reach
  }
  const pad = range(s) * 3 + 12
  const boxes: { id: number; b: Bounds }[] = []
  const tiles: Tiles = {},
    guides: Tiles = {}
  const patches: Analysis['patches'] = []
  let pixels = 0,
    bytes = 0
  walk(m, (id, x, y, width, height) => {
    const b = { x, y, width, height }
    if (brush && disjoint(brush.box, x, y, width, height)) return
    if (
      !mixed(m, bounds(b, m, range(s) + 2)) &&
      !(color && m.tiles[id] !== 0 && s.matte !== 'smOff')
    )
      return
    boxes.push({ id, b })
  })
  for (const [k, { id, b }] of boxes.entries()) {
    signal.throwIfAborted()
    const box = bounds(b, m, pad),
      a = plane(m, box),
      src = await read(box)
    const key = [ctx.revision, box.x, box.y, box.width, box.height].join('|')
    const g = cache.get(key) ?? cache.set(key, gradients(src), 4 * a.length)
    const map = maps(src, a, s, plane(f.fg, box), plane(f.bg, box), g)
    pixels += b.width * b.height
    if (!color) {
      const change = extract(map.estimate, box, b)
      if (brush) {
        const u = plane(brush, b),
          v = plane(m, b)
        for (let i = 0; i < u.length; i++)
          change[i] = Math.round(
            v[i]! + ((((change[i]! - v[i]!) * u[i]!) / 255) * q.stroke!.brush.strength) / 100,
          )
      }
      tiles[id] = change
      if (diag !== 'smOff' && !local) {
        const guide =
          diag === 'smHair'
            ? map.hair
            : diag === 'smDetail'
              ? map.detail
              : diag === 'smConfidence'
                ? map.confidence
                : map.labels
        guides[id] = extract(guide, box, b)
      }
    } else {
      const original = src.data,
        masked = original.slice()
      for (let i = 0; i < a.length; i++)
        masked[i * 4 + 3] = alpha(original[i * 4 + 3]!, a[i]!, q.finalAlpha)
      const corrected =
        s.matte === 'smOff'
          ? masked
          : correct({ ...src, data: masked }, s.matte, {
              ...matteDefaults,
              width: s.reach,
              sample: s.reach * 3,
              strength: s.amount,
            }).data
      if (s.decontaminate) decontaminate(src, a, map, s, corrected)
      const data = new Uint8ClampedArray(b.width * b.height * 4)
      let changed = false
      for (let y = 0; y < b.height; y++)
        for (let x = 0; x < b.width; x++) {
          const j = (x + y * b.width) * 4,
            i = (x + b.x - box.x + (y + b.y - box.y) * box.width) * 4
          if (
            !corrected[i + 3] ||
            (original[i] === corrected[i] &&
              original[i + 1] === corrected[i + 1] &&
              original[i + 2] === corrected[i + 2])
          )
            continue
          data[j] = corrected[i]!
          data[j + 1] = corrected[i + 1]!
          data[j + 2] = corrected[i + 2]!
          data[j + 3] = 255
          changed = true
        }
      if (changed) {
        bytes += data.byteLength
        if (bytes > 128 * 1024 ** 2) throw Error('tooLarge')
        patches.push({ ...b, data })
      }
    }
    progress((k + 1) / boxes.length)
    if (k % 3 === 0) await pause()
  }
  const mask = color ? m : build(m, m.base, (id) => tiles[id] ?? m.tiles[id])
  const guide =
    !color && diag !== 'smOff' && !local
      ? build(m, 0, (id) => guides[id] ?? (diag === 'moTrimap' ? (m.tiles[id] ?? m.base) : 0))
      : undefined
  return { mask, guide, patches, pixels, bytes: bytes + mask.bytes + (guide?.bytes ?? 0) }
}
export function alpha(src: number, coverage: number, final: boolean) {
  return final ? Math.min(src, coverage) : Math.round((src * coverage) / 255)
}
// Slider preview is a separate, non-committable mask. Only size-based settings change units.
export function reducedFrame(f: Frame, k: number): Frame {
  const { working: m, settings: s } = f
  const size = { width: Math.ceil(m.width / k), height: Math.ceil(m.height / k) }
  const shrink = (mask: Mask) => resample(mask, size, scale(1 / k), 'nearest')
  const area = (n: number) => (n ? Math.max(1, Math.round(n / (k * k))) : 0)
  return {
    working: shrink(m),
    fg: shrink(f.fg),
    bg: shrink(f.bg),
    settings: {
      ...s,
      smooth: s.smooth / k,
      shift: s.shift / k,
      feather: s.feather / k,
      islands: area(s.islands),
      holes: area(s.holes),
      jagged: Math.round(s.jagged / k),
      noise: Math.round(s.noise / k),
    },
  }
}
export function createEngine(): Execute<Job, Reply> {
  const matting = createMatting(),
    quick = createQuick(),
    sources = new Sources(),
    cache = new Budget<ReturnType<typeof gradients>>(20 * 1024 ** 2)
  return async (q, read, progress, signal) => {
    const f = q.frame,
      s = f.settings,
      m = f.working,
      tool = q.stroke?.tool
    const context = (start: number, end: number): Context => ({
      read: sources.reader(read, q.sourceRevision),
      cache,
      revision: q.sourceRevision,
      signal,
      progress: (v) => progress(start + (end - start) * v),
    })
    await pause()
    signal.throwIfAborted()
    if (q.draftScale) {
      const mask = await globalMask(reducedFrame(f, q.draftScale), signal)
      return { result: { mask, bytes: mask.bytes, pixels: 0, patches: [] } }
    }
    if (q.stroke) {
      if (tool === 'smQuick') {
        const r = await quick(
          {
            doc: { width: m.width, height: m.height },
            old: m,
            source: q.sourceRevision,
            o: quickOptions(q.stroke.brush),
            strokes: [stroke(q.stroke)],
          },
          read,
          progress,
          signal,
        )
        return { frame: { ...f, working: r.mask } }
      }
      if (tool === 'smRefine') {
        const b = footprint(m, q.stroke)
        const r = await analyze(q, m, context(0, 1), 'local', b)
        return { frame: { ...f, working: r.mask } }
      }
      return { frame: paint(f, q.stroke) }
    }
    let result: Analysis = { mask: m, patches: [], pixels: 0, bytes: m.bytes }
    const guide = q.diagnostic !== 'smOff' && q.diagnostic !== 'smAffected'
    if (s.radius || (guide && !f.mat?.enabled) || s.smart) {
      result = await analyze(q, enforce(m, f.fg, f.bg), context(0, 0.5), 'edge')
      if (!s.radius && !s.smart) result.mask = m
    }
    if (f.mat?.enabled) {
      const ctx = context(0.5, 0.78)
      result = await matting(q, result.mask, ctx.read, signal, ctx.progress, cache)
    }
    progress(0.8)
    result.mask = await globalMask({ ...f, working: result.mask }, signal)
    if (f.detail?.count) {
      const keep = f.detail,
        mask = result.mask
      result.mask = build(mask, mask.base, (id, x, y, w, h) =>
        !(keep.tiles[id] ?? keep.base)
          ? mask.tiles[id]
          : tile(x, y, w, h, (u, v) => (at(keep, u, v) ? at(m, u, v) : at(mask, u, v))),
      )
    }
    progress(0.85)
    if (hasColor(s)) {
      const layer = await analyze(q, result.mask, context(0.85, 1), 'color')
      result.patches.push(...layer.patches)
      result.bytes += layer.bytes
      result.pixels += layer.pixels
    }
    progress(1)
    return { result }
  }
}
