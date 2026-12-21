import { at, lum, valid, offset, luminance, type Pixels, type Region } from './model'
// Chebyshev distance to the painted area. Two raster passes keep the ring hollow at any radius.
export function ring(mask: Float32Array, w: number, depth: number) {
  const d = new Uint16Array(mask.length).fill(65535)
  for (let i = 0; i < d.length; i++) {
    if (mask[i]) {
      d[i] = 0
      continue
    }
    const x = i % w
    if (x) d[i] = Math.min(d[i]!, d[i - 1]! + 1)
    if (i >= w)
      d[i] = Math.min(
        d[i]!,
        1 + d[i - w]!,
        x ? 1 + d[i - w - 1]! : 65535,
        x < w - 1 ? 1 + d[i - w + 1]! : 65535,
      )
  }
  for (let i = d.length - 1; i >= 0; i--) {
    const x = i % w
    if (x < w - 1) d[i] = Math.min(d[i]!, 1 + d[i + 1]!)
    if (i + w < d.length)
      d[i] = Math.min(
        d[i]!,
        1 + d[i + w]!,
        x ? 1 + d[i + w - 1]! : 65535,
        x < w - 1 ? 1 + d[i + w + 1]! : 65535,
      )
  }
  const out: number[] = []
  for (let i = 0; i < d.length; i++) if (d[i] && d[i]! <= depth) out.push(i)
  return out
}
export function sample<T>(v: T[], count: number) {
  if (v.length <= count) return v
  return Array.from({ length: count }, (_, i) => v[Math.floor(((i + 0.5) * v.length) / count)]!)
}
// Sparse mip samples average four taps at a dyadic spacing. Missing or masked taps never enter statistics.
export function feature(p: Pixels, i: number, scale = 1, allowed?: (i: number) => boolean) {
  const ok = (j: number) => valid(p, j) && (!allowed || allowed(j))
  if (!ok(i)) return
  const w = p.width,
    x = i % w
  const taps =
    scale === 1
      ? [i]
      : [i, i + scale - 1, i + (scale - 1) * w, i + (scale - 1) * (w + 1)].filter(
          (j) => ok(j) && j % w >= x,
        )
  let r = 0,
    g = 0,
    b = 0
  for (const j of taps) {
    r += at(p, j, 0)
    g += at(p, j, 1)
    b += at(p, j, 2)
  }
  r /= taps.length
  g /= taps.length
  b /= taps.length
  const y = luminance(r, g, b),
    center = lum(p, i)
  const read = (j: number) => (ok(j) ? lum(p, j) : center)
  const left = x >= scale ? read(i - scale) : center,
    right = x + scale < w ? read(i + scale) : center,
    up = read(i - w * scale),
    down = read(i + w * scale)
  const gx = (right - left) / 2,
    gy = (down - up) / 2
  return {
    r,
    g,
    b,
    y,
    gx,
    gy,
    energy: Math.hypot(gx, gy),
    detail: Math.abs(center - (left + right + up + down) / 4),
  }
}
export type Feature = NonNullable<ReturnType<typeof feature>>
export function stats(f: Feature[]) {
  if (!f.length) throw Error('hlNone')
  const n = f.length
  const avg = (fn: (a: Feature) => number) => f.reduce((v, x) => v + fn(x), 0) / n
  const y = avg((a) => a.y),
    mean = [avg((a) => a.r), avg((a) => a.g), avg((a) => a.b)]
  const variance = avg((a) => (a.y - y) ** 2)
  return {
    mean,
    y,
    variance,
    sd: Math.sqrt(variance),
    colorVariance: avg(
      (a) => ((a.r - mean[0]!) ** 2 + (a.g - mean[1]!) ** 2 + (a.b - mean[2]!) ** 2) / 3,
    ),
    energy: avg((a) => a.energy),
    detail: avg((a) => a.detail),
    direction:
      0.5 *
      Math.atan2(
        2 * avg((a) => a.gx * a.gy),
        avg((a) => a.gx ** 2 - a.gy ** 2),
      ),
  }
}
export type Statistics = ReturnType<typeof stats>
export function analyze(r: Region) {
  const { box, mask, field, settings: o } = r
  const inside: number[] = []
  for (let i = 0; i < mask.length; i++) if (mask[i]) inside.push(i)
  if (!inside.length) throw Error('hlNone')
  const near = ring(mask, box.width, Math.max(2, Math.round(o.patch / 2))).filter((i) =>
    valid(field, offset(r, i, field)),
  )
  const permitted = (j: number) => {
    const x = (j % field.width) + field.x - box.x,
      y = Math.floor(j / field.width) + field.y - box.y
    return x < 0 || y < 0 || x >= box.width || y >= box.height || !mask[y * box.width + x]
  }
  const points = sample(near, o.quality === 'hlHigh' ? 1536 : o.quality === 'hlFast' ? 128 : 512)
  const ringFeatures = points.map((i) => feature(field, offset(r, i, field), 1, permitted)!)
  if (points.length < 4) throw Error('hlNone')
  return { inside, points, permitted, ringFeatures, stats: stats(ringFeatures) }
}
export type Context = ReturnType<typeof analyze>
