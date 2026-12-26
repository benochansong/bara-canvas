import { type V, unit, rgbSpace, read } from '../math'
import {
  type Table,
  type Stack,
  type Fn,
  type Step,
  type Method,
  type Dimension,
  index,
  pixels,
  white,
  zero,
  generate,
  fork,
  requireValue,
} from './model'
const mix = (x: number, y: number, f: number) => x + f * (y - x)
export const blend = (a: V, b: V, f: number): V => [
  mix(a[0], b[0], f),
  mix(a[1], b[1], f),
  mix(a[2], b[2], f),
]
const slope = (a: number, b: number) => (a * b <= 0 ? 0 : (2 * a * b) / (a + b))
const cell = (x: number, n: number) => Math.max(0, Math.min(n - 2, Math.floor(x)))
export function sampler(t: Table, warn?: () => void): Fn {
  const a = pixels(t),
    { min, max, method, boundary, type, size: n } = t,
    N = n - 1
  const scale: V = [N / (max[0] - min[0]), N / (max[1] - min[1]), N / (max[2] - min[2])]
  function channel(x: number, c: number) {
    if (method === 'Nearest') return a[3 * Math.round(unit(x / N) * N) + c]!
    const i = cell(x, n),
      p = 3 * i + c,
      f = x - i,
      b = a[p]!,
      d = a[p + 3]!
    if (method === 'Linear' || f < 0 || f > 1) return mix(b, d, f)
    const m = i === 0 ? d - b : slope(b - a[p - 3]!, d - b),
      s = i === n - 2 ? d - b : slope(d - b, a[p + 6]! - d)
    return mix(b, d, f * f * (3 - 2 * f)) + f * (1 - f) * ((1 - f) * m - f * s)
  }
  return (v) => {
    let x = (v[0] - min[0]) * scale[0],
      y = (v[1] - min[1]) * scale[1],
      z = (v[2] - min[2]) * scale[2]
    if (x < 0 || y < 0 || z < 0 || x > N || y > N || z > N) {
      if (boundary === 'Bypass') return v
      if (boundary === 'Warn') warn?.()
      if (boundary !== 'Extrapolate' || method === 'Nearest') {
        x = unit(x / N) * N
        y = unit(y / N) * N
        z = unit(z / N) * N
      }
    }
    if (type === '1D') return [channel(x, 0), channel(y, 1), channel(z, 2)]
    if (method === 'Nearest') {
      const i = index(Math.round(x), Math.round(y), Math.round(z), n)
      return [a[i]!, a[i + 1]!, a[i + 2]!]
    }
    const r = cell(x, n),
      g = cell(y, n),
      b = cell(z, n),
      o = index(r, g, b, n),
      G = 3 * n,
      B = G * n
    x -= r
    y -= g
    z -= b
    if (method === 'Trilinear') {
      const plane = (k: number) =>
        mix(mix(a[k]!, a[k + 3]!, x), mix(a[k + G]!, a[k + G + 3]!, x), y)
      const c = (k: number) => mix(plane(k), plane(k + B), z)
      return [c(o), c(o + 1), c(o + 2)]
    }
    // Sort the three fractional coordinates with their axis strides.
    let j = 3,
      k = G
    if (x < y) {
      ;[x, y] = [y, x]
      ;[j, k] = [k, j]
    }
    if (y < z) {
      ;[y, z] = [z, y]
      k = B
    }
    if (x < y) {
      ;[x, y] = [y, x]
      ;[j, k] = [k, j]
    }
    const c = (i: number) =>
      (1 - x) * a[i]! + (x - y) * a[i + j]! + (y - z) * a[i + j + k]! + z * a[i + 3 + G + B]!
    return [c(o), c(o + 1), c(o + 2)]
  }
}
const Y = ([r, g, b]: V) => 0.2126 * r + 0.7152 * g + 0.0722 * b
export function combine(a: V, b: V, w: number, mode: Step['mode'] = 'Normal'): V {
  if (mode === 'Normal') return blend(a, b, w)
  const l = Y(a),
    d = Y(b) - l
  if (mode === 'Color' || mode === 'Luminance')
    return blend(
      a,
      mode === 'Color' ? [b[0] - d, b[1] - d, b[2] - d] : [a[0] + d, a[1] + d, a[2] + d],
      w,
    )
  const i = ['Red', 'Green', 'Blue'].indexOf(mode)
  if (i >= 0) {
    const v: V = [...a]
    v[i] = mix(a[i]!, b[i]!, w)
    return v
  }
  return blend(
    a,
    b,
    w *
      unit(
        mode === 'Shadows'
          ? 1 - 2 * l
          : mode === 'Highlights'
            ? 2 * l - 1
            : 1 - Math.abs(2 * l - 1),
      ),
  )
}
export function transform(s: Stack, warn?: () => void): Fn {
  const seq = s.stack
    .filter((x) => x.enabled && x.intensity && s.enabled)
    .map(({ table, shaper, mode, intensity }) => {
      const f = sampler(table, warn),
        shape = shaper && sampler(shaper, warn)
      return (v: V) => {
        let a = table.input === 'srgb' ? v : rgbSpace(v, table.input)
        if (shape) a = shape(a)
        const value = f(a),
          b =
            table.boundary === 'Extrapolate'
              ? (value.map((n) => Math.max(-1e6, Math.min(1e6, n))) as V)
              : value,
          out = table.output === 'srgb' ? b : read('rgb', b, 1, table.output).v
        return intensity === 1 && mode === 'Normal' ? out : combine(v, out, intensity, mode)
      }
    })
  return (v) => {
    for (const fn of seq) v = fn(v)
    return v
  }
}
export function render(bytes: Uint8ClampedArray, s: Stack, warn?: () => void) {
  const a = new Uint8ClampedArray(bytes),
    fn = transform(s, warn)
  for (let i = 0; i < a.length; i += 4)
    if (a[i + 3]) {
      const [r, g, b] = fn([a[i]! / 255, a[i + 1]! / 255, a[i + 2]! / 255])
      a[i] = r * 255
      a[i + 1] = g * 255
      a[i + 2] = b * 255
    }
  return a
}
export function resample(t: Table, size: number, method: Method = t.method) {
  const next = generate(t.name, size, sampler({ ...t, method }), t.type, t.min, t.max)
  return fork(t, { size, data: next.data, method })
}
export function shaper(
  kind: 'Linear' | 'Log' | 'Curve',
  size: number,
  lo: number,
  hi: number,
  power: number,
  outMin = 0,
  outMax = 1,
) {
  requireValue(hi > lo && power > 0)
  return generate(
    kind,
    size,
    (v) =>
      v.map((x) => {
        const t = unit((x - lo) / (hi - lo))
        return mix(
          outMin,
          outMax,
          kind === 'Log'
            ? Math.log1p(t * power) / Math.log1p(power)
            : kind === 'Curve'
              ? t ** power
              : t,
        )
      }) as V,
    '1D',
    [lo, lo, lo],
    [hi, hi, hi],
  )
}
export function convert(
  name: string,
  n: number,
  input: Table['input'],
  output: Table['output'],
  type: Dimension = '3D',
) {
  requireValue(type === '3D' || (input !== 'display-p3' && output !== 'display-p3'))
  return {
    ...generate(name, n, (v) => rgbSpace(read('rgb', v, 1, input).v, output), type, zero, white),
    input,
    output,
    category: 'Technical',
  }
}
