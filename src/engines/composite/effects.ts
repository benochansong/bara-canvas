import type { Image } from '../channels/png'
import { clamp, rgb } from '../luma/math'
import { blur, frame, sampleBlur } from '../filters/blur'
import { parameters, type Params } from '../filters/model'
import { at, type Mask } from '../selection/mask'
import { decode, byte } from './pyramid'
import type { Options } from './model'
import { check } from '../file/project/limits'
export const over = (dest: Uint8Array, src: ArrayLike<number>, i: number, t = 1) => {
  const a = (src[i + 3]! / 255) * t,
    b = (dest[i + 3]! / 255) * (1 - a)
  if (!a) return
  for (let k = i; k < i + 3; k++) dest[k] = Math.round((src[k]! * a + dest[k]! * b) / (a + b))
  dest[i + 3] = Math.round(255 * (a + b))
}
export function depthField(w: number, h: number, v: Options, mask?: Mask) {
  const t = (v.depthAngle * Math.PI) / 180,
    c = Math.cos(t),
    s = Math.sin(t)
  return Uint8Array.from({ length: w * h }, (_, i) => {
    const x = i % w,
      y = Math.floor(i / w)
    const value = mask
      ? at(mask, Math.floor((x * mask.width) / w), Math.floor((y * mask.height) / h)) / 255
      : clamp(0.5 + ((x + 0.5) / w - 0.5) * c + ((y + 0.5) / h - 0.5) * s)
    return Math.round(255 * clamp(((v.invert ? 1 - value : value) - v.near) / (v.far - v.near)))
  })
}
export function atmosphere(im: Image, z: Uint8Array, v: Options, scale = 1) {
  check(z.length === im.width * im.height, 'invalidSize')
  if (!v.depthBlur && !v.haze && !v.reduction) return im
  const tint = rgb(v.hazeColor).map((k) => decode[k]!)
  const lens = parameters.parse({
    type: 'lensBlur',
    depth: 'depthMap',
    radius: Math.round(v.depthBlur),
    focus: Math.round(v.focus * 255),
  }) as Params<'lensBlur'>
  const blurred = v.depthBlur
    ? sampleBlur(frame(new Uint8ClampedArray(im.data), im.width, scale), lens, z)
    : im.data
  const data = im.data.slice()
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue
    const d = z[i / 4]! / 255,
      t = Math.exp(-v.haze * d),
      a = d < v.focus ? v.foreground : 1
    const gray =
      0.2126 * decode[blurred[i]!]! +
      0.7152 * decode[blurred[i + 1]!]! +
      0.0722 * decode[blurred[i + 2]!]!
    for (let k = 0; k < 3; k++) {
      const linear = decode[im.data[i + k]!]! * (1 - a) + decode[blurred[i + k]!]! * a
      data[i + k] = byte(
        t * (linear * (1 - d * v.reduction) + gray * d * v.reduction) + (1 - t) * tint[k]!,
      )
    }
  }
  return { ...im, data }
}
export function floorEffects(im: Image, v: Options, scale = 1) {
  const { width: w, height: h, data: d } = im
  const shadow = new Uint8ClampedArray(d.length),
    reflection = new Uint8ClampedArray(d.length)
  let x0 = w,
    x1 = -1,
    y0 = h,
    y1 = -1
  for (let i = 0; i < w * h; i++)
    if (d[4 * i + 3]! > 5) {
      const x = i % w,
        y = Math.floor(i / w)
      x0 = Math.min(x, x0)
      y0 = Math.min(y, y0)
      x1 = Math.max(x, x1)
      y1 = Math.max(y, y1)
    }
  if (x1 < x0) return { shadow, reflection }
  const t = (v.castAngle * Math.PI) / 180,
    c = Math.sin(t),
    s = Math.cos(t),
    distance = v.distance * scale
  const center = (x0 + x1) / 2,
    height = y1 - y0 + 1,
    foot = y0 + v.foot * height,
    rx = ((x1 - x0 + 1) * v.spread) / 2,
    ry = height * v.height
  const color = rgb(v.shadowColor)
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4) {
      const dz = y + 0.5 - foot,
        dx = x - center
      const touch = v.contact * Math.exp(-1.8 * ((dx / rx) ** 2 + (dz / ry) ** 2))
      const u = (dz - s * distance) / (Math.abs(s) < 0.02 ? 0.02 : s),
        z = u / Math.max(v.length, 0.0001)
      const sx = Math.round(x - c * (distance + u) - z * v.skew),
        sy = Math.floor(foot - z)
      const cast =
        sx >= 0 && sx < w && sy >= 0 && sy < h && z >= 0 && z <= height
          ? (d[(sx + sy * w) * 4 + 3]! / 255) * v.cast * Math.exp((-v.falloff * z) / height)
          : 0
      shadow.set(color, i)
      shadow[i + 3] = 255 * (1 - (1 - cast) * (1 - touch))
      const f = dz / (height * v.reach)
      if (f < 0 || f > 1 || !v.reflect) continue
      const a = Math.round(x - v.skew * dz),
        b = Math.floor(foot - f * height)
      if (a < 0 || a >= w || b < 0 || b >= h) continue
      const j = (b * w + a) * 4
      reflection.set(d.subarray(j, j + 4), i)
      reflection[i + 3]! *= v.reflect * (1 - f) ** v.fade
    }
  return {
    shadow: v.blur ? blur(frame(shadow, w), v.blur * scale, true) : shadow,
    reflection: v.rough ? blur(frame(reflection, w), v.rough * scale, true) : reflection,
  }
}
export function place(base: Image, im: Image, v: Options, scale = 1) {
  const data = base.data.slice(),
    d = im.data
  if (v.cast || v.contact || v.reflect) {
    const { shadow, reflection } = floorEffects(im, v, scale)
    for (let i = 0; i < data.length; i += 4) {
      over(data, reflection, i)
      if (data[i + 3]) for (let k = i; k < i + 3; k++) shadow[k] = (shadow[k]! * data[k]!) / 255
      over(data, shadow, i)
    }
  }
  for (let i = 0; i < d.length; i += 4) over(data, d, i)
  return { ...base, data }
}
// Screened Poisson equation, fixed target boundary, successive over-relaxation.
export function clone(base: Image, im: Image, v: Options) {
  const { width: w, height: h, data: a } = base,
    b = im.data,
    data = a.slice()
  if (v.clone === 'alpha') {
    for (let j = 0; j < data.length; j += 4) over(data, b, j, v.strength)
    return { image: { ...im, data }, residual: 0, iterations: 0 }
  }
  check(w * h <= 16777216, 'tooLarge')
  const inside = (p: number) => b[p + 3]! >= 8 && a[p + 3]! > 0
  const offsets = [4, -4, 4 * w, -4 * w],
    list = new Int32Array(w * h)
  let count = 0
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = (x + y * w) * 4
      if (inside(i) && offsets.every((d) => inside(i + d))) list[count++] = i
    }
  check(count, 'chMissing')
  const u = new Float32Array(w * h),
    rhs = new Float32Array(count),
    k = v.colorKeep
  let residual = 0,
    iterations = 0
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < u.length; i++) u[i] = a[4 * i + c]!
    for (let j = 0; j < count; j++) {
      const p = list[j]! + c
      let div = 0
      for (const d of offsets) {
        const src = b[p]! - b[p + d]!,
          target = a[p]! - a[p + d]!
        div +=
          v.clone === 'mixed' && Math.abs(target) > Math.abs(src)
            ? target
            : v.clone === 'transfer'
              ? 0.5 * (src + target)
              : src
      }
      rhs[j] = div + k * b[p]!
    }
    let delta = Infinity
    for (let n = 0; n < v.iterations && delta > 0.04; n++) {
      delta = 0
      for (let j = 0; j < count; j++) {
        const i = list[j]! / 4
        const diff = (rhs[j]! + u[i + 1]! + u[i - 1]! + u[i + w]! + u[i - w]!) / (4 + k) - u[i]!
        u[i]! += 1.72 * diff
        delta = Math.max(delta, Math.abs(diff))
      }
      iterations = Math.max(iterations, n + 1)
    }
    residual = Math.max(residual, delta)
    for (let j = 0; j < count; j++) {
      const i = list[j]!,
        p = i + c
      data[p] = Math.round(
        255 * clamp((a[p]! + ((u[i / 4]! - a[p]!) * v.strength * b[i + 3]!) / 255) / 255),
      )
    }
  }
  return { image: { ...im, data }, iterations, residual }
}
