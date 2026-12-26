import { luminance } from '../magnetic/edges'
export type Lab = [number, number, number]
export type RGBA = [number, number, number, number]
import { decode, lut } from '../../core/chroma/transfer'
import { toOK } from '../../core/chroma/math'
export const linear = (v: number) => decode(v / 255)
const ok = (r: number, g: number, b: number) =>
  toOK([lut[r] ?? linear(r), lut[g] ?? linear(g), lut[b] ?? linear(b)])
export const okDistance = (p: RGBA, r: number, g: number, b: number) =>
  100 * de76(ok(p[0], p[1], p[2]), ok(r, g, b))
export function xyz(r: number, g: number, b: number): Lab {
  r = lut[r] ?? linear(r)
  g = lut[g] ?? linear(g)
  b = lut[b] ?? linear(b)
  return [
    0.4124564 * r + 0.3575761 * g + 0.1804375 * b,
    0.2126729 * r + 0.7151522 * g + 0.072175 * b,
    0.0193339 * r + 0.119192 * g + 0.9503041 * b,
  ]
}
const f = (x: number) => (x > 216 / 24389 ? Math.cbrt(x) : ((24389 / 27) * x + 16) / 116)
export function lab(r: number, g: number, b: number): Lab {
  const [x, y, z] = xyz(r, g, b),
    l = f(y)
  return [116 * l - 16, 500 * (f(x / 0.95047) - l), 200 * (l - f(z / 1.08883))]
}
export const de76 = (p: Lab, q: Lab) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
const rad = Math.PI / 180
const hue = (a: number, b: number) =>
  a === 0 && b === 0 ? 0 : (Math.atan2(b, a) / rad + 360) % 360
const factor = (c: number) => Math.sqrt(c ** 7 / (c ** 7 + 25 ** 7))
// CIEDE2000, unit parametric factors. Resolve antipodal hues on the short-arc boundary.
export function de00([l, a, b]: Lab, [m, d, e]: Lab) {
  const g = 1 + 0.5 * (1 - factor((Math.hypot(a, b) + Math.hypot(d, e)) * 0.5))
  a *= g
  d *= g
  const c1 = Math.hypot(a, b),
    c2 = Math.hypot(d, e),
    c = (c1 + c2) / 2
  const h1 = hue(a, b),
    h2 = hue(d, e),
    zero = !c1 || !c2,
    sum = h1 + h2,
    diff = h2 - h1
  const beyond = Math.abs(diff) > 180 + 1e-10
  const dh = zero ? 0 : beyond ? diff - Math.sign(diff) * 360 : diff
  const h = zero ? sum : (sum + (beyond ? (sum < 360 ? 360 : -360) : 0)) / 2
  const t =
    1 -
    0.17 * Math.cos((h - 30) * rad) +
    0.24 * Math.cos(2 * h * rad) +
    0.32 * Math.cos((3 * h + 6) * rad) -
    0.2 * Math.cos((4 * h - 63) * rad)
  const ll = ((l + m) / 2 - 50) ** 2
  const dl = (m - l) / (1 + (0.015 * ll) / Math.sqrt(20 + ll))
  const dc = (c2 - c1) / (1 + 0.045 * c)
  const deltaH = (2 * Math.sqrt(c1 * c2) * Math.sin((rad * dh) / 2)) / (1 + 0.015 * c * t)
  const rt = -2 * factor(c) * Math.sin(60 * rad * Math.exp(-(((h - 275) / 25) ** 2)))
  return Math.sqrt(dl * dl + dc * dc + deltaH * deltaH + rt * dc * deltaH)
}
export const hex = ([r, g, b]: RGBA) =>
  '#' +
  [r, g, b]
    .map((n) => Math.round(n).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
export const fromHex = (s: string): RGBA => [
  parseInt(s.slice(1, 3), 16),
  parseInt(s.slice(3, 5), 16),
  parseInt(s.slice(5), 16),
  255,
]
export function describe(rgba: RGBA) {
  const [r, g, b] = rgba
  return { rgba, hex: hex(rgba), lab: lab(r, g, b), y: luminance(r, g, b) }
}
export type Sample = ReturnType<typeof describe>
export const metrics = [
  'cwMax',
  'cwEuclidean',
  'cwNormalized',
  'cw76',
  'cw00',
  'cwOK',
  'mgLight',
  'cwAlpha',
] as const
export type Metric = (typeof metrics)[number]
export function difference(a: Sample, b: Sample, m: Metric) {
  if (m === 'cwAlpha') return Math.abs(a.rgba[3] - b.rgba[3])
  if (m === 'mgLight') return Math.abs(a.y - b.y)
  if (m === 'cw76') return de76(a.lab, b.lab)
  if (m === 'cw00') return de00(a.lab, b.lab)
  return rgbDistance(a.rgba, b.rgba[0], b.rgba[1], b.rgba[2], m)
}
export function rgbDistance(p: RGBA, r: number, g: number, b: number, m: Metric) {
  if (m === 'cwOK') return okDistance(p, r, g, b)
  const x = Math.abs(p[0] - r),
    y = Math.abs(p[1] - g),
    z = Math.abs(p[2] - b)
  return m === 'cwMax'
    ? Math.max(x, y, z)
    : Math.sqrt((x * x + y * y + z * z) / (m === 'cwNormalized' ? 3 : 1))
}
