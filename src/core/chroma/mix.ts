import {
  coords,
  color,
  read,
  clamp,
  hue,
  mapped,
  type Color,
  type Model,
  type Mapping,
  type V,
} from './math'
import { de00, de76 } from '../../engines/color/space'
export function distance(a: Color, b: Color, mode: 'rgb' | '76' | '00' | 'ok' = '00') {
  const model = mode === 'ok' ? 'oklab' : mode === 'rgb' ? 'rgb' : 'lab'
  return (mode === '00' ? de00 : de76)(coords(a, model), coords(b, model))
}
export const methods = ['rgb', 'linear', 'hsl', 'hsv', 'lab', 'lch', 'oklab', 'oklch'] as const
export type Method = (typeof methods)[number]
export type Arc = 'shorter' | 'longer' | 'increasing' | 'decreasing'
export function arc(a: number, b: number, route: Arc) {
  const p = hue(b - a)
  if (route === 'increasing') return p
  if (route === 'decreasing') return p ? p - 360 : 0
  if (route === 'longer') return p < 180 ? p - 360 : p
  return p > 180 ? p - 360 : p
}
export function mix(
  a: Color,
  b: Color,
  t: number,
  method: Method = 'oklab',
  route: Arc = 'shorter',
  premult = true,
  policy?: Mapping,
): Color {
  if (t <= 0) return a
  if (t >= 1) return b
  const m: Model = method === 'linear' ? 'rgb' : method,
    space = method === 'linear' ? 'linear-srgb' : 'srgb'
  const x = coords(a, m, space),
    y = coords(b, m, space)
  const alpha = a.a * (1 - t) + b.a * t,
    k = premult && alpha ? (t * b.a) / alpha : t
  const i = m === 'lch' || m === 'oklch' ? 2 : m === 'hsv' || m === 'hsl' ? 0 : -1
  const v = x.map((n, j) => n + (y[j]! - n) * k) as V
  if (i === 0 || i === 2) {
    const h = x[1] > 1e-6 ? x[i] : y[i],
      end = y[1] > 1e-6 ? y[i] : h
    v[i] = hue(h + arc(h, end, route) * k)
  }
  const c = alpha || !premult ? read(m, v, alpha, space) : color([0, 0, 0], 0)
  return policy ? mapped(c, policy) : c
}
export function ramp(
  stops: Color[],
  t: number,
  mode: Method,
  route: Arc = 'shorter',
  policy: Mapping = 'reduce',
) {
  if (!stops.length) throw Error('chromaStops')
  const u = clamp(t) * (stops.length - 1),
    i = Math.floor(u)
  return mix(stops[i]!, stops[i + 1] ?? stops[i]!, u - i, mode, route, true, policy)
}
