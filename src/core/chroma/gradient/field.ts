import { flatten } from '../../../engines/vector/bezier'
import { noise } from '../../../engines/blend/math'
import { color, clamp, coords, read, type V, type Color } from '../math'
import type { Point } from '../../types/geometry'
import type { Definition } from './model'
export function pathDistance(points: Point[], soft = false) {
  let total = 0
  const segments = points.slice(1).map((b, i) => {
    const a = points[i]!,
      x = b.x - a.x,
      y = b.y - a.y,
      length = Math.hypot(x, y),
      start = total
    total += length
    return { a, x, y, length, start }
  })
  return (p: Point) => {
    let d = Infinity,
      t = 0,
      sum = 0,
      w = 0
    for (const { a, x, y, length, start } of segments) {
      const u = length ? clamp(((p.x - a.x) * x + (p.y - a.y) * y) / (length * length)) : 0
      const e = (a.x + u * x - p.x) ** 2 + (a.y + u * y - p.y) ** 2
      if (e < d) {
        d = e
        t = total ? (start + length * u) / total : 0
      }
      if (soft && length) {
        // Smooth across the medial axis of curves without moving their exact hits.
        const a = length / Math.max(1e-15, e) ** 3
        sum += a * (start + length * u)
        w += a
      }
    }
    return { d, t: soft && w && total && d > 1e-12 ? sum / (w * total) : t }
  }
}
export function freeform(g: Definition) {
  const points = g.free.map((p) => {
    const path = p.path
    const line = path
      ? path.straight
        ? [p, path.end]
        : flatten([p, path.c1, path.c2, path.end], 0.001)
      : undefined
    if (path?.closed) line!.push(p)
    const a = coords(p.color, 'oklab')
    return {
      p,
      distance: line && pathDistance(line, line.length > 2),
      a,
      b: path ? coords(path.endColor, 'oklab') : a,
    }
  })
  return (q: Point): Color => {
    let l = 0,
      a = 0,
      b = 0,
      w = 0,
      alpha = 0
    for (const item of points) {
      const { p } = item
      if (!p.strength) continue
      const { d, t } = item.distance
        ? item.distance(q)
        : { d: (p.x - q.x) ** 2 + (p.y - q.y) ** 2, t: 0 }
      const r = d / (p.radius * p.radius)
      const weight =
        p.strength *
        (g.weight === 'Gaussian'
          ? Math.exp(-2 * r)
          : g.weight === 'RBF'
            ? 1 / Math.sqrt(1 + 9 * r)
            : 1 / Math.max(1e-15, r))
      const end = p.path?.endColor.a ?? p.color.a
      const first = weight * (1 - t) * p.color.a,
        second = weight * t * end
      alpha += first + second
      w += weight
      l += first * item.a[0] + second * item.b[0]
      a += first * item.a[1] + second * item.b[1]
      b += first * item.a[2] + second * item.b[2]
    }
    if (!alpha || !w) return color([0, 0, 0], 0)
    return read('oklab', [l / alpha, a / alpha, b / alpha], clamp(alpha / w))
  }
}
const fade = (x: number) => x * x * x * (x * (x * 6 - 15) + 10)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
function layer(x: number, y: number, seed: number, perlin: boolean) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j
  const sample = (a: number, b: number) => {
    const z = noise(i + a, j + b, seed)
    if (!perlin) return z
    const angle = z * 2 * Math.PI
    return 0.5 + 0.65 * ((u - a) * Math.cos(angle) + (v - b) * Math.sin(angle))
  }
  return lerp(
    lerp(sample(0, 0), sample(1, 0), fade(u)),
    lerp(sample(0, 1), sample(1, 1), fade(u)),
    fade(v),
  )
}
export function noiseField(g: Definition, get: (t: number) => Color) {
  const o = g.noise
  return (p: Point) => {
    let total = 0,
      value = 0,
      weight = 1,
      scale = o.scale
    for (let i = 0; i < (o.method === 'Fractal' ? 6 : 1); i++) {
      value += layer(p.x * scale, p.y * scale, o.seed + i, o.method !== 'Value') * weight
      total += weight
      weight *= o.roughness
      scale *= 2
    }
    const t = clamp(value / total),
      c = get(lerp(...o.color, t))
    const hsv: V = coords(c, 'hsv')
    hsv[1] *= lerp(...o.saturation, t)
    hsv[2] *= lerp(...o.brightness, t)
    return read('hsv', hsv, clamp(c.a * lerp(...o.opacity, t)))
  }
}
