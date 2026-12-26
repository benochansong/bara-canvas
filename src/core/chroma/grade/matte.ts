import { blur, morph, signed } from '../../../engines/styles/masks'
import { type V, clamp, coords, hue } from '../math'
import { difference } from '../theme/replace'
import { type Qualifier, type Window } from './model'
import { smooth, arc } from './curves'
export function interval(x: number, lo: number, hi: number, a: number, b: number) {
  return x < lo
    ? smooth(1 - (lo - x) / Math.max(0.00001, a))
    : x > hi
      ? smooth(1 - (x - hi) / Math.max(0.00001, b))
      : 1
}
export function hueBand(h: number, a: number, b: number, soft: number) {
  if (b - a >= 360 || hue(h - a) <= hue(b - a)) return 1
  return smooth(1 - Math.min(arc(h, a), arc(h, b)) / Math.max(0.0001, soft))
}
export function coverage(v: V, q: Qualifier) {
  const c = { v, a: 1 },
    [h, s, l] = coords(c, 'hsl')
  const sample = (p: V) => {
    const d = difference(c, { v: p, a: 1 }, q.mode === 'HSL' ? 'OKLab' : q.mode)
    return interval(d, 0, q.tolerance, 0, Math.max(0.01, q.tolerance * q.softness))
  }
  let w =
    q.mode === 'HSL'
      ? hueBand(h, ...q.hue) * interval(s / 100, ...q.sat) * interval(l / 100, ...q.light)
      : q.add.length
        ? 0
        : 1
  for (const p of q.add) w = Math.max(w, sample(p))
  for (const p of q.subtract) w *= 1 - sample(p)
  const clean = clamp((w - q.black) / Math.max(0.00001, q.white - q.black))
  return (q.invert ? 1 - clean : clean) * q.strength
}
export function refine(a: Float32Array, w: number, q: Qualifier, scale: number) {
  let v = blur(a, w, q.denoise * scale)
  if (q.expand) v = morph(v, signed(v, w, Math.abs(q.expand * scale) + 1), q.expand * scale)
  return blur(v, w, (q.blur + q.feather) * scale)
}
function loop(o: Window) {
  const points = o.points.map((p) => ({ x: p.x * 2 - 1, y: p.y * 2 - 1 }))
  if (o.type !== 'Bezier') return points
  return points.flatMap((p, i) => {
    const a = points[(i + points.length - 1) % points.length]!,
      b = points[(i + 1) % points.length]!
    return Array.from({ length: 12 }, (_, j) => {
      const t = j / 12,
        s = 1 - t
      const axis = (k: 'x' | 'y') =>
        (s * s * (a[k] + p[k])) / 2 + 2 * t * s * p[k] + (t * t * (b[k] + p[k])) / 2
      return { x: axis('x'), y: axis('y') }
    })
  })
}
export function windows(list: Window[], aspect: number) {
  const plans = list.map((o) => {
    const angle = (o.angle * Math.PI) / 180,
      cos = Math.cos(angle),
      sin = Math.sin(angle),
      poly = loop(o)
    return (x: number, y: number) => {
      const dx = x - o.x,
        dy = (y - o.y) / aspect
      const u = (dx * cos + dy * sin) / o.w,
        v = (dy * cos - dx * sin) / (o.type === 'Circle' ? o.w : o.h / aspect)
      let d = Math.hypot(u, v)
      if (o.type === 'Rectangle' || o.type === 'Rounded Rectangle') {
        const k = o.type === 'Rectangle' ? 0 : 0.25,
          a = Math.abs(u) - 1 + k,
          b = Math.abs(v) - 1 + k
        d = 1 + Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(0, a), Math.max(0, b)) - k
      } else if (o.type === 'Polygon' || o.type === 'Bezier') {
        let inside = false,
          dist = Infinity
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i]!,
            b = poly[(i + 1) % poly.length]!,
            x = b.x - a.x,
            y = b.y - a.y
          if (a.y > v !== b.y > v && u < ((v - a.y) * x) / y + a.x) inside = !inside
          const t = clamp(((u - a.x) * x + (v - a.y) * y) / Math.max(1e-12, x * x + y * y))
          dist = Math.min(dist, Math.hypot(u - a.x - t * x, v - a.y - t * y))
        }
        d = 1 + (inside ? -dist : dist)
      }
      const w =
        o.type === 'Linear'
          ? smooth((u + 1) / 2)
          : o.type === 'Radial'
            ? smooth(1 - d)
            : smooth((1 - d) / Math.max(0.0001, o.feather))
      return (o.invert ? 1 - w : w) * o.opacity
    }
  })
  return (x: number, y: number) => {
    let out = list[0]?.mode === 'Add' ? 0 : 1
    for (let i = 0; i < plans.length; i++) {
      const w = plans[i]!(x, y),
        mode = list[i]!.mode
      out = mode === 'Add' ? out + (1 - out) * w : mode === 'Subtract' ? out * (1 - w) : out * w
    }
    return out
  }
}
