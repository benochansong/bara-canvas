import type { Bounds } from '../../core/types/geometry'
import { build, walk, type Mask, type Tiles } from '../selection/mask'
import { readPlane } from '../selection/filters'
import { pause } from '../color/tasks'
import { Budget } from '../color/cache'
import type { Read } from '../color/sample'
import type { Analysis, Job, Patch } from '../refine/model'
import { gradients } from '../refine/analysis'
import { solve, colorizer } from './solve'
import { reach, search, u8, type Input } from './features'
import { analysisPlot, colors, type Stats } from './settings'
type Block = {
  unknown: number
  missing: number
  alpha: Uint8Array
  confidence: Uint8Array
  labels: Uint8Array
  initial: Uint8Array
  guide: Uint8Array
  patch?: Patch
  estimate?: Patch
}
function plane(m: Mask | undefined, b: Bounds) {
  return m ? readPlane(m, b.x, b.y, b.width, b.height) : new Uint8Array(b.width * b.height)
}
function crop(b: Bounds, m: Mask, k: number) {
  const x = Math.max(0, b.x - k),
    y = Math.max(0, b.y - k)
  return {
    x,
    y,
    width: Math.min(m.width, b.x + b.width + k) - x,
    height: Math.min(m.height, b.y + b.height + k) - y,
  }
}
function intersects(m: Mask | undefined, b: Bounds, edge = false) {
  if (!m?.count) return false
  let v = -1
  for (let y = b.y >> 8; y <= (b.y + b.height - 1) >> 8; y++)
    for (let x = b.x >> 8; x <= (b.x + b.width - 1) >> 8; x++) {
      const t = m.tiles[y * 32 + x] ?? m.base
      if (typeof t === 'number') {
        if (edge ? (t !== 0 && t !== 255) || (v !== -1 && t !== v) : !!t) return true
        v = t
        continue
      }
      // The overlap may cover only a uniform strip of a mixed neighbour.
      const left = x * 256,
        top = y * 256,
        w = Math.min(256, m.width - left)
      const right = Math.min(left + w, b.x + b.width) - left,
        bottom = Math.min(top + 256, b.y + b.height)
      for (let j = Math.max(top, b.y); j < bottom; j++) {
        const row = (j - top) * w
        for (let i = Math.max(left, b.x) - left; i < right; i++) {
          const value = t[row + i]!
          if (edge ? (value !== 0 && value !== 255) || (v !== -1 && value !== v) : !!value)
            return true
          v = value
        }
      }
    }
  return false
}
export function createMatting() {
  const cache = new Budget<Block>(32 * 1024 ** 2)
  return async (
    q: Job,
    m: Mask,
    read: Read,
    signal: AbortSignal,
    progress: (v: number) => void,
    texture: Budget<ReturnType<typeof gradients>>,
  ): Promise<Analysis> => {
    const start = performance.now(),
      f = q.frame,
      s = { ...f.mat! },
      prev = f.baseline
    if (q.final) s.quality = s.final
    const plot = analysisPlot(q.plot)
    const stats: Stats = {
      features: 0,
      trimap: 0,
      solve: 0,
      ms: 0,
      tiles: 0,
      cached: 0,
      peak: 0,
      unknown: 0,
      missing: 0,
      quality: s.quality,
      revision: q.revision,
    }
    const boxes: { id: number; b: Bounds }[] = [],
      patches: Patch[] = [],
      estimates: Patch[] = []
    const a: Tiles = {},
      conf: Tiles = {},
      tri: Tiles = {},
      initial: Tiles = {},
      guides: Tiles = {}
    const pad = Math.ceil(search(s) + reach(s) + Math.min(64, s.length) + 12)
    const cacheID = JSON.stringify([
      q.sourceRevision,
      m.id,
      f.zone?.id,
      f.focus?.id,
      f.unknown?.id,
      f.detail?.id,
      f.fg.id,
      f.bg.id,
      s,
      plot,
      q.diagnostic,
      q.finalAlpha,
      prev?.mask.id,
    ])
    walk(m, (id, x, y, width, height) => {
      const b = { x, y, width, height }
      if ((f.zone && !intersects(f.zone, b)) || (f.focus && !intersects(f.focus, b))) return
      const roi = crop(b, m, reach(s) + 3)
      if (
        intersects(m, roi, true) ||
        [f.fg, f.bg, f.unknown, f.detail].some((h) => intersects(h, roi))
      )
        boxes.push({ id, b })
    })
    let bytes = 0,
      pixels = 0
    const touched = new Set<number>()
    for (const [k, { id, b }] of boxes.entries()) {
      signal.throwIfAborted()
      const key = cacheID + '|' + id,
        box = crop(b, m, pad),
        n = b.width * b.height
      const memory = box.width * box.height * 66 + n * 14
      stats.peak = Math.max(stats.peak, memory)
      if (memory > 160 * 1024 ** 2) throw Error('tooLarge')
      let block = cache.get(key)
      if (block) {
        stats.cached++
        stats.unknown += block.unknown
        stats.missing += block.missing
      } else {
        const src = await read(box)
        signal.throwIfAborted()
        const p: Input = {
          src,
          prior: plane(m, box),
          fg: plane(f.fg, box),
          bg: plane(f.bg, box),
          unknown: plane(f.unknown, box),
          protect: plane(f.detail, box),
          zone: f.zone && plane(f.zone, box),
          focus: f.focus && plane(f.focus, box),
        }
        const tk = [q.sourceRevision, box.x, box.y, box.width, box.height].join('|')
        const ts = performance.now()
        const g = texture.get(tk) ?? texture.set(tk, gradients(src), 4 * box.width * box.height)
        stats.features += performance.now() - ts
        const r = solve(p, s, g),
          correct = colorizer(p, r, s)
        stats.features += r.time.features
        stats.trimap += r.time.trimap
        stats.solve += r.time.solve
        const alpha = new Uint8Array(n),
          labels = new Uint8Array(n),
          confidence = new Uint8Array(n),
          first = new Uint8Array(n),
          guide = new Uint8Array(n)
        const priorColor = prev?.patches.find((v) => v.x === b.x && v.y === b.y)
        const rgb = priorColor?.data.slice() ?? new Uint8ClampedArray(n * 4)
        const estimate =
          plot === 'mtFront' || plot === 'mtBack' ? new Uint8ClampedArray(n * 4) : undefined
        const old = prev && plane(prev.mask, b),
          ev = prev?.evidence,
          oldConf = ev && plane(ev.confidence, b),
          oldLabels = ev && plane(ev.trimap, b),
          oldInitial = ev && plane(ev.initial, b)
        const u = stats.unknown,
          miss = stats.missing
        let changed = !!priorColor
        const paint = colors(s)
        for (let y = 0, j = 0; y < b.height; y++)
          for (let x = 0; x < b.width; x++, j++) {
            const i = (b.y - box.y + y) * box.width + x + b.x - box.x
            if (
              old &&
              ((p.focus && !p.focus[i]) || (p.zone && !p.zone[i])) &&
              !p.fg[i] &&
              !p.bg[i]
            ) {
              alpha[j] = old[j]!
              labels[j] = oldLabels?.[j] ?? old[j]!
              confidence[j] = oldConf?.[j] ?? 255
              first[j] = oldInitial?.[j] ?? old[j]!
              continue
            }
            if (priorColor) rgb[4 * j + 3] = 0
            const spill = paint ? correct(i, rgb, 4 * j) : 0
            if (spill) changed = true
            alpha[j] = u8(r.alpha[i]!)
            confidence[j] = u8(r.confidence[i]!)
            labels[j] = r.t.labels[i]!
            first[j] = u8(r.initial[i]!)
            const active = (!p.zone || p.zone[i]) && (!p.focus || p.focus[i]) && labels[j] === 128
            if (active) {
              stats.unknown++
              if (!confidence[j]) stats.missing++
            }
            if (estimate) {
              const v = plot === 'mtFront' ? r.front[i]! : r.back[i]!
              const site = v < 0 && labels[j] === (plot === 'mtFront' ? 255 : 0) ? i : v
              if (site >= 0) {
                for (let c = 0; c < 3; c++) estimate[j * 4 + c] = src.data[4 * site + c]!
                estimate[j * 4 + 3] = 255
              }
            }
            guide[j] =
              plot === 'mtHairMap' || q.diagnostic === 'smHair'
                ? r.t.hair[i]!
                : plot === 'mtFineMap' || q.diagnostic === 'smDetail'
                  ? r.g.fine[i]!
                  : plot === 'mtSpillMap'
                    ? spill
                    : plot === 'mtRecovered'
                      ? Math.abs(alpha[j]! - p.prior[i]!)
                      : plot === 'mtArea'
                        ? active
                          ? 255
                          : 0
                        : q.diagnostic === 'smConfidence'
                          ? confidence[j]!
                          : labels[j]!
          }
        block = cache.set(
          key,
          {
            unknown: stats.unknown - u,
            missing: stats.missing - miss,
            alpha,
            labels,
            initial: first,
            confidence,
            guide,
            patch: changed ? { ...b, data: rgb } : undefined,
            estimate: estimate ? { ...b, data: estimate } : undefined,
          },
          n * (5 + (changed ? 4 : 0) + (estimate ? 4 : 0)),
        )
      }

      touched.add(id)
      a[id] = block.alpha
      tri[id] = block.labels
      conf[id] = block.confidence
      initial[id] = block.initial
      guides[id] = block.guide
      if (block.patch) patches.push(block.patch)
      if (block.estimate) estimates.push(block.estimate)
      bytes += n * (5 + (block.patch ? 4 : 0) + (block.estimate ? 4 : 0))
      if (bytes > 224 * 1024 ** 2) throw Error('tooLarge')
      pixels += n
      stats.tiles++
      progress((k + 1) / boxes.length)
      if (k % 3 === 0) await pause()
    }
    if (prev)
      for (const patch of prev.patches)
        if (!touched.has((patch.y >> 8) * 32 + (patch.x >> 8))) patches.push(patch)
    const map = (tiles: Tiles, src: Mask) =>
      build(src, src.base, (id) => tiles[id] ?? src.tiles[id])
    const mask = map(a, prev?.mask ?? m),
      trimap = map(tri, prev?.evidence?.trimap ?? m),
      original = map(initial, prev?.evidence?.initial ?? m)
    const confidence = map(conf, prev?.evidence?.confidence ?? build(m, 255))
    const guide = map(
      guides,
      q.diagnostic === 'moTrimap' || q.diagnostic === 'smRadiusMap' ? trimap : build(m),
    )
    stats.ms = performance.now() - start
    return {
      mask,
      patches,
      guide,
      evidence: { raw: mask, confidence, trimap, initial: original, stats, estimates },
      bytes,
      pixels,
    }
  }
}
