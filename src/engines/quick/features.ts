import { detect, finalize, type Pixels } from '../magnetic/edges'
import { initial } from '../magnetic/settings'
import { lab } from '../color/space'
import type { Options } from './settings'
export function texture(y: Float32Array, w: number, diameter: number) {
  const h = y.length / w,
    stride = w + 1,
    r = diameter >> 1
  const sum = new Float64Array(stride * (h + 1)),
    sq = new Float64Array(sum.length)
  for (let j = 0; j < h; j++) {
    let a = 0,
      b = 0
    for (let x = 0; x < w; x++) {
      const i = (j + 1) * stride + x + 1,
        v = y[j * w + x]!
      a += v
      b += v * v
      sum[i] = sum[i - stride]! + a
      sq[i] = sq[i - stride]! + b
    }
  }
  const result = new Float32Array(y.length)
  for (let j = 0; j < h; j++)
    for (let x = 0; x < w; x++) {
      const l = Math.max(0, x - r),
        u = Math.max(0, j - r),
        b = Math.min(h, j + r + 1),
        d = Math.min(w, x + r + 1)
      const n = (b - u) * (d - l),
        a = u * stride + l,
        f = u * stride + d,
        g = b * stride + l,
        m = b * stride + d
      const mean = (sum[m]! - sum[f]! - sum[g]! + sum[a]!) / n
      result[j * w + x] = Math.sqrt(
        Math.max(0, (sq[m]! - sq[f]! - sq[g]! + sq[a]!) / n - mean * mean),
      )
    }
  return result
}
export function extract(p: Pixels, o: Options) {
  const fast = o.quality === 'mgFast',
    settings = { ...initial, sigma: fast ? 0 : 0.65 }
  const edge = finalize(detect(p, settings), settings)
  const n = p.width * p.height,
    colors = new Float32Array(4 * n)
  const tex = fast ? new Float32Array(n) : texture(edge.luma, p.width, o.window)
  for (let i = 0; i < n; i++) {
    const j = i * 4,
      a = p.data[j + 3]! / 255
    if (!a) continue
    const [l, u, v] = lab(p.data[j]!, p.data[j + 1]!, p.data[j + 2]!)
    colors[j] = l
    colors[j + 1] = u
    colors[j + 2] = v
    colors[j + 3] = a
  }
  return {
    ...p,
    colors,
    tex,
    light: edge.luma,
    edge: edge.score,
    direction: edge.direction,
    ridge: edge.ridge,
  }
}
export type Features = ReturnType<typeof extract>
export type Cluster = {
  l: number
  a: number
  b: number
  alpha: number
  light: number
  texture: number
  edge: number
  weight: number
  variance: number
}
export function models(f: Features, seeds: Int16Array, sign: number, weak = false) {
  const bins = new Map<number, Cluster>(),
    { colors: c, width: w } = f
  for (let i = 0; i < seeds.length; i++) {
    const v = seeds[i]! * sign
    const rim = weak && !v && (i < w || i >= seeds.length - w || i % w === 0 || i % w === w - 1)
    if (!rim && v < 32) continue
    const j = i * 4,
      l = c[j]!,
      a = c[j + 1]!,
      b = c[j + 2]!,
      alpha = c[j + 3]!
    const k =
      (l >> 3) * 65536 + ((a + 128) >> 4) * 1024 + ((b + 128) >> 4) * 16 + Math.round(alpha * 8)
    let p = bins.get(k)
    if (!p) {
      p = { l: 0, a: 0, b: 0, alpha: 0, light: 0, texture: 0, edge: 0, weight: 0, variance: 0 }
      bins.set(k, p)
    }
    const weight = rim ? 0.01 : v / 255
    p.weight += weight
    const ratio = weight / p.weight,
      dl = l - p.l
    p.l += dl * ratio
    p.a += (a - p.a) * ratio
    p.b += (b - p.b) * ratio
    p.alpha += (alpha - p.alpha) * ratio
    p.light += (f.light[i]! - p.light) * ratio
    p.texture += (f.tex[i]! - p.texture) * ratio
    p.edge += (f.edge[i]! - p.edge) * ratio
    p.variance += weight * dl * (l - p.l)
  }
  const result = [...bins.values()].sort((a, b) => b.weight - a.weight).slice(0, 12)
  for (const p of result) p.variance /= p.weight
  return result
}
export function distance(
  model: Cluster[],
  l: number,
  a: number,
  b: number,
  alpha: number,
  light: number,
  tex: number,
  o: Options,
) {
  let best = 1
  for (const p of model) {
    const delta = Math.sqrt((l - p.l) ** 2 + (a - p.a) ** 2 + (b - p.b) ** 2)
    const diff = Math.min(
      1,
      Math.max(Math.abs(alpha - p.alpha) * 1.6, (delta + Math.abs(light - p.light) * 22) / 84),
    )
    const texture = Math.min(1, Math.abs(tex - p.texture) * 5)
    const tw = o.quality === 'mgFast' || o.strategy === 'qsRegion' ? 0 : o.texture / 100
    const score =
      diff * (0.65 + o.color / 150) +
      tw * texture * (0.32 + 0.68 * Math.min(1, diff * 10 + Math.max(0, 0.24 - tex) * 3)) -
      Math.min(0.045, Math.sqrt(p.variance) * 0.01)
    best = Math.min(best, Math.max(0, score))
  }
  return best
}
export function costs(
  f: Features,
  field: Int16Array,
  positive: Cluster[],
  negative: Cluster[],
  o: Options,
  sign: number,
  scale: number,
) {
  const n = field.length,
    w = f.width,
    d = new Float32Array(n).fill(1e6)
  for (let i = 0; i < n; i++) if (field[i]! * sign > 0) d[i] = 0
  for (const dir of [1, -1])
    for (let k = 0; k < n; k++) {
      const i = dir === 1 ? k : n - 1 - k
      const side = dir === 1 ? i % w > 0 : i % w < w - 1
      d[i] = Math.min(
        d[i]!,
        1 + (d[i - dir * w] ?? 1e6),
        1 + (side ? d[i - dir]! : 1e6),
        Math.SQRT2 + (side ? (d[i - dir * w - dir] ?? 1e6) : 1e6),
        Math.SQRT2 +
          ((dir === 1 ? i % w < w - 1 : i % w > 0) ? (d[i - dir * w + dir] ?? 1e6) : 1e6),
      )
    }
  const c = f.colors
  for (let i = 0; i < n; i++) {
    const j = i * 4,
      l = c[j]!,
      a = c[j + 1]!,
      b = c[j + 2]!,
      alpha = c[j + 3]!,
      y = f.light[i]!,
      tex = f.tex[i]!
    const v = field[i]! * sign
    if (v >= 192) {
      d[i] = 0
      continue
    }
    if (v <= -192 || d[i]! * scale > o.range) {
      d[i] = 2
      continue
    }
    const p = distance(positive, l, a, b, alpha, y, tex, o)
    const q = distance(negative, l, a, b, alpha, y, tex, o)
    const background = Math.max(0, Math.min(1, (p - q) * 4))
    const barrier = f.ridge[i]! > 0 ? ((f.edge[i]! * o.edge) / 100) * Math.min(1, p * 3) : 0
    const position = (o.spatial / 100) * Math.min(1, (d[i]! * scale) / o.range)
    const local = Math.max(0, f.tex[i]! - o.variation / 100) * 0.2
    const cost = p + local + barrier + (background * o.reject) / 100 + position - v / 1024
    d[i] = Math.max(0, Math.min(1, cost))
  }
  return d
}
