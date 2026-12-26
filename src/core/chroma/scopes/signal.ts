import {
  adapt,
  bradford,
  decode,
  inverse,
  map,
  mul,
  srgbXYZ,
  toLab,
  toOK,
  unit,
  whites,
  type Matrix,
  type V,
} from '../math'
import type { Options, Channel, Point, Look, Range } from './model'
const coefficients = {
  '709': [0.2126, 0.7152, 0.0722],
  '601': [0.299, 0.587, 0.114],
  '2020': [0.2627, 0.678, 0.0593],
} as const
export function ycc([r, g, b]: V, m: Options['matrix']): V {
  const [kr, kg, kb] = coefficients[m],
    y = r === g && g === b ? r : kr * r + kg * g + kb * b
  return [y, (b - y) / (2 * (1 - kb)), (r - y) / (2 * (1 - kr))]
}
export function limits(bits: number, limited: boolean, chroma = false): Point {
  const s = 2 ** (bits - 8)
  return limited ? [16 * s, (chroma ? 240 : 235) * s] : [0, 2 ** bits - 1]
}
export function ire(n: number, bits: number, limited: boolean) {
  const [lo, hi] = limits(bits, limited)
  return ((n - lo) / (hi - lo)) * 100
}
export function display(x: number, o: Options, chroma = false) {
  if (o.unit === '0–1') return x - (chroma ? 0.5 : 0)
  if (o.unit === 'IRE' || o.unit === '%') return 100 * (x - (chroma ? 0.5 : 0))
  const [lo, hi] = limits(+o.unit, o.limited, chroma)
  return Math.round(lo + x * (hi - lo))
}
export function chromaticity([x, y, z]: V, uv = false): Point | undefined {
  const d = uv ? x + 15 * y + 3 * z : x + y + z
  if (Math.abs(d) > 1e-12) return uv ? [(4 * x) / d, (9 * y) / d] : [x / d, y / d]
}
export function primaries(o: Options) {
  const p = [0.68, 0.32, 0.265, 0.69, 0.15, 0.06]
  return {
    sRGB: [0.64, 0.33, 0.3, 0.6, 0.15, 0.06],
    P3: p,
    'DCI-P3': p,
    '2020': [0.708, 0.292, 0.17, 0.797, 0.131, 0.046],
    'Adobe RGB': [0.64, 0.33, 0.21, 0.71, 0.15, 0.06],
    Custom: o.custom,
  }[o.target]
}
export const xyz = (x: number, y: number): V => [x / y, 1, (1 - x - y) / y]
export const white = (o: Options) => (o.target === 'DCI-P3' ? xyz(0.314, 0.351) : whites.D65)
export function gamutMatrix(o: Options): Matrix {
  const a = primaries(o)
  const rows = [0, 2, 4].map((i) => xyz(a[i]!, a[i + 1]!))
  const m = [0, 1, 2].map((i) => rows.map((row) => row[i]!) as V) as Matrix,
    w = white(o)
  const scale = mul(inverse(m), w)
  if (!scale.every((x) => x > 1e-7 && Number.isFinite(x))) throw Error('primaries')
  const dest = inverse(m.map((row) => row.map((x, i) => x * scale[i]!) as V) as Matrix)
  if (o.target !== 'DCI-P3') return dest
  const src = mul(bradford, whites.D65),
    to = mul(bradford, w)
  const cat = bradford.map((row, i) => row.map((x) => (x * to[i]!) / src[i]!) as V) as Matrix
  const product = (a: Matrix, b: Matrix) =>
    a.map((row) =>
      [0, 1, 2].map((i) => row[0] * b[0][i]! + row[1] * b[1][i]! + row[2] * b[2][i]!),
    ) as Matrix
  return product(product(dest, inverse(bradford)), cat)
}
export const factor = (c: Channel) =>
  c === 'Hue' ? 360 : c === 'Lab C' ? 160 : c === 'OK C' ? 0.4 : c === 'Lightness' ? 100 : 1
export const direction = (u: number, v: number) => (Math.atan2(v, u) * 180) / Math.PI
export const angleDiff = (a: number, b: number) => ((a - b + 540) % 360) - 180
export function signal(v: V, a: number, o: Options, m = gamutMatrix(o)) {
  const [R, G, B] = v,
    [l, cb, cr] = ycc(v, o.matrix),
    lin = map(v, decode),
    [r, g, b] = lin
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b,
    X = mul(srgbXYZ, lin),
    xy = chromaticity(X, o.uv)
  const [L, A, D] = toLab(adapt(X, 'D65', 'D50')),
    [, u, t] = toOK(lin)
  const max = Math.max(...v),
    min = Math.min(...v),
    d = max - min
  const h =
    d === 0
      ? 0
      : (((max === R ? (G - B) / d : max === G ? 2 + (B - R) / d : 4 + (R - G) / d) + 6) % 6) / 6
  const tRGB = mul(m, X),
    negative = Math.min(...tRGB) < -o.epsilon,
    above = Math.max(...tRGB) > 1 + o.epsilon
  const k =
    Number(R <= o.clip || R >= 1 - o.clip) +
    Number(G <= o.clip || G >= 1 - o.clip) +
    Number(B <= o.clip || B >= 1 - o.clip)
  const values = { R, G, B, 'Y′': l, Y, Lightness: L / 100, RGB: l }
  const magnitude = Math.sqrt(cb * cb + cr * cr),
    angle = direction(cb, cr)
  const channels: Record<Channel, number> = {
    Signal: values[o.basis],
    R,
    G,
    B,
    'Y′': l,
    Cb: cb + 0.5,
    Cr: cr + 0.5,
    Y,
    Lightness: L / 100,
    Alpha: a,
    Magnitude: magnitude,
    Hue: h,
    HSV: max > 0 ? d / max : 0,
    HSL: d > 0 ? d / Math.max(1e-10, 1 - Math.abs(max + min - 1)) : 0,
    'OK C': Math.sqrt(u * u + t * t) / 0.4,
    'Lab C': Math.sqrt(A * A + D * D) / 160,
  }
  const s = channels.Signal
  const flags = {
    Shadow: s <= o.black,
    Highlight: s >= o.white,
    Dark: s < o.shadow,
    Mid: s >= o.shadow && s < o.high,
    Bright: s >= o.high,
    Clipping: k > 0,
    Single: k === 1,
    All: k === 3,
    Near: k === 0 && (min <= o.clip + 0.02 || max >= 0.98 - o.clip),
    Black: max <= o.clip,
    White: min >= 1 - o.clip,
    RangeError: min < 0 || max > 1,
    Negative: negative,
    Above: above,
    Gamut: negative || above,
    Boundary: !negative && !above && (Math.min(...tRGB) <= 0.01 || Math.max(...tRGB) >= 0.99),
    Chromaticity: !!xy && negative,
    Luminance: Y < 0 || Y > 1,
    Neutral: magnitude < o.neutral,
    Low: magnitude < 0.1,
    High: magnitude > 0.4,
    Saturated: channels.HSV >= 0.95,
    Skin: magnitude > o.neutral && Math.abs(angleDiff(angle, o.skin)) <= o.tolerance,
  }
  return { channels, flags, xy, angle, lin, X }
}
export type Signal = ReturnType<typeof signal>
export function zebra(n: number, z: Look['z1']) {
  switch (z.mode) {
    case 'Above':
      return n >= z.value
    case 'Below':
      return n <= z.value
    case 'Between':
      return n >= Math.min(z.value, z.end) && n <= Math.max(z.value, z.end)
    case 'Around':
      return n >= z.value - z.end - 1e-12 && n <= z.value + z.end + 1e-12
    default:
      return false
  }
}
export function zone(n: number, b: Look['bands']) {
  return b.findIndex((v) => n < v.end || (v.end === 1 && n === 1))
}
export const mapVector = (x: number) => 0.5 + (x - 0.5) / 1.4
export function targetPoint(color: V, o: Options): Point {
  const [, cb, cr] = ycc(color.map((x) => x * o.bar) as V, o.matrix)
  return [mapVector(0.5 + cb), mapVector(0.5 + cr)]
}
export function point(s: Signal, x: number, r: Pick<Range, 'plot' | 'channel'>): Point | undefined {
  const c = s.channels
  switch (r.plot) {
    case 'Vectorscope':
      return [mapVector(c.Cb), mapVector(c.Cr)]
    case 'CIE':
    case 'Gamut':
      return s.xy
    case 'Histogram':
    case 'Saturation':
      return [unit(c[r.channel]), 0.5]
    default:
      return [x, c[r.channel]]
  }
}
export function match(s: Signal, x: number, r: Range) {
  const p = point(s, x, r)
  return !!p && p[0] >= r.x && p[0] <= r.x2 && p[1] >= r.y && p[1] <= r.y2
}
export function mark(s: Signal, x: number, l: Look, r?: Range) {
  const n = s.channels.Signal
  switch (l.overlay) {
    case 'None':
      return false
    case 'Range':
      return !!r && match(s, x, r)
    case 'False':
    case 'Zone':
      return zone(s.channels[l.falseBasis], l.bands) === l.zone
    case 'Zebra':
      return zebra(n, l.z1) || zebra(n, l.z2)
    default:
      return s.flags[l.overlay]
  }
}
