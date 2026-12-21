import { base, pens, preset } from '../matting/settings'
import { dabs, diameter, strength } from '../quick/brush'
import { defaults, type Stroke as Quick } from '../quick/settings'
import { build, combine, key, edge, type Mask, type Tiles, type Tile } from '../selection/mask'
import { raster } from '../lasso/raster'
import { type Frame, type Stroke, type Brush } from './model'
import type { Size } from '../../core/types/geometry'
export function quickOptions(b: Brush) {
  return {
    ...defaults,
    size: b.size,
    hardness: b.hardness,
    spacing: b.spacing,
    smoothing: b.smoothing,
    pressure: b.pressure,
    enhance: b.enhance ? 60 : 0,
    source: b.all ? ('mgAll' as const) : ('mgLayer' as const),
  }
}
export function stroke(s: Stroke): Quick {
  const o = quickOptions(s.brush)
  return { ...o, mode: oMode(s.brush), points: s.points }
}
function oMode(b: Brush): Quick['mode'] {
  return b.mode === 'smSubtract' ? 'subtract' : b.mode === 'smReplace' ? 'replace' : 'add'
}
export const radius = (b: Brush, p: number) => diameter(quickOptions(b), p) / 2
export function footprint(doc: Size, s: Stroke) {
  const b = s.brush,
    tiles: Record<number, Uint8Array> = {}
  let work = 0
  dabs(stroke(s), (p, r) => {
    const x0 = Math.max(0, Math.floor(p.x - r)),
      x1 = Math.min(doc.width, Math.ceil(p.x + r)),
      y0 = Math.max(0, Math.floor(p.y - r)),
      y1 = Math.min(doc.height, Math.ceil(p.y + r))
    work += Math.max(0, x1 - x0) * Math.max(0, y1 - y0)
    if (work > 320000000) throw Error('lpLimit')
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) / r
        const a =
          ((r <= 0.5 && x === Math.floor(p.x) && y === Math.floor(p.y)
            ? 255
            : strength(d, b.hardness / 100)) *
            b.flow) /
          100
        if (!a) continue
        const w = Math.min(edge, doc.width - (x & ~255)),
          h = Math.min(edge, doc.height - (y & ~255))
        const buf = (tiles[key(x, y)] ??= new Uint8Array(w * h)),
          i = (y & 255) * w + (x & 255),
          old = buf[i]!
        buf[i] = Math.round(old + ((255 - old) * a) / 255)
      }
  })
  for (const t of Object.values(tiles))
    for (let i = 0; i < t.length; i++) t[i] = Math.round((t[i]! * b.opacity) / 100)
  return build(doc, 0, (id) => tiles[id])
}
export function share(old: Mask, next: Mask) {
  if (old === next) return old
  let changed = false
  const tiles: Tiles = {}
  for (const id of new Set([...Object.keys(next.tiles), ...Object.keys(old.tiles)])) {
    const k = +id,
      t = next.tiles[k] ?? next.base,
      u = old.tiles[k] ?? old.base
    const same =
      t === u || (typeof t !== 'number' && typeof u !== 'number' && t.every((n, i) => n === u[i]))
    if (!same) changed = true
    if (t !== next.base) tiles[k] = same ? u : t
  }
  return !changed && old.base === next.base ? old : { ...next, tiles }
}
function value(t: Tile, i: number) {
  return typeof t === 'number' ? t : t[i]!
}
export function enforce(a: Mask, fg: Mask, bg: Mask) {
  if (!fg.count && !bg.count) return a
  return build(a, a.base, (id, _x, _y, w, h) => {
    const v = a.tiles[id] ?? a.base,
      f = fg.tiles[id] ?? fg.base,
      b = bg.tiles[id] ?? bg.base
    if (!f && !b) return v
    const t = new Uint8Array(w * h)
    for (let i = 0; i < t.length; i++) t[i] = value(b, i) ? 0 : value(f, i) ? 255 : value(v, i)
    return t
  })
}
export function paint(f: Frame, s: Stroke): Frame {
  const { working: a } = f,
    { mode } = s.brush
  if (['smFree', 'smPolygon', 'smHybrid'].includes(s.tool)) {
    const m = raster(
      a,
      s.points.map(({ x, y }) => ({ x, y, k: 'free' as const })),
      { aa: true, radius: 0, rule: 'nonzero' },
    )
    return { ...f, working: combine(a, m, s.brush.operation) }
  }
  const mark = footprint(a, s)
  if (s.tool === 'mtHairPen') {
    const mat = f.mat?.enabled ? f.mat : preset('mtHair')
    return {
      ...f,
      mat: { ...mat, enabled: true },
      zone: combine(f.zone, mark, 'add'),
      focus: undefined,
      baseline: f.baseline,
    }
  }
  const pen = pens.find((k) => k === s.tool)
  if (pen || ['smFG', 'smBG', 'smErase'].includes(mode)) {
    const hard = build(a, 0, (id) => {
      const v = mark.tiles[id]
      return !v ? 0 : typeof v === 'number' ? 255 : v.map((c) => (c ? 255 : 0))
    })
    const set = (m: Mask | undefined, yes: boolean) => combine(m, hard, yes ? 'add' : 'subtract')
    return {
      ...f,
      mat: pen ? { ...(f.mat ?? base), enabled: true } : f.mat,
      fg: set(f.fg, pen ? pen === 'mtFrontPen' : mode === 'smFG'),
      bg: set(f.bg, pen ? pen === 'mtBackPen' : mode === 'smBG'),
      unknown: set(f.unknown, pen === 'mtUnknownPen'),
      detail: set(f.detail, pen === 'mtDetailPen'),
    }
  }
  const working = build(a, a.base, (id, _x, _y, w, h) => {
    const src = a.tiles[id] ?? a.base,
      t = mark.tiles[id]
    if (!t) return src
    const out = new Uint8Array(w * h)
    for (let i = 0; i < out.length; i++) {
      const v = value(src, i),
        m = value(t, i)
      out[i] = Math.round(
        mode === 'smSubtract'
          ? v * (1 - m / 255)
          : mode === 'smReplace' && m
            ? m
            : v + ((255 - v) * m) / 255,
      )
    }
    return out
  })
  return { ...f, working }
}
