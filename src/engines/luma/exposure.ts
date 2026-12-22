import { z } from 'zod'
import { linear } from '../color/space'
import type { Image } from '../channels/png'
import { size } from '../channels/png'
import { mask, resized, fit } from '../channels/pixels'
import { at, build, tile, type Mask } from '../selection/mask'
import { feather } from '../selection/filters'
import { check } from '../file/project/limits'
import { transfer, clamp, luminance } from './math'
import { valid } from './engine'
const move = z.strictObject({
  x: z.number().min(-8192).max(8192),
  y: z.number().min(-8192).max(8192),
  angle: z.number().min(-180).max(180),
  scale: z.number().min(0.1).max(10),
})
const strength = z.number().min(0).max(4),
  level = z.number().min(0.1).max(8)
export const exposure = z.strictObject({
  version: z.literal(1),
  reference: z.int().min(0).max(2),
  moves: z.tuple([move, move, move]),
  dark: strength,
  normal: strength,
  bright: strength,
  high: level,
  low: level,
  smooth: level,
  feather: z.number().min(0).max(100),
  balance: z.number().min(-1).max(1),
  deghost: z.number().min(0).max(1),
})
export const stack = z.strictObject({ version: z.literal(1), value: exposure })
export type Stack = z.infer<typeof stack>
export type Exposure = z.infer<typeof exposure>
export type Move = z.infer<typeof move>
export const identity = (): Move => ({ x: 0, y: 0, angle: 0, scale: 1 })
export const baseline = (): Exposure => ({
  version: 1,
  reference: 1,
  moves: [identity(), identity(), identity()],
  dark: 1,
  normal: 1,
  bright: 1,
  high: 2,
  low: 2,
  smooth: 1,
  feather: 0,
  balance: 0,
  deghost: 1,
})
export function warp(src: Image, m: Move) {
  valid(src)
  move.parse(m)
  if (!m.x && !m.y && !m.angle && m.scale === 1) return src
  const { width: w, height: h, data: d } = src,
    out = new Uint8Array(d.length)
  const t = (m.angle * Math.PI) / 180,
    c = Math.cos(t) / m.scale,
    s = Math.sin(t) / m.scale
  const cx = (w - 1) / 2,
    cy = (h - 1) / 2
  for (let y = 0, p = 0; y < h; y++)
    for (let x = 0; x < w; x++, p += 4) {
      const u = x - cx - m.x,
        v = y - cy - m.y,
        fx = c * u + s * v + cx,
        fy = -s * u + c * v + cy
      const i = Math.floor(fx),
        j = Math.floor(fy),
        tx = fx - i,
        ty = fy - j
      let a = 0,
        r = 0,
        g = 0,
        b = 0
      for (let k = 0; k < 4; k++) {
        const xx = i + (k & 1),
          yy = j + (k >> 1)
        if (xx < 0 || xx >= w || yy < 0 || yy >= h) continue
        const q = (yy * w + xx) * 4,
          alpha = d[q + 3]! * (k & 1 ? tx : 1 - tx) * (k & 2 ? ty : 1 - ty)
        a += alpha
        r += d[q]! * alpha
        g += d[q + 1]! * alpha
        b += d[q + 2]! * alpha
      }
      if (a) {
        out[p] = Math.round(r / a)
        out[p + 1] = Math.round(g / a)
        out[p + 2] = Math.round(b / a)
        out[p + 3] = Math.round(a)
      }
    }
  return { width: w, height: h, data: out }
}
function compatible(a: Image, b: Image) {
  valid(a)
  valid(b)
  check(a.width === b.width && a.height === b.height, 'invalidSize')
}
// Search coarse to fine using zero-mean normalized cross-correlation; ignore transparent pixels.
export function align(ref: Image, src: Image) {
  compatible(ref, src)
  const { width: w, height: h } = src
  const limit = Math.max(1, Math.min(512, Math.floor(Math.min(w, h) / 3)))
  let x = 0,
    y = 0,
    confidence = -1,
    second = -1
  const start = 2 ** Math.max(0, Math.floor(Math.log2(limit / 12)))
  for (let step = start; step >= 1; step /= 2) {
    const span = step === start ? Math.floor(limit / step) : 3
    const stride = Math.max(1, Math.floor(Math.max(w, h) / 100))
    let best = -2,
      bx = x,
      by = y
    for (let j = -span; j <= span; j++)
      for (let i = -span; i <= span; i++) {
        const dx = x + i * step,
          dy = y + j * step
        if (Math.abs(dx) > limit || Math.abs(dy) > limit) continue
        let a = 0,
          b = 0,
          ab = 0,
          aa = 0,
          bb = 0,
          n = 0
        for (let v = Math.max(0, dy); v < Math.min(h, h + dy); v += stride)
          for (let u = Math.max(0, dx); u < Math.min(w, w + dx); u += stride) {
            const p = 4 * (v * w + u),
              q = p - 4 * (dy * w + dx),
              d = ref.data,
              e = src.data
            if (d[p + 3]! < 32 || e[q + 3]! < 32) continue
            const r = (d[p]! + 2 * d[p + 1]! + d[p + 2]!) / 4,
              s = (e[q]! + 2 * e[q + 1]! + e[q + 2]!) / 4
            n++
            a += r
            b += s
            ab += r * s
            aa += r * r
            bb += s * s
          }
        const variance = (n * aa - a * a) * (n * bb - b * b)
        if (n < 9 || variance <= 1e-6) continue
        const score = (n * ab - a * b) / Math.sqrt(variance)
        if (
          score > best + 1e-9 ||
          (Math.abs(score - best) < 1e-9 &&
            Math.abs(dx) + Math.abs(dy) < Math.abs(bx) + Math.abs(by))
        ) {
          if (step === start) second = Math.max(second, best)
          best = score
          bx = dx
          by = dy
        } else if (step === start) second = Math.max(second, score)
      }
    x = bx
    y = by
    confidence = best
  }
  const reliable = confidence > 0.65 && confidence - second > 0.0001
  return { x, y, confidence: clamp(confidence), reliable }
}
export function weights(x: number, v: Exposure) {
  return [
    v.dark * x ** (v.high * v.smooth),
    v.normal * (4 * x * (1 - x)) ** v.smooth,
    v.bright * (1 - x) ** (v.low * v.smooth),
  ]
}
const decode = Float64Array.from({ length: 256 }, (_, i) => linear(i))
export function blend(
  images: Image[],
  v: Exposure,
  protect?: Mask,
  max = Infinity,
  view:
    | 'composite'
    | 'difference'
    | 'original'
    | 'weights'
    | 'dark'
    | 'normal'
    | 'bright' = 'composite',
) {
  exposure.parse(v)
  check(images.length === 3, 'chMissing')
  const ref = images[v.reference]!
  images.forEach((im) => compatible(ref, im))
  if (protect) check(protect.width === ref.width && protect.height === ref.height, 'invalidSize')
  const s = fit(ref, max),
    scale = s.width / ref.width
  check(size(s) * 25 <= 1536 * 1024 ** 2, 'tooLarge')
  const inputs = images.map((im, i) => {
    const m = v.moves[i]!
    return warp(scale === 1 ? im : resized(im, s, 'bilinear'), {
      ...m,
      x: m.x * scale,
      y: (m.y * s.height) / ref.height,
    })
  })
  const manual = protect && scale !== 1 ? mask(resized(protect, s)) : protect
  const { width: w, height: h } = s,
    base = inputs[v.reference]!,
    data = new Uint8Array(w * h * 4)
  if (view === 'original') return base
  const solo = ['dark', 'normal', 'bright'].indexOf(view)
  if (solo >= 0) return inputs[solo]!
  const read = (i: number) => {
    const d = (
      base.data[i + 3]
        ? base
        : inputs[1]!.data[i + 3]
          ? inputs[1]!
          : inputs[0]!.data[i + 3]
            ? inputs[0]!
            : inputs[2]!
    ).data
    return luminance(d[i]!, d[i + 1]!, d[i + 2]!)
  }
  const smooth = v.feather
    ? feather(
        build(s, 0, (_, x, y, a, b) =>
          tile(x, y, a, b, (u, r) => Math.round(255 * read((r * w + u) * 4))),
        ),
        v.feather * scale,
      )
    : undefined
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4) {
      const l = smooth ? at(smooth, x, y) / 255 : read(i),
        f = weights(l, v)
      let sum = 0,
        maximum = 0,
        diff = 0
      for (let j = 0; j < 3; j++) {
        const d = inputs[j]!.data,
          alpha = d[i + 3]! / 255
        f[j] = f[j]! * alpha
        sum += f[j]!
        maximum = Math.max(maximum, alpha)
        if (view === 'difference' && alpha && base.data[i + 3])
          diff = Math.max(diff, Math.abs(read(i) - luminance(d[i]!, d[i + 1]!, d[i + 2]!)))
      }
      if (view === 'difference') {
        data[i] = data[i + 1] = data[i + 2] = Math.round(diff * 255)
        data[i + 3] = 255
        continue
      }
      if (!maximum) continue
      if (!sum) {
        const k = inputs[1]!.data[i + 3]
          ? 1
          : base.data[i + 3]
            ? v.reference
            : inputs[0]!.data[i + 3]
              ? 0
              : 2
        f[k] = 1
        sum = 1
      }
      const force = base.data[i + 3] && manual ? (at(manual, x, y) * v.deghost) / 255 : 0
      for (let j = 0; j < 3; j++)
        f[j] = (f[j]! / sum) * (1 - force) + (j === v.reference ? force : 0)
      for (let c = 0; c < 3; c++) {
        let n = 0
        for (let j = 0; j < 3; j++) n += f[j]! * decode[inputs[j]!.data[i + c]!]!
        data[i + c] = Math.round(
          255 * (view === 'weights' ? f[c]! : clamp(transfer(n * (1 + (1 - c) * v.balance * 0.4)))),
        )
      }
      data[i + 3] = Math.round(maximum * 255)
    }
  return { ...s, data }
}
