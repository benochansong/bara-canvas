import { decode, encode, luma, clamp, hue } from './transfer'
export { decode, encode, clamp, hue }
export type V = [number, number, number]
export type White = 'D50' | 'D65'
export const spaces = ['srgb', 'linear-srgb', 'display-p3'] as const
export type Space = (typeof spaces)[number]
export const models = ['rgb', 'hsv', 'hsl', 'hwb', 'xyz', 'lab', 'lch', 'oklab', 'oklch'] as const
export type Model = (typeof models)[number]
export type Color = { v: V; a: number } // Straight, extended sRGB. No UI rounding.
export type Coordinates = { v: V; a: number } & (
  | { model: 'rgb'; space: Space }
  | { model: 'xyz' | 'lab' | 'lch'; white: White }
  | { model: Exclude<Model, 'rgb' | 'xyz' | 'lab' | 'lch'> }
)
export function map([x, y, z]: V, f: (n: number) => number): V {
  return [f(x), f(y), f(z)]
}
export const unit = (x: number) => clamp(x)
export function color(v: V, a = 1): Color {
  if (
    !Number.isFinite(a) ||
    a < 0 ||
    a > 1 ||
    v.length !== 3 ||
    !v.every((n) => Number.isFinite(n) && Math.abs(n) < 1e9)
  )
    throw Error('chromaRange')
  return { v, a }
}
export const bytes = (c: Color, max: 255 | 65535 = 255) =>
  map(c.v, (n) => Math.round(unit(n) * max))
export function normalized(v: V, a = 1, max: 255 | 65535 = 255) {
  if (!v.every((n) => Number.isInteger(n) && n >= 0 && n <= max)) throw Error('chromaRange')
  return color(
    map(v, (n) => n / max),
    a,
  )
}
export const replace = (c: Color, i: 0 | 1 | 2 | 3, n: number) => {
  const v: V = [...c.v]
  if (i === 3) return color(v, n)
  v[i] = n
  return color(v, c.a)
}
export const premultiply = ({ v, a }: Color) =>
  color(
    map(v, (x) => x * a),
    a,
  )
export const straight = ({ v, a }: Color) =>
  color(
    map(v, (x) => (a ? x / a : 0)),
    a,
  )
export const luminance = ({ v: [r, g, b] }: Color) => luma(decode(r), decode(g), decode(b))
export type Matrix = [V, V, V]
export function mul(m: Matrix, [r, g, b]: V): V {
  const row = ([x, y, z]: V) => r * x + g * y + b * z
  return [row(m[0]), row(m[1]), row(m[2])]
}
export function inverse([[a, b, c], [d, e, f], [g, h, i]]: Matrix): Matrix {
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
  const row = (x: number, y: number, z: number): V => [x / det, y / det, z / det]
  return [
    row(e * i - f * h, c * h - b * i, b * f - c * e),
    row(f * g - d * i, a * i - c * g, c * d - a * f),
    row(d * h - e * g, b * g - a * h, a * e - b * d),
  ]
}
// CSS Color 4 primary chromaticities and reference whites, XYZ Y = 1.
const s: Matrix = [
  [506752 / 1228815, 87881 / 245763, 12673 / 70218],
  [87098 / 409605, 175762 / 245763, 12673 / 175545],
  [7918 / 409605, 87881 / 737289, 1001167 / 1053270],
]
const p: Matrix = [
  [608311 / 1250200, 189793 / 714400, 198249 / 1000160],
  [35783 / 156275, 247089 / 357200, 198249 / 2500400],
  [0, 32229 / 714400, 5220557 / 5000800],
]
const si = inverse(s),
  pi = inverse(p)
export const whites: Record<White, V> = {
  D65: [0.3127 / 0.329, 1, (1 - 0.3127 - 0.329) / 0.329],
  D50: [0.3457 / 0.3585, 1, (1 - 0.3457 - 0.3585) / 0.3585],
}
const brad: Matrix = [
    [0.8951, 0.2664, -0.1614],
    [-0.7502, 1.7135, 0.0367],
    [0.0389, -0.0685, 1.0296],
  ],
  back = inverse(brad)
const cone = { D50: mul(brad, whites.D50), D65: mul(brad, whites.D65) }
export { s as srgbXYZ, brad as bradford }
export function adapt(v: V, from: White, to: White) {
  if (!Object.hasOwn(cone, from) || !Object.hasOwn(cone, to)) throw Error('chromaWhite')
  if (from === to) return v
  const t = mul(brad, v)
  for (let i = 0; i < 3; i++) t[i] = (t[i]! * cone[to][i]!) / cone[from][i]!
  return mul(back, t)
}
const f = (x: number) => (x > 216 / 24389 ? Math.cbrt(x) : ((24389 / 27) * x + 16) / 116)
const finv = (x: number) => (x > 6 / 29 ? x ** 3 : ((116 * x - 16) * 27) / 24389)
export function toLab([x, y, z]: V, w: White = 'D50'): V {
  const [u, , v] = whites[w],
    l = f(y)
  return [116 * l - 16, 500 * (f(x / u) - l), 200 * (l - f(z / v))]
}
export function fromLab([L, a, b]: V, w: White = 'D50'): V {
  const [u, , v] = whites[w],
    y = (L + 16) / 116
  return [u * finv(y + a / 500), finv(y), v * finv(y - b / 200)]
}
const lms: Matrix = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005],
]
const ok: Matrix = [
  [0.2104542553, 0.793617785, -0.0040720468],
  [1.9779984951, -2.428592205, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.808675766],
]
const oki = inverse(ok),
  lmsi = inverse(lms)
export const toOK = (linear: V) => mul(ok, map(mul(lms, linear), Math.cbrt))
export const fromOK = (v: V) =>
  mul(
    lmsi,
    map(mul(oki, v), (x) => x ** 3),
  )
const rad = Math.PI / 180
export function polar([l, a, b]: V, fallback = 0): V {
  const c = Math.hypot(a, b)
  return c < 1e-7 ? [l, 0, fallback] : [l, c, hue(Math.atan2(b, a) / rad)]
}
export const rectangular = ([l, c, h]: V): V => [l, c * Math.cos(h * rad), c * Math.sin(h * rad)]
function cylindrical([r, g, b]: V, m: Model, fallback: number): V {
  const v = Math.max(r, g, b),
    min = Math.min(r, g, b),
    d = v - min,
    l = (v + min) * 0.5
  const h =
    d < 1e-10
      ? fallback
      : hue(60 * (v === r ? (g - b) / d : v === g ? (b - r) / d + 2 : (r - g) / d + 4))
  if (m === 'hwb') return [h, min * 100, (1 - v) * 100]
  const k = m === 'hsv' ? v : 1 - Math.abs(2 * l - 1)
  return [h, d < 1e-10 || !k ? 0 : (100 * d) / k, 100 * (m === 'hsv' ? v : l)]
}
function fromCylinder([h, y, z]: V, m: Model): V {
  const v = z / 100,
    s = y / 100
  if (m === 'hwb' && s + v >= 1) {
    const n = s / (s + v)
    return [n, n, n]
  }
  const c = m === 'hwb' ? 1 - s - v : (m === 'hsl' ? 1 - Math.abs(v * 2 - 1) : v) * s
  const k = m === 'hwb' ? s : v - c * (m === 'hsl' ? 0.5 : 1)
  const a = hue(h) / 60,
    x = c * (1 - Math.abs((a % 2) - 1))
  return map(
    a < 1
      ? [c, x, 0]
      : a < 2
        ? [x, c, 0]
        : a < 3
          ? [0, c, x]
          : a < 4
            ? [0, x, c]
            : a < 5
              ? [x, 0, c]
              : [c, 0, x],
    (n) => n + k,
  )
}
export const linear = (v: V, space: Space) =>
  space === 'display-p3' ? mul(pi, mul(s, map(v, decode))) : map(v, decode)
export function rgbSpace(v: V, space: Space) {
  if (!spaces.includes(space)) throw Error('chromaSpace')
  return space === 'srgb'
    ? v
    : space === 'linear-srgb'
      ? map(v, decode)
      : map(linear(v, space), encode)
}
export function coords(
  c: Color,
  m: Model,
  space: Space = 'srgb',
  white: White = m === 'xyz' ? 'D65' : 'D50',
  fallback = 0,
): V {
  switch (m) {
    case 'rgb':
      return rgbSpace(c.v, space)
    case 'hsl':
    case 'hsv':
    case 'hwb':
      return cylindrical(c.v, m, fallback)
    case 'oklab':
    case 'oklch': {
      const t = toOK(map(c.v, decode))
      return m === 'oklab' ? t : polar(t, fallback)
    }
    case 'xyz':
    case 'lab':
    case 'lch': {
      const xyz = adapt(mul(s, map(c.v, decode)), 'D65', white)
      if (m === 'xyz') return xyz
      const lab = toLab(xyz, white)
      return m === 'lab' ? lab : polar(lab, fallback)
    }
    default:
      throw Error('chromaModel')
  }
}
export function read(
  m: Model,
  v: V,
  a = 1,
  space: Space = 'srgb',
  white: White = m === 'xyz' ? 'D65' : 'D50',
): Color {
  if (!models.includes(m) || !spaces.includes(space) || !Object.hasOwn(whites, white))
    throw Error('chromaModel')
  color(v, a)
  switch (m) {
    case 'rgb':
      return color(
        space === 'srgb'
          ? v
          : map(space === 'linear-srgb' ? v : mul(si, mul(p, map(v, decode))), encode),
        a,
      )
    case 'hsl':
    case 'hsv':
    case 'hwb':
      return color(fromCylinder(v, m), a)
    case 'oklab':
    case 'oklch':
      return color(map(fromOK(m === 'oklab' ? v : rectangular(v)), encode), a)
    default:
      return color(
        map(
          mul(
            si,
            adapt(m === 'xyz' ? v : fromLab(m === 'lab' ? v : rectangular(v), white), white, 'D65'),
          ),
          encode,
        ),
        a,
      )
  }
}
export const mappings = ['clip', 'reduce', 'preserve'] as const
export type Mapping = (typeof mappings)[number]
export function inside(c: Color, space: Space = 'srgb') {
  if (!spaces.includes(space)) throw Error('chromaSpace')
  return linear(c.v, space).every((x) => Number.isFinite(x) && x >= -1e-7 && x <= 1 + 1e-7)
}
export function maxChroma(l: number, h: number, space: Space) {
  let lo = 0,
    hi = 1
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) * 0.5
    if (inside(read('oklch', [l, mid, h]), space)) lo = mid
    else hi = mid
  }
  return lo
}
export function mapped(c: Color, method: Mapping = 'reduce', space: Space = 'srgb'): Color {
  if (inside(c, space)) return c
  if (method === 'clip') return read('rgb', map(rgbSpace(c.v, space), unit), c.a, space)
  const [l, ch, h] = coords(c, 'oklch')
  let L = unit(l),
    C = Math.min(ch, maxChroma(L, h, space))
  // Preserve hue with a small lightness search to minimise perceptual error.
  if (method === 'preserve')
    for (let i = -8; i <= 8; i++) {
      const t = unit(l + i / 80),
        k = Math.min(ch, maxChroma(t, h, space))
      if (Math.hypot(l - t, ch - k) < Math.hypot(l - L, ch - C)) {
        L = t
        C = k
      }
    }
  // The inverse OKLab matrix has finite coefficients. At white even zero
  // chroma may exceed unity by a few ULPs of the published matrix.
  const result = read('oklch', [L, C, h], c.a)
  return read('rgb', map(rgbSpace(result.v, space), unit), c.a, space)
}
export function convert(
  input: Coordinates,
  model: Model,
  space: Space = 'srgb',
  white: White = model === 'xyz' ? 'D65' : 'D50',
  policy?: Mapping,
) {
  const sourceSpace = input.model === 'rgb' ? input.space : 'srgb'
  const original = read(
    input.model,
    input.v,
    input.a,
    sourceSpace,
    'white' in input ? input.white : undefined,
  )
  const out = !inside(original, space),
    applied = out && !!policy
  const result = applied ? mapped(original, policy, space) : original
  const v = coords(result, model, space, white),
    a = result.a
  const output: Coordinates =
    model === 'rgb'
      ? { model, v, a, space }
      : model === 'lab' || model === 'lch' || model === 'xyz'
        ? { model, v, a, white }
        : { model, v, a }
  return {
    output,
    source: input.model,
    target: model,
    sourceSpace,
    targetSpace: space,
    out,
    applied,
    warnings: out ? [applied ? 'mapped' : 'out'] : [],
  }
}
