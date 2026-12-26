import {
  translate,
  mul,
  rotate,
  scale,
  shear,
  inverse,
  project,
  pt,
} from '../../../engines/transform/matrix'
import type { Size, Point } from '../../types/geometry'
import type { Definition } from './model'
const tau = 2 * Math.PI
export const mod = (n: number, p: number) => n - p * Math.floor(n / p)
export function matrix(g: Definition, s: Size) {
  const t = g.transform
  const cx = s.width / 2,
    cy = s.height / 2
  const linear = mul(
    rotate(t.rotation),
    mul(shear(t.skew, 0), scale(t.x * (t.flipX ? -1 : 1), t.y * (t.flipY ? -1 : 1))),
  )
  return mul(
    translate(cx + t.offset.x * s.width, cy + t.offset.y * s.height),
    mul(linear, translate(-cx, -cy)),
  )
}
export function local(g: Definition, s: Size) {
  const m = inverse(matrix(g, s))
  return (x: number, y: number) => project(m, pt(x, y))
}
export function parameter(g: Definition, s: Size) {
  const x = g.start.x * s.width,
    y = g.start.y * s.height,
    w = (g.end.x - g.start.x) * s.width,
    h = (g.end.y - g.start.y) * s.height
  const size = w * w + h * h
  const f = g.focal,
    lim = Math.min(1, 0.9999 / Math.max(1e-8, Math.hypot(f.x, f.y))),
    fx = f.x * lim,
    fy = f.y * lim
  return (p: Point) => {
    if (size < 1e-16) return 0
    const u = ((p.x - x) * w + (p.y - y) * h) / size,
      v = ((p.y - y) * w - (p.x - x) * h) / (size * g.aspect)
    switch (g.type) {
      case 'Reflected':
        return Math.abs(u)
      case 'Diamond':
        return Math.abs(u) + Math.abs(v)
      case 'Square':
        return Math.max(Math.abs(u), Math.abs(v))
      case 'Radial':
      case 'Elliptical': {
        const a = u - fx,
          b = v - fy,
          cc = 1 - fx * fx - fy * fy,
          dot = a * fx + b * fy
        const r = (dot + Math.sqrt(dot * dot + cc * (a * a + b * b))) / cc
        return (r - g.inner) / Math.max(1e-7, 1 - g.inner)
      }
      case 'Angular':
      case 'Conic': {
        const t = (mod((Math.atan2(v, u) * (g.clockwise ? 1 : -1)) / tau, 1) * 360) / g.sweep
        return g.seam ? 1 - Math.abs(2 * t - 1) : t
      }
      case 'Spiral':
        return (
          g.frequency * Math.hypot(u, v) +
          ((g.clockwise ? 1 : -1) * Math.atan2(v, u)) / tau +
          g.phase / 360
        )
      case 'Polygon': {
        const k = Math.PI / g.sides
        return (Math.hypot(u, v) * Math.cos(mod(Math.atan2(v, u), 2 * k) - k)) / Math.cos(k)
      }
      case 'Star': {
        const a = Math.PI / g.sides,
          theta = a - Math.abs(mod(Math.atan2(v, u), 2 * a) - a)
        return (Math.hypot(u, v) * (Math.sin(a - theta) + Math.sin(theta) / g.star)) / Math.sin(a)
      }
      case 'Wave':
        return u + g.amplitude * Math.sin(tau * (v * g.frequency + g.phase / 360))
      default:
        return u
    }
  }
}
