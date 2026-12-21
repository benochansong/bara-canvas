import type { Bounds, Point, Size } from '../../core/types/geometry'
import type { Mark, Brush, Options, Stroke } from './settings'
export const diameter = (s: Brush, p: number) =>
  Math.max(1, s.size * (s.pressure ? 0.15 + 0.85 * p : 1))
export function start(o: Options, mode: Stroke['mode'], p: Mark): Stroke {
  const { size, hardness, roundness, spacing, pressure, angle, smoothing } = o
  return { size, hardness, roundness, spacing, pressure, angle, smoothing, mode, points: [p] }
}
export function append(s: Stroke, p: Mark, end = false) {
  const last = s.points.at(-1)!
  const d = Math.hypot(p.x - last.x, p.y - last.y)
  if (d < 0.01 || (!end && d < Math.min(1, s.size * 0.025))) return
  if (s.points.length >= 30000) throw Error('lpLimit')
  const amount = end ? 0 : Math.min(0.82, s.smoothing / 100) * Math.min(1, 8 / d)
  s.points.push({ ...p, x: p.x + (last.x - p.x) * amount, y: p.y + (last.y - p.y) * amount })
}
export function dabs(s: Stroke, visit: (p: Point, r: number) => void) {
  let a = s.points[0]!,
    until = Math.max(0.5, (diameter(s, a.pressure) * s.spacing) / 100)
  visit(a, diameter(s, a.pressure) / 2)
  let total = 0,
    atEnd = true
  for (let i = 1; i < s.points.length; i++) {
    const b = s.points[i]!,
      len = Math.hypot(b.x - a.x, b.y - a.y)
    let d = until
    while (d <= len && len > 0) {
      if (++total > 250000) throw Error('lpLimit')
      const t = Math.max(0, d / len),
        size = diameter(s, a.pressure + (b.pressure - a.pressure) * t)
      visit({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }, size / 2)
      d += Math.max(0.5, (size * s.spacing) / 100)
    }
    if (len > 0)
      atEnd = Math.abs(d - len - Math.max(0.5, (diameter(s, b.pressure) * s.spacing) / 100)) < 1e-7
    until = d - len
    a = b
  }
  if (!atEnd) visit(a, diameter(s, a.pressure) / 2)
}
export function area(doc: Size, strokes: Stroke[], pad: number): Bounds {
  let l = doc.width,
    t = doc.height,
    r = 0,
    b = 0
  for (const s of strokes)
    for (const p of s.points) {
      const radius = s.size / 2 + pad
      l = Math.min(l, p.x - radius)
      t = Math.min(t, p.y - radius)
      r = Math.max(r, p.x + radius)
      b = Math.max(b, p.y + radius)
    }
  const x = Math.max(0, Math.floor(l / 128) * 128),
    y = Math.max(0, Math.floor(t / 128) * 128)
  return {
    x,
    y,
    width: Math.min(doc.width, Math.ceil(r / 128) * 128) - x,
    height: Math.min(doc.height, Math.ceil(b / 128) * 128) - y,
  }
}
export function strength(d: number, h: number) {
  return d > 1 ? 0 : d <= h ? 255 : Math.round((255 * (1 - d)) / (1 - h))
}
export function seeds(box: Bounds, scale: number, strokes: Stroke[]) {
  const w = Math.ceil(box.width / scale),
    h = Math.ceil(box.height / scale),
    field = new Int16Array(w * h)
  let work = 0
  for (const s of strokes) {
    const a = (s.angle * Math.PI) / 180,
      c = Math.cos(a),
      t = Math.sin(a),
      sign = s.mode === 'subtract' ? -1 : 1
    dabs(s, (p, r) => {
      const u = (p.x - box.x) / scale,
        v = (p.y - box.y) / scale,
        rx = r / scale,
        ry = (rx * s.roundness) / 100
      if (u + rx < 0 || v + rx < 0 || u - rx >= w || v - rx >= h) return
      const x0 = Math.max(0, Math.floor(u - rx)),
        x1 = Math.min(w, Math.ceil(u + rx)),
        y0 = Math.max(0, Math.floor(v - rx)),
        y1 = Math.min(h, Math.ceil(v + rx))
      work += (x1 - x0) * (y1 - y0)
      if (work > 220000000) throw Error('lpLimit')
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const dx = x + 0.5 - u,
            dy = y + 0.5 - v,
            d = Math.sqrt(((dx * c + dy * t) / rx) ** 2 + ((dy * c - dx * t) / ry) ** 2)
          const k = strength(d, s.hardness / 100),
            i = y * w + x
          if (k > 0 && field[i]! * sign < k) field[i] = sign * k
        }
      if (u >= 0 && u < w && v >= 0 && v < h) field[Math.floor(v) * w + Math.floor(u)] = sign * 255
    })
  }
  return field
}
