import type { Size } from '../../core/types/geometry'
import type { Image } from '../channels/png'
import { linear } from '../color/space'
import { transfer, clamp } from '../luma/math'
import { check } from '../file/project/limits'
export type Level = Size & { data: Float32Array }
export const decode = Float64Array.from({ length: 256 }, (_, i) => linear(i))
export const byte = (n: number) => Math.round(255 * clamp(transfer(n)))
const kernel = [1, 4, 6, 4, 1]
export function down(a: Level): Level {
  const { width: w, height: h, data: d } = a,
    width = Math.ceil(w / 2),
    height = Math.ceil(h / 2)
  const tmp = new Float32Array(width * h),
    data = new Float32Array(width * height)
  for (let y = 0, p = 0; y < h; y++)
    for (let x = 0; x < w; x += 2) {
      let sum = 0
      for (let k = -2; k <= 2; k++)
        sum += kernel[k + 2]! * d[y * w + Math.max(0, Math.min(w - 1, x + k))]!
      tmp[p++] = sum / 16
    }
  for (let y = 0, p = 0; y < h; y += 2)
    for (let x = 0; x < width; x++) {
      let sum = 0
      for (let k = -2; k <= 2; k++)
        sum += kernel[k + 2]! * tmp[Math.max(0, Math.min(h - 1, y + k)) * width + x]!
      data[p++] = sum / 16
    }
  return { width, height, data }
}
export function gaussian(a: Level, levels: number) {
  const list = [a]
  while (list.length <= levels && (a.width > 1 || a.height > 1)) {
    a = down(a)
    list.push(a)
  }
  return list
}
export function expand(a: Level, s: Size, coverage?: Level) {
  const { width: w, height: h, data: d } = a,
    data = new Float32Array(s.width * s.height)
  for (let y = 0, i = 0; y < s.height; y++)
    for (let x = 0; x < s.width; x++, i++) {
      const u = x >> 1,
        v = y >> 1,
        o = u + v * w
      if (!(x & 1) && !(y & 1)) {
        data[i] = d[o]!
        continue
      }
      let sum = 0,
        n = 0
      for (let dy = 0; dy <= (y & 1); dy++)
        for (let dx = 0; dx <= (x & 1); dx++) {
          const p = Math.min(v + dy, h - 1) * w + Math.min(u + dx, w - 1),
            a = coverage?.data[p] ?? 1
          sum += d[p]! * a
          n += a
        }
      if (n) data[i] = sum / n
    }
  return data
}
export function laplacian(a: Level, levels: number, coverage?: Level[]) {
  const g = gaussian({ ...a, data: a.data.slice() }, levels)
  if (coverage)
    for (const [k, u] of g.entries()) {
      const c = coverage[k]!.data
      for (let i = 0; i < c.length; i++) if (c[i]! > 1e-9) u.data[i]! /= c[i]!
    }
  for (let k = 0; k < g.length - 1; k++) {
    const u = g[k]!,
      base = expand(g[k + 1]!, u, coverage?.[k + 1])
    for (let i = 0; i < base.length; i++) u.data[i]! -= base[i]!
  }
  return g
}
export function reconstruct(levels: Level[], coverage?: Level[]) {
  let a = levels.at(-1)!
  for (let k = levels.length - 2; k >= 0; k--) {
    const current = levels[k]!,
      data = expand(a, current, coverage?.[k + 1])
    for (let i = 0; i < data.length; i++) data[i]! += current.data[i]!
    a = { ...current, data }
  }
  return a
}
export function multiband(
  images: Image[],
  weights: Float32Array[],
  levels: number,
  detail = 1,
): Image {
  const { width, height } = images[0]!,
    n = width * height,
    data = new Uint8Array(n * 4)
  check(
    images.length === weights.length &&
      weights.every((w) => w.length === n) &&
      images.every((a) => a.width === width && a.height === height),
    'invalidSize',
  )
  const total = new Float32Array(n),
    coverage = new Float32Array(n)
  for (const [k, im] of images.entries())
    for (let i = 0; i < n; i++) {
      total[i]! += weights[k]![i]!
      coverage[i] = Math.max(coverage[i]!, im.data[4 * i + 3]! / 255)
    }
  const normalized = weights.map((w) => {
    const m = new Float32Array(n)
    for (let i = 0; i < n; i++) if (total[i]) m[i] = w[i]! / total[i]!
    return m
  })
  for (let i = 0; i < n; i++) data[i * 4 + 3] = total[i] ? Math.round(coverage[i]! * 255) : 0
  if (levels === 0) {
    for (let i = 0; i < n; i++)
      for (let c = 0; c < 3; c++) {
        let sum = 0
        for (let j = 0; j < images.length; j++)
          sum += normalized[j]![i]! * decode[images[j]!.data[i * 4 + c]!]!
        data[4 * i + c] = byte(sum)
      }
    return { width, height, data }
  }
  const cov = gaussian({ width, height, data: coverage }, levels)
  const make = () => cov.map((l) => ({ ...l, data: new Float32Array(l.data.length) }))
  const sums = make(),
    result = [make(), make(), make()]
  for (const [k, im] of images.entries()) {
    const alpha = new Float32Array(n)
    for (let i = 0; i < n; i++) alpha[i] = im.data[4 * i + 3]! / 255
    const mask = gaussian({ width, height, data: normalized[k]! }, levels)
    const valid = gaussian({ width, height, data: alpha }, levels)
    for (const [j, l] of mask.entries()) {
      const smooth = j === 0 && levels && mask[1] && detail < 1 ? expand(mask[1], l) : undefined
      for (let i = 0; i < l.data.length; i++) {
        if (smooth)
          l.data[i] = valid[j]!.data[i] ? l.data[i]! * detail + (1 - detail) * smooth[i]! : 0
        sums[j]!.data[i]! += l.data[i]!
      }
    }
    for (let c = 0; c < 3; c++) {
      const channel = new Float32Array(n)
      for (let i = 0; i < n; i++) channel[i] = decode[im.data[4 * i + c]!]! * alpha[i]!
      const bands = laplacian({ width, height, data: channel }, levels, valid)
      for (const [j, l] of bands.entries()) {
        const out = result[c]![j]!.data
        for (let i = 0; i < l.data.length; i++) out[i]! += l.data[i]! * mask[j]!.data[i]!
      }
    }
  }
  for (const [c, levels] of result.entries()) {
    for (const [j, l] of levels.entries()) {
      const sum = sums[j]!.data
      for (let i = 0; i < sum.length; i++) if (sum[i]) l.data[i]! /= sum[i]!
    }
    const plane = reconstruct(levels, cov).data
    for (let i = 0; i < n; i++) if (data[i * 4 + 3]) data[i * 4 + c] = byte(plane[i]!)
  }
  return { width, height, data }
}
