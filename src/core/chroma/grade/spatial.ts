import { blur } from '../../../engines/styles/masks'
import { type V, clamp, decode, encode } from '../math'
import { luma } from '../transfer'
import { smooth, remap } from './curves'
import { type Correction, type Grade, type Film } from './model'
import { settings } from './primary'
export type Plane = {
  width: number
  height: number
  docWidth: number
  docHeight: number
  a: number
  b: number
  c: number
  d: number
  e: number
  f: number
}
export const frame = (width: number, height: number): Plane => ({
  width,
  height,
  docWidth: width,
  docHeight: height,
  a: 1,
  b: 0,
  c: 0,
  d: 1,
  e: 0,
  f: 0,
})
export const scale = (p: Plane) => 1 / Math.max(0.001, Math.hypot(p.a, p.b))
export const pos = (i: number, p: Plane) => {
  const u = (i % p.width) + 0.5,
    v = Math.floor(i / p.width) + 0.5
  return [u * p.a + v * p.c + p.e, u * p.b + v * p.d + p.f] as const
}
const hash = (x: number, y: number, seed: number) => {
  let h = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801) ^ seed
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296 - 0.5
}
function grain(x: number, y: number, seed: number, f: Film) {
  x /= f.grainSize
  y /= f.grainSize
  const i = Math.floor(x),
    j = Math.floor(y),
    u = smooth(x - i),
    v = smooth(y - j),
    n = hash(i, j, seed)
  const soft =
    (n * (1 - u) + hash(i + 1, j, seed) * u) * (1 - v) +
    (hash(i, j + 1, seed) * (1 - u) + hash(i + 1, j + 1, seed) * u) * v
  return (
    (n + (soft - n) * f.softness) * (1 - f.roughness * 0.5) +
    hash(Math.floor(2 * x), Math.floor(2 * y), seed + 19) * 0.5 * f.roughness
  )
}
export function lens(f: Film, v: V, x: number, y: number, w: number, h: number) {
  const a = f.amount,
    l = clamp(luma(...v))
  if (a[10] || a[14]) {
    const u = x / w - 0.5,
      r = (f.rotation * Math.PI) / 180,
      dx = (x / w - f.x) * 2,
      dy = (y / h - f.y) * 2
    const k = dx * Math.cos(r) + dy * Math.sin(r),
      m = dy * Math.cos(r) - dx * Math.sin(r)
    const d =
      Math.hypot(k, m) * f.roundness + Math.max(Math.abs(k), Math.abs(m)) * (1 - f.roundness)
    const fade =
      1 - a[10]! * smooth((d - f.midpoint) / Math.max(0.0001, f.feather)) * (1 - f.protect * l)
    v = remap(v, (n, i) => n * fade + a[14]! * Math.exp(-((u + 0.48) ** 2) * 24) * (1 - i * 0.46))
  }
  if (a[7]) {
    const amount =
      a[7]! *
      0.35 *
      (f.response[0] * (1 - l) ** 2 + 2 * f.response[1] * l * (1 - l) + f.response[2] * l * l)
    const shared = grain(x, y, f.seed, f)
    v = remap(
      v,
      (n, i) =>
        n +
        amount *
          (shared * (1 - f.color) + (f.color ? grain(x, y, f.seed + i + 1, f) * f.color : 0)),
    )
  }
  return v
}
export const get = (a: Float32Array, i: number): V => [a[i * 4]!, a[i * 4 + 1]!, a[i * 4 + 2]!]
export function set(a: Float32Array, i: number, v: V) {
  a[4 * i] = clamp(v[0], 32, -32)
  a[4 * i + 1] = clamp(v[1], 32, -32)
  a[4 * i + 2] = clamp(v[2], 32, -32)
}
export function halo(g: Grade, k: number) {
  let n = 0
  for (const s of g.stack) {
    if (!s.enabled || !s.opacity) continue
    const a = s.film.amount,
      p = settings(s)
    const margin = Math.max(
      p[13] ? 10 : 0,
      p[14] ? 2 : 0,
      a[8] ? s.film.halation.radius : 0,
      a[9] ? s.film.bloom.radius : 0,
      a[11] || a[12] || a[13] || a[15] || a[16] ? 10 : 0,
    )
    if (margin) n += Math.ceil(margin * k) + 4
    for (const sec of s.secondary)
      if (sec.enabled) {
        const q = sec.q,
          d = q.denoise + q.blur + q.feather + Math.abs(q.expand)
        if (d) n += Math.ceil(d * k) + 6
      }
  }
  return Math.min(192, n)
}
// Neighborhood filters use linear-light luminance and alpha-normalized support.
export function spatial(a: Float32Array, p: Plane, s: Correction) {
  const f = s.film,
    v = f.amount,
    pr = settings(s),
    w = p.width,
    k = scale(p),
    count = a.length / 4
  if (!pr[13] && !pr[14] && !v[8] && !v[9] && !v.slice(11, 14).some(Boolean) && !v[15] && !v[16])
    return
  const y = new Float32Array(count),
    alpha = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    alpha[i] = a[i * 4 + 3]!
    y[i] = luma(decode(a[i * 4]!), decode(a[i * 4 + 1]!), decode(a[i * 4 + 2]!))
  }
  const average = (src: Float32Array, r: number) => {
    const den = blur(alpha, w, r * k),
      sum = blur(
        src.map((n, i) => n * alpha[i]!),
        w,
        r * k,
      )
    return sum.map((n, i) => n / Math.max(1e-6, den[i]!))
  }
  const soft = pr[13] || v[12] || v[13] || v[15] || v[16] ? average(y, 9) : y
  const fine = pr[14] ? average(y, 2) : y
  const lights = [f.halation, f.bloom].map((o, j) =>
    v[8 + j]
      ? average(
          y.map((n) => n * smooth((n - o.threshold + o.knee * 0.5) / Math.max(0.001, o.knee))),
          o.radius,
        )
      : undefined,
  )
  const original = v[11] ? a.slice() : a
  for (let i = 0; i < count; i++) {
    if (!alpha[i]) continue
    const [x, z] = pos(i, p),
      dx = x / p.docWidth - 0.5,
      d = Math.min(1, Math.hypot(dx, z / p.docHeight - 0.5) * 2)
    const u = y[i]!,
      b = soft[i]!,
      local =
        (u - b) * pr[13]! +
        (u - fine[i]!) * pr[14]! +
        (b - u) * clamp(v[12]! + v[13]! * d * d) +
        v[15]! * b * 0.28 +
        v[16]! * (0.13 + b * 0.2)
    for (let j = 0; j < 3; j++) {
      const col = i % w,
        off = Math.round((1 - j) * v[11]! * dx * 12 * k),
        idx = i + clamp(off, w - col - 1, -col)
      let n = decode(original[4 * (alpha[idx] ? idx : i) + j]!) + local
      for (let t = 0; t < 2; t++)
        if (lights[t]) {
          const o = t ? f.bloom : f.halation
          const glow =
            lights[t]![i]! *
            v[8 + t]! *
            (o.tint[j]! + (t ? 0 : j === 0 ? o.red : j === 1 ? o.orange : 0))
          n += glow * (o.screen ? 1 - clamp(n) : 1)
        }
      a[i * 4 + j] = encode(n)
    }
  }
}
