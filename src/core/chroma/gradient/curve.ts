import { mix } from '../mix'
import { clamp, coords, read, mapped, luminance, type Color, type V } from '../math'
import type { Definition, Stop } from './model'
export const sorted = <T extends Stop>(a: T[]) =>
  a.slice().sort((p, q) => p.position - q.position || p.order - q.order)
export function spread(t: number, g: Definition) {
  const r = g.repeat
  if (g.spread === 'Transparent Outside' && (t < 0 || t > 1)) return null
  if (g.spread === 'Repeat') t -= Math.floor(t)
  else if (g.spread === 'Reflect') t = 1 - Math.abs(t - 2 * Math.floor(t / 2) - 1)
  else if (g.spread === 'Custom Repeat') {
    const k = (t - r.start) * r.count + r.phase
    if (k < 0 || k >= r.count) return null
    const part = k - Math.floor(k)
    if (part > 1 - r.gap || r.gap === 1) return null
    t = part / (1 - r.gap)
  }
  return clamp(g.reverse ? 1 - t : t)
}
const smooth = (x: number) => x * x * (3 - 2 * x)
function cubic(x: number, a: number, b: number) {
  return (3 * (1 - x) * ((1 - x) * a + x * b) + x * x) * x
}
function ease(s: Stop, t: number) {
  switch (s.easing) {
    case 'Smoothstep':
      return smooth(t)
    case 'Smootherstep':
      return t * t * t * (t * (6 * t - 15) + 10)
    case 'Step':
      return Number(t >= 0.5)
    case 'Ease In':
      return t * t
    case 'Ease Out':
      return t * (2 - t)
    case 'Ease In Out':
      return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2
    case 'Cubic Bezier':
    case 'Custom Curve': {
      const [x, y, u, v] = s.curve
      let a = 0,
        b = 1
      for (let i = 0; i < 20; i++) {
        const m = (a + b) / 2
        if (cubic(m, x, u) < t) a = m
        else b = m
      }
      return cubic((a + b) / 2, y, v)
    }
    default:
      return t
  }
}
export function midpoint(t: number, m: number) {
  return t <= 0 ? 0 : t >= 1 ? 1 : m === 0.5 ? t : t ** (Math.log(0.5) / Math.log(m))
}
function span<T extends Stop>(a: T[], x: number, smoothness: number) {
  let lo = 0,
    hi = a.length
  while (lo < hi) {
    const i = (lo + hi) >>> 1
    if (a[i]!.position <= x) lo = i + 1
    else hi = i
  }
  const p = a[Math.max(0, lo - 1)]!,
    q = a[lo] ?? p
  const t = q.position === p.position ? 0 : (x - p.position) / (q.position - p.position)
  const u = t <= 0 ? 0 : t >= 1 ? 1 : ease(p, midpoint(t, p.midpoint))
  return { p, q, u: u + (smooth(u) - u) * smoothness }
}
export function interpolate(a: Color, b: Color, t: number, g: Definition) {
  const premult = g.alpha === 'Premultiplied'
  if (g.space === 'display-p3') {
    const x = coords(a, 'rgb', 'display-p3'),
      y = coords(b, 'rgb', 'display-p3')
    const alpha = a.a * (1 - t) + b.a * t,
      u = premult && alpha ? (t * b.a) / alpha : t
    return read('rgb', x.map((n, i) => n + (y[i]! - n) * u) as V, clamp(alpha), 'display-p3')
  }
  return mix(a, b, t, g.space, g.hue, premult)
}
export function sampler(g: Definition) {
  const colors = sorted(g.colorStops),
    opacity = sorted(g.opacityStops)
  return (x: number): Color => {
    const { p, q, u } = span(colors, x, g.smoothness)
    const c = interpolate(p.color, q.color, u, g)
    if (!g.transparency) return { ...c, a: 1 }
    const o = span(opacity, x, g.smoothness)
    return { ...c, a: clamp(c.a * (o.p.opacity + (o.q.opacity - o.p.opacity) * o.u)) }
  }
}
// Definitions are immutable. Reuse the curve through geometry-only edits.
const cache = new WeakMap<
  Definition['colorStops'],
  { opacity: Definition['opacityStops']; options: string; get: ReturnType<typeof table> }
>()
function table(g: Definition) {
  const sample = sampler(g),
    all = [...g.colorStops, ...g.opacityStops],
    n = Math.min(8192, Math.max(1024, all.length * 64))
  const data = Array.from({ length: n + 1 }, (_, i) => mapped(sample(i / n)))
  const exact = new Uint8Array(n + 1)
  for (const s of all) {
    const k = Math.floor(n * s.position)
    exact[k] = 1
    if (k) exact[k - 1] = 1
  }
  const hard = all.some((p) => p.easing === 'Step' || p.midpoint < 0.04 || p.midpoint > 0.96)
  return (t: number): Color => {
    const x = clamp(t) * n,
      i = Math.floor(x)
    if (exact[i] || hard) return mapped(sample(t))
    const a = data[i]!,
      b = data[i + 1] ?? a,
      f = x - i
    return {
      v: [
        a.v[0] + (b.v[0] - a.v[0]) * f,
        a.v[1] + (b.v[1] - a.v[1]) * f,
        a.v[2] + (b.v[2] - a.v[2]) * f,
      ],
      a: a.a + (b.a - a.a) * f,
    }
  }
}
export function lookup(g: Definition) {
  const options = [g.space, g.hue, g.alpha, g.smoothness, g.transparency].join('/')
  const old = cache.get(g.colorStops)
  if (old && old.opacity === g.opacityStops && options === old.options) return old.get
  const get = table(g)
  cache.set(g.colorStops, { opacity: g.opacityStops, options, get })
  return get
}
export function mapPixel(g: Definition) {
  const get = lookup(g),
    o = g.map
  return (v: V) => {
    const c = { v, a: 1 }
    const value =
      o.basis === 'Linear Y'
        ? luminance(c)
        : o.basis === 'Lab L'
          ? coords(c, 'lab')[0] / 100
          : o.basis === 'OKLab L'
            ? coords(c, 'oklab')[0]
            : v[o.basis === 'Red' ? 0 : o.basis === 'Green' ? 1 : 2]
    const t = midpoint(clamp((value - o.black) / (o.white - o.black)), o.midtone)
    const ink = get(g.reverse ? 1 - t : t)
    return v.map((x, i) => x + (ink.v[i]! - x) * ink.a * o.strength) as V
  }
}
