import { interpolate } from '../../../engines/adjust/curves'
import { clamp, hue, type V, coords, read } from '../math'
import { type Curve, type Correction } from './model'
import { luma } from '../transfer'
export const remap = (v: V, f: (n: number, i: number) => number): V => [
  f(v[0], 0),
  f(v[1], 1),
  f(v[2], 2),
]
export const blend = (a: V, b: V, t: number): V => [
  a[0] + t * (b[0] - a[0]),
  a[1] + t * (b[1] - a[1]),
  a[2] + t * (b[2] - a[2]),
]
export const smooth = (n: number) => {
  const u = clamp(n)
  return u * u * (3 - 2 * u)
}
export const arc = (a: number, b: number) => Math.abs(hue(a - b + 180) - 180)
export function equation(c: Curve, hsl = false) {
  const a = c.points
  if (!c.enabled || a.every((p) => p.y === (hsl ? 0.5 : p.x)))
    return hsl ? () => 0.5 : (v: number) => v
  if (c.method === 'Monotone') return interpolate(a)
  const slope = (i: number) => {
    const p = a[Math.max(i - 1, 0)]!,
      q = a[Math.min(i + 1, a.length - 1)]!
    return ((q.y - p.y) / (q.x - p.x)) * (c.method === 'Custom' ? 2 * (1 - c.tension) : 1)
  }
  return (n: number) => {
    let i = 0
    while (i < a.length - 2 && n > a[i + 1]!.x) i++
    const p = a[i]!,
      q = a[i + 1]!,
      w = q.x - p.x,
      u = clamp((n - p.x) / w)
    return c.method === 'Linear'
      ? p.y + u * (q.y - p.y)
      : clamp(
          p.y + (q.y - p.y) * smooth(u) + w * u * (1 - u) * ((1 - u) * slope(i) - u * slope(i + 1)),
        )
  }
}
export function table(c: Curve, hsl = false) {
  if (!c.enabled || c.points.every((p) => p.y === (hsl ? 0.5 : p.x))) return undefined
  const f = equation(c, hsl),
    a = Float32Array.from({ length: 4097 }, (_, i) => clamp(f(i / 4096)))
  return (n: number) => {
    if (n < 0 || n > 1) return hsl ? 0.5 : n
    const v = n * 4096,
      i = Math.min(4095, Math.floor(v))
    return a[i]! + (a[i + 1]! - a[i]!) * (v - i)
  }
}
export function putPoint(c: Curve, x: number, y: number, wrap = false) {
  x = clamp(x)
  y = clamp(y)
  const near = c.points.find((p) => Math.abs(p.x - x) < 0.0001)
  if (near) {
    if (!near.locked) near.y = y
  } else if (c.points.length < 128) c.points.push({ x, y, locked: false })
  c.points.sort((a, b) => a.x - b.x)
  if (wrap && near && (near.x === 0 || near.x === 1)) c.points[0]!.y = c.points.at(-1)!.y = near.y
}
export function curvePlan(s: Correction) {
  const a = s.curves.map((c, i) => table(c, i >= 5)),
    rgb = a.slice(0, 4).some(Boolean),
    bands = s.mixer.filter((p) => p.enabled && (p.hue || p.sat || p.light)),
    hsl = a.slice(5).some(Boolean) || bands.length > 0
  return (input: V) => {
    let v = input
    if (rgb)
      v = remap(v, (n, i) => {
        const u = a[0]?.(n) ?? n
        return a[i + 1]?.(u) ?? u
      })
    if (a[4]) {
      const y = luma(...v),
        d = a[4](y) - y
      v = remap(v, (x) => x + d)
    }
    if (!hsl) return v
    const h = coords({ v, a: 1 }, 'oklch')
    const [l, k, angle] = h
    if (k < 0.00001) return v
    const hueIn = angle / 360,
      chroma = clamp(k / 0.4),
      sat = clamp(k / Math.max(0.04, l * 0.5))
    const val = (i: number, n: number) => (a[i]?.(n) ?? 0.5) * 2 - 1
    // Mixer membership always refers to the same input hue.
    let dh = 0,
      ds = 0,
      dl = 0,
      total = 0
    for (const p of bands) {
      const w = smooth((p.range - arc(angle, p.center)) / Math.max(0.01, p.feather * p.range))
      total += w
      dh += w * p.hue
      ds += w * p.sat
      dl += w * p.light
    }
    total = Math.max(1, total)
    h[0] = l + 0.4 * (val(7, hueIn) + val(10, sat) + dl / total)
    h[1] = Math.max(
      0,
      k * (1 + val(6, hueIn) + val(8, l) + val(9, sat) + val(12, chroma) + ds / total),
    )
    h[2] += 180 * (val(5, hueIn) + val(11, l)) + dh / total
    return read('oklch', h).v
  }
}
