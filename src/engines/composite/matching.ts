import type { Image } from '../channels/png'
import type { Surface } from './geometry'
import { clamp } from '../luma/math'
import { blur, frame } from '../filters/blur'
import { detail } from '../filters/detail'
import { grain } from '../filters/art'
import { parameters, type Params } from '../filters/model'
import { decontaminate, maps } from '../refine/analysis'
import { defaults as refinement } from '../refine/model'
import { contrast, light } from './weights'
import type { Options } from './model'
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b
export function statistics(im: Image, manual?: Uint8Array, other?: Image) {
  const mean = [0, 0, 0, 0],
    sum = [0, 0, 0, 0],
    hist = mean.map(() => new Float64Array(256))
  const d = im.data
  let count = 0
  for (let i = 0; i < d.length; i += 4) {
    const w =
      (d[i + 3]! / 255) *
      Math.min(1, (manual?.[i / 4] ?? 128) / 128) *
      (other ? other.data[i + 3]! / 255 : 1)
    if (!w) continue
    for (let k = 0; k < 4; k++) {
      const x = k === 3 ? Math.round(luma(d[i]!, d[i + 1]!, d[i + 2]!)) : d[i + k]!
      mean[k]! += x * w
      sum[k]! += x * x * w
      hist[k]![x]! += w
    }
    count += w
  }
  for (let k = 0; k < 4; k++) mean[k]! /= count || 1
  const std = sum.map((v, k) => Math.sqrt(Math.max(0, v / (count || 1) - mean[k]! ** 2)))
  return { mean, std, hist, count }
}
export function cdf(h: Float64Array) {
  const sum = h.reduce((x, y) => x + y, 0)
  let n = 0
  return Float64Array.from(h, (x) => (n += x) / (sum || 1))
}
export function histogram(a: Float64Array, b: Float64Array) {
  const p = cdf(a),
    q = cdf(b)
  let k = 0
  return Float32Array.from(p, (x, i) => {
    if (!x) return i
    while (k < 255 && q[k]! < x - 1e-10) k++
    return k
  })
}
export function texture(im: Image) {
  const a = contrast(im, light(im))
  let edges = 0,
    noise = 0,
    n = 0,
    k = 0
  for (let i = 0; i < a.length; i++) {
    if (!im.data[i * 4 + 3]) continue
    const x = a[i]!
    if (x < 0.12) {
      noise += x
      n++
    } else {
      edges += x
      k++
    }
  }
  return { noise: noise / (n || 1), sharpness: edges / (k || 1), flat: n, edges: k }
}
export function match(a: Surface, base: Image, v: Options, scale = 1) {
  const im = a.image
  if (
    v.match === 'off' &&
    !v.neutral &&
    !v.tint &&
    !v.temp &&
    !v.light &&
    !v.gradient &&
    !v.rim &&
    !v.ev &&
    !v.shadow &&
    !v.highlight &&
    v.chroma === 1 &&
    !v.texture &&
    !v.sharpen &&
    !v.grain
  )
    return im
  const { width: w, height: h, data: d } = im
  let src = statistics(im, a.manual, base),
    ref = statistics(base, a.manual, im)
  if (!src.count || !ref.count) {
    src = statistics(im, a.manual)
    ref = statistics(base)
  }
  const maps = src.hist.map((hist, k) => histogram(hist, ref.hist[k]!))
  const channel = ['red', 'green', 'blue'].indexOf(v.match)
  const cast = src.mean
    .slice(0, 3)
    .map((x) => mix(1, Math.max(0.25, Math.min(4, src.mean[3]! / Math.max(1, x))), v.neutral))
  const theta = (v.direction * Math.PI) / 180
  let out = new Uint8ClampedArray(d)
  const low = v.light ? blur(frame(out, w), Math.max(1, 24 * scale)) : undefined
  const target = v.light
    ? blur(
        frame(new Uint8ClampedArray(base.data.buffer, base.data.byteOffset, base.data.length), w),
        Math.max(1, 24 * scale),
      )
    : undefined
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue
    const y = luma(d[i]!, d[i + 1]!, d[i + 2]!),
      L = y / 255
    const skin = d[i]! > d[i + 1]! && d[i + 1]! > d[i + 2]! && d[i]! - d[i + 2]! > 18
    const strength = v.amount * (1 - v.protect * Math.abs(2 * L - 1) ** 4) * (skin ? 1 - v.skin : 1)
    const u = (((i / 4) % w) + 0.5) / w - 0.5,
      t = (Math.floor(i / 4 / w) + 0.5) / h - 0.5
    const diff =
      target && low && target[i + 3]
        ? luma(target[i]!, target[i + 1]!, target[i + 2]!) - luma(low[i]!, low[i + 1]!, low[i + 2]!)
        : 0
    const light =
      diff * v.light +
      160 *
        (v.gradient * (u * Math.cos(theta) + t * Math.sin(theta)) + v.rim * (1 - d[i + 3]! / 255)) +
      85 * (v.shadow * (1 - L) ** 2 + v.highlight * L * L)
    let before = 0,
      after = 0
    for (let k = 0; k < 3; k++) {
      const x = d[i + k]!
      let m = x
      if (ref.count) {
        if (v.match === 'statistics')
          m =
            (x - src.mean[k]!) *
              (src.std[k]! > 0.001 ? Math.min(4, ref.std[k]! / src.std[k]!) : 1) +
            ref.mean[k]!
        else if (v.match === 'luminance') m = x + maps[3]![Math.round(y)]! - Math.round(y)
        else if (v.match === 'rgb' || channel === k) m = maps[k]![x]!
      }
      const z = mix(x, m, strength),
        r = z * cast[k]! * (1 + 0.4 * (k === 1 ? v.tint : (1 - k) * v.temp))
      const weight = k === 0 ? 0.2126 : k === 1 ? 0.7152 : 0.0722
      before += z * weight
      after += r * weight
      out[i + k] = r
    }
    for (let k = 0; k < 3; k++)
      out[i + k] =
        ((v.preserve ? before : after) + (out[i + k]! - after) * v.chroma) * 2 ** v.ev + light
  }
  const from = v.texture ? texture(im) : undefined,
    to = v.texture ? texture(base) : undefined
  const amount =
    v.sharpen +
    (to && from ? Math.max(-1, Math.min(1, to.sharpness - from.sharpness)) * v.texture : 0)
  const radius = Math.max(0.1, v.size * scale)
  if (amount > 0)
    out = detail(
      frame(out, w),
      parameters.parse({
        type: 'unsharpMask',
        radius: Math.max(0.1, Math.round(radius * 10) / 10),
        amount: Math.round(100 * amount),
        threshold: 2,
      }) as Params<'unsharpMask'>,
    )
  if (amount < 0) out = blur(frame(out, w), Math.min(32, -radius * amount))
  const intensity = v.grain + (to && from ? Math.max(0, to.noise - from.noise) * 55 * v.texture : 0)
  if (intensity)
    out = grain(frame(out, w), {
      type: 'addNoise',
      distribution: 'gaussian',
      seed: v.seed,
      mono: v.mono,
      amount: intensity,
    })
  return { ...im, data: new Uint8Array(out.buffer, out.byteOffset, out.length) }
}
export function edges(im: Image, v: Options, scale = 1) {
  if (!v.feather && !v.shift && v.matte === 'off' && v.edgeContrast === 1) return im
  const { width: w, height: h, data } = im,
    n = w * h,
    out = new Uint8ClampedArray(data)
  const alpha = Uint8Array.from({ length: n }, (_, i) => data[i * 4 + 3]!)
  if (v.matte === 'defringe') {
    const src = { width: w, height: h, data: new Uint8ClampedArray(data) }
    const s = { ...refinement, decontaminate: true, amount: v.clean * 100 }
    decontaminate(src, alpha, maps(src, alpha, s, new Uint8Array(n), new Uint8Array(n)), s, out)
  }
  if (v.matte === 'white' || v.matte === 'black')
    for (let i = 0; i < n; i++) {
      const a = alpha[i]! / 255
      if (a < 0.04 || a === 1) continue
      for (let c = i * 4; c < i * 4 + 3; c++) {
        const x = out[c]!,
          corrected = (x - (v.matte === 'white' ? 255 : 0) * (1 - a)) / a
        out[c] = mix(x, Math.min(255, Math.max(0, corrected)), v.clean * Math.min(1, 5 * a))
      }
    }
  const f = blur(frame(out, w), Math.max(v.feather, Math.abs(v.shift) * 2) * scale, true)
  for (let j = 3; j < f.length; j += 4) {
    const a = f[j]! / 255
    if (!a) {
      f[j] = 0
      continue
    }
    f[j] =
      255 *
      clamp(
        (a - 0.5) * v.edgeContrast +
          0.5 +
          Math.sign(v.shift) * Math.min(0.48, Math.abs(v.shift) * 0.1),
      )
    if (out[j]) for (let k = 1; k <= 3; k++) f[j - k] = out[j - k]!
  }
  return { ...im, data: new Uint8Array(f.buffer) }
}
