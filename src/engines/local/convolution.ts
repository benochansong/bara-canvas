import { kernel as automatic } from '../magnetic/edges'
import type { Pixels } from '../magnetic/edges'
import { linear, luminance, clamp } from '../healing/model'
import { transfer } from '../retouch/color'
import type { Settings } from './model'

const kernels = new Map<string, Float32Array>()
export function kernel(radius: number, sigma = 0) {
  if (!Number.isFinite(radius + sigma) || radius < 0 || radius > 250 || sigma < 0 || sigma > 250)
    throw Error('fbInvalid')
  const r = Math.ceil(radius)
  if (!r) return automatic(0)
  const sd = sigma || Math.max(0.2, radius / 3)
  if (Math.ceil(3 * sd) === r) return automatic(sd)
  const key = r + '/' + sd
  const cached = kernels.get(key)
  if (cached) return cached
  const k = Float32Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-0.5 * ((i - r) / sd) ** 2))
  const sum = k.reduce((a, b) => a + b, 0)
  for (let i = 0; i < k.length; i++) k[i]! /= sum
  if (kernels.size >= 32) kernels.delete(kernels.keys().next().value!)
  kernels.set(key, k)
  return k
}
export type Field = { width: number; height: number; data: Float32Array }
export function decode(p: Pixels, mask = false): Field {
  const d = new Float32Array(p.data.length)
  for (let i = 0; i < d.length; i += 4) {
    const a = p.data[i + 3]! / 255
    if (!a) continue
    d[i + 3] = a
    for (let c = 0; c < 3; c++) d[i + c] = mask ? p.data[i + c]! / 255 : linear[p.data[i + c]!]!
  }
  return { width: p.width, height: p.height, data: d }
}
export const byte = (v: number, mask: boolean) => (mask ? clamp(v) * 255 : transfer(v))
export const light = (d: Float32Array, i: number) => luminance(d[i]!, d[i + 1]!, d[i + 2]!)
const range = Float32Array.from({ length: 4097 }, (_, i) => Math.exp(-i / 256))
// Accumulate premultiplied color. Each normalized pass stores straight RGB
// plus its matching alpha so the next pass can use the same code.
function pass(p: Field, k: Float32Array, vertical: boolean, guide?: Settings) {
  const { data: d, width: w, height: h } = p
  const data = new Float32Array(d.length),
    r = k.length >> 1
  const span = vertical ? h : w,
    step = vertical ? w * 4 : 4
  const surface = guide?.blur === 'fbSurface',
    amount = (guide?.edge ?? 0) / 100
  const tc = 255 / Math.max(0.01, guide?.threshold ?? 1),
    ty = 255 / Math.max(0.01, guide?.lumaThreshold ?? 1)
  const address = Int32Array.from(
    { length: span + 2 * r },
    (_, v) => Math.max(0, Math.min(span - 1, v - r)) * step,
  )
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4) {
      const u = vertical ? y : x,
        base = i - u * step
      const R = d[i]!,
        G = d[i + 1]!,
        B = d[i + 2]!,
        alpha = d[i + 3]!
      let rr = 0,
        gg = 0,
        bb = 0,
        aa = 0,
        weight = 0
      for (let j = 0; j < k.length; j++) {
        const q = base + address[u + j]!
        let factor = k[j]!
        const a = d[q + 3]!
        if (guide && alpha && a) {
          const dr = R - d[q]!,
            dg = G - d[q + 1]!,
            db = B - d[q + 2]!
          const color = ((dr * dr + dg * dg + db * db) * tc * tc) / 3
          const v = luminance(dr, dg, db) * ty
          const dist = color + v * v
          const keep = surface
            ? Math.max(0, 1 - Math.sqrt(dist) * 0.5) ** 2
            : range[Math.min(4096, Math.round(dist * 128))]!
          factor *= 1 - amount + amount * keep
        }
        weight += factor
        const m = factor * a
        rr += d[q]! * m
        gg += d[q + 1]! * m
        bb += d[q + 2]! * m
        aa += m
      }
      if (aa > 1e-9 && weight > 0) {
        data[i] = rr / aa
        data[i + 1] = gg / aa
        data[i + 2] = bb / aa
        data[i + 3] = aa / weight
      }
    }
  return { width: w, height: h, data }
}
// For wide automatic kernels three box passes bound both work and support.
// Split the radius itself so the total dependency never exceeds the tile halo.
function wide(p: Field, r: number) {
  const { width: w, height: h } = p,
    data = p.data.slice(),
    tmp = new Float32Array(data.length)
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) data[i + c]! *= data[i + 3]!
  function box(
    input: Float32Array,
    output: Float32Array,
    n: number,
    lines: number,
    stride: number,
    step: number,
    span: number,
  ) {
    const count = 2 * span + 1
    const offset = Int32Array.from(
      { length: n + count },
      (_, j) => Math.max(0, Math.min(n - 1, j - span)) * stride,
    )
    for (let line = 0; line < lines; line++)
      for (let c = 0; c < 4; c++) {
        const base = line * step + c
        let sum = 0
        for (let j = 0; j < count; j++) sum += input[base + offset[j]!]!
        for (let x = 0; x < n; x++) {
          output[base + x * stride] = sum / count
          sum += input[base + offset[x + count]!]! - input[base + offset[x]!]!
        }
      }
  }
  for (let j = 0; j < 3; j++) {
    const span = Math.floor((r + j) / 3)
    box(data, tmp, w, h, 4, w * 4, span)
    box(tmp, data, h, w, w * 4, 4, span)
  }
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3]!
    for (let c = 0; c < 3; c++) data[i + c] = a > 1e-8 ? data[i + c]! / a : 0
  }
  return { data, width: w, height: h }
}
export function gaussian(p: Field, radius: number, sigma = 0, guide?: Settings) {
  if (!radius) return p
  const k = kernel(radius, sigma)
  if (!sigma && !guide && radius > 36) return wide(p, Math.floor(radius))
  return pass(pass(p, k, false, guide), k, true, guide)
}
export function directional(p: Field, distance: number, angle: number) {
  const { data: d, width: w, height: h } = p
  const n = Math.ceil(distance / 2),
    v = (angle * Math.PI) / 180
  const dx = (Math.cos(v) * distance) / (2 * n),
    dy = (Math.sin(v) * distance) / (2 * n)
  const data = new Float32Array(d.length)
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4) {
      let r = 0,
        g = 0,
        b = 0,
        a = 0
      for (let j = -n; j <= n; j++) {
        const px = Math.max(0, Math.min(w - 1, Math.round(x + dx * j))),
          py = Math.max(0, Math.min(h - 1, Math.round(y + dy * j)))
        const q = 4 * (py * w + px),
          alpha = d[q + 3]!
        r += alpha * d[q]!
        g += alpha * d[q + 1]!
        b += alpha * d[q + 2]!
        a += alpha
      }
      if (a > 1e-9) {
        data[i] = r / a
        data[i + 1] = g / a
        data[i + 2] = b / a
        data[i + 3] = a / (2 * n + 1)
      }
    }
  return { width: w, height: h, data }
}
