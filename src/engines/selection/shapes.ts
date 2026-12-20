import { physicalToDocument } from '../precision/math'
import type { Size, Bounds, Point } from '../../core/types/geometry'
import { build, disjoint, tile, type Mode } from './mask'
export const shapes = ['selRect', 'selEllipse', 'selRow', 'selColumn'] as const
export type Shape = (typeof shapes)[number]
export const ratios = [
  '1:1',
  '3:2',
  '2:3',
  '4:3',
  '3:4',
  '5:4',
  '4:5',
  '16:9',
  '9:16',
  '16:10',
  '21:9',
  '2:1',
]
export const units = ['px', 'mm', 'cm', 'inch', 'pt', '%'] as const
export const options = {
  shape: 'selRect' as Shape,
  mode: 'replace' as Mode,
  style: 'normal' as 'normal' | 'selRatio' | 'selSize',
  aa: true,
  feather: 0,
  w: 1,
  h: 1,
  unit: 'px' as (typeof units)[number],
  anchor: 0,
}
export type Options = typeof options
export const operation = (mode: Mode, shift: boolean, alt: boolean): Mode =>
  shift ? (alt ? 'intersect' : 'add') : alt ? 'subtract' : mode
export function geometry(
  s: Size & { resolution: number },
  a: Point,
  b: Point,
  o: Options,
  square = false,
  center = false,
): Bounds {
  const { width: W, height: H } = s
  const clamp = (n: number, max: number) => Math.max(0, Math.min(n, max))
  if (o.shape === 'selRow') return { x: 0, y: clamp(Math.floor(b.y), H - 1), width: W, height: 1 }
  if (o.shape === 'selColumn')
    return { x: clamp(Math.floor(b.x), W - 1), y: 0, width: 1, height: H }
  const sx = Math.round(a.x),
    sy = Math.round(a.y)
  if (o.style === 'selSize') {
    const length = (v: number, d: number) =>
      Math.max(
        1,
        Math.round(physicalToDocument(v, o.unit === 'inch' ? 'in' : o.unit, s.resolution, d)),
      )
    const w = length(o.w, W),
      h = length(o.h, H),
      k = center ? 4 : o.anchor
    const left = Math.round(b.x - (w * (k % 3)) / 2),
      top = Math.round(b.y - (h * Math.floor(k / 3)) / 2),
      x = clamp(left, W),
      y = clamp(top, H)
    return { x, y, width: clamp(left + w, W) - x, height: clamp(top + h, H) - y }
  }
  const dx = b.x - sx,
    dy = b.y - sy
  const limitX = center ? Math.min(sx, W - sx) : dx < 0 ? sx : W - sx,
    limitY = center ? Math.min(sy, H - sy) : dy < 0 ? sy : H - sy
  let w = Math.min(limitX, Math.abs(dx)),
    h = Math.min(limitY, Math.abs(dy))
  const ratio = square ? 1 : o.style === 'selRatio' ? o.w / o.h : 0
  if (ratio > 0) {
    w = Math.min(limitX, limitY * ratio, Math.max(w, h * ratio))
    h = w / ratio
  }
  w = Math.round(w)
  h = Math.round(h)
  return {
    x: sx - (center || dx < 0 ? w : 0),
    y: sy - (center || dy < 0 ? h : 0),
    width: w * (center ? 2 : 1),
    height: h * (center ? 2 : 1),
  }
}
export function shape(s: Size, b: Bounds, ellipse = false, aa = true) {
  if (b.width <= 0 || b.height <= 0) return build(s)
  const rx = b.width / 2,
    ry = b.height / 2,
    cx = b.x + rx,
    cy = b.y + ry
  const d = (u: number, v: number) => (u / rx) ** 2 + (v / ry) ** 2
  return build(s, 0, (_, x, y, w, h) => {
    if (disjoint(b, x, y, w, h)) return 0
    if (!ellipse) {
      if (x >= b.x && y >= b.y && x + w <= b.x + b.width && y + h <= b.y + b.height) return 255
      return tile(x, y, w, h, (u, v) =>
        u >= b.x && u < b.x + b.width && v >= b.y && v < b.y + b.height ? 255 : 0,
      )
    }
    const dx = Math.abs(x + w / 2 - cx),
      dy = Math.abs(y + h / 2 - cy)
    if (d(dx + w / 2, dy + h / 2) <= 1) return 255
    if (d(Math.max(0, dx - w / 2), Math.max(0, dy - h / 2)) >= 1) return 0
    return tile(x, y, w, h, (u, v) => {
      const p = Math.abs(u + 0.5 - cx),
        q = Math.abs(v + 0.5 - cy)
      if (!aa) return d(p, q) <= 1 ? 255 : 0
      if (d(p + 0.5, q + 0.5) <= 1) return 255
      if (d(Math.max(0, p - 0.5), Math.max(0, q - 0.5)) >= 1) return 0
      let count = 0
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 8; i++) if (d(p + (i - 3.5) / 8, q + (j - 3.5) / 8) <= 1) count++
      return Math.round((255 * count) / 64)
    })
  })
}
