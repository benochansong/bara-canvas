import { z } from 'zod'
import { ink, id, uid } from './model'
import { clamp, coords, mapped, read, type Color, type V } from '../math'
import { distance, mix, arc } from '../mix'
import { fromHex } from '../text'
export const criteria = [
  'Exact',
  'RGB',
  'ΔE76',
  'ΔE2000',
  'OKLab',
  'Hue',
  'Lightness',
  'Chroma',
] as const
const percent = z.number().min(0).max(1)
const pair = z.strictObject({ id, from: ink, to: ink, enabled: z.boolean() })
export const replacement = z.strictObject({
  kind: z.literal('colorReplace'),
  criteria: z.enum(criteria),
  pairs: z
    .array(pair)
    .min(1)
    .max(32)
    .refine((a) => new Set(a.map((p) => p.id)).size === a.length),
  tolerance: z.number().min(0).max(500),
  softness: percent,
  light: z.boolean(),
  chroma: z.boolean(),
  texture: z.boolean(),
  neutrals: z.boolean(),
  protected: z.array(ink).max(64),
})
export type Replacement = z.infer<typeof replacement>
export const mapping = (from: Color, to: Color) => ({ id: uid(), from, to, enabled: true })
export const start = (from = fromHex('#2878ff'), to = fromHex('#ff597f')): Replacement => ({
  kind: 'colorReplace',
  criteria: 'RGB',
  pairs: [mapping(from, to)],
  tolerance: 24,
  softness: 0.4,
  light: false,
  chroma: false,
  texture: false,
  neutrals: false,
  protected: [],
})
const rgb = (a: Color, b: Color) =>
  255 * Math.hypot(a.v[0] - b.v[0], a.v[1] - b.v[1], a.v[2] - b.v[2])
export function difference(c: Color, a: Color, method: Replacement['criteria']) {
  if (method === 'Exact' || method === 'RGB') return rgb(c, a)
  if (method === 'ΔE76' || method === 'ΔE2000' || method === 'OKLab')
    return (
      distance(c, a, method === 'ΔE76' ? '76' : method === 'OKLab' ? 'ok' : '00') *
      (method === 'OKLab' ? 100 : 1)
    )
  const [x, y, h] = coords(c, 'oklch'),
    [l, k, t] = coords(a, 'oklch')
  return method === 'Hue'
    ? Math.abs(arc(h, t, 'shorter'))
    : 100 * Math.abs(method === 'Lightness' ? x - l : y - k)
}
export function match(c: Color, o: Replacement) {
  let best = Infinity,
    pair: Replacement['pairs'][number] | undefined
  const limit = o.criteria === 'Exact' ? 1e-6 : o.tolerance
  if (o.protected.some((a) => rgb(a, c) < 1e-5) || (o.neutrals && coords(c, 'oklch')[1] < 0.025))
    return { weight: 0 }
  for (const p of o.pairs) {
    if (!p.enabled) continue
    const d = difference(c, p.from, o.criteria)
    if (d <= limit && d < best) {
      pair = p
      best = d
    }
  }
  const u =
    limit && o.softness && o.criteria !== 'Exact' ? clamp((limit - best) / (limit * o.softness)) : 1
  return { pair, weight: pair ? u * u * (3 - 2 * u) : 0 }
}
export function replace(c: Color, o: Replacement, mask = false): Color {
  const { pair: p, weight } = match(c, o)
  if (mask) return { v: [weight, weight, weight], a: c.a }
  if (!p || !weight) return c
  let target = p.to
  if (o.light || o.chroma || o.texture) {
    const [l, k, h] = coords(target, 'oklch'),
      [x, y] = coords(c, 'oklch')
    const level = o.light ? x : o.texture ? clamp(l + x - coords(p.from, 'oklch')[0]) : l
    target = mapped(read('oklch', [level, o.chroma ? y : k, h], target.a))
  }
  const w = target.a * weight
  return { v: c.v.map((n, i) => clamp(n + (target.v[i]! - n) * w)) as V, a: c.a }
}
export function compile(o: Replacement) {
  const cache = new Map<number, V>()
  return (r: number, g: number, b: number) => {
    const id = (r << 16) | (g << 8) | b,
      old = cache.get(id)
    if (old) return old
    const c = replace({ v: [r / 255, g / 255, b / 255], a: 1 }, o)
    const out = c.v.map((n) => clamp(n) * 255) as V
    if (cache.size < 16384) cache.set(id, out)
    return out
  }
}
export const sliders = [
  'Hue',
  'Saturation',
  'Chroma',
  'Lightness',
  'Temperature',
  'Tint',
  'Shade',
  'Mix',
  'Contrast',
] as const
export function adjust(c: Color, key: (typeof sliders)[number], n: number, other: Color) {
  if (!n) return c
  if (key === 'Mix' || key === 'Tint' || key === 'Shade')
    return mapped(
      mix(
        c,
        key === 'Mix' ? other : { ...fromHex(key === 'Tint' ? '#fff' : '#000'), a: c.a },
        clamp(n),
      ),
    )
  if (key === 'Saturation') {
    const v = coords(c, 'hsl')
    v[1] = clamp(v[1] * (1 + n), 100)
    return mapped(read('hsl', v, c.a))
  }
  const v = coords(c, 'oklch')
  if (key === 'Lightness') v[0] = clamp(v[0] + n)
  if (key === 'Contrast') v[0] = clamp(0.5 + (v[0] - 0.5) * (1 + n))
  if (key === 'Chroma') v[1] *= 1 + n
  if (key === 'Hue') v[2] += n * 180
  if (key === 'Temperature') v[2] += arc(v[2], n > 0 ? 65 : 245, 'shorter') * Math.abs(n)
  return mapped(read('oklch', v, c.a))
}
