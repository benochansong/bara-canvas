import type { Pixels } from '../magnetic/edges'
import { gradients } from '../refine/analysis'
import { field, nearest } from '../modify/distance'
import type { Config } from './settings'
export const unit = (x: number) => Math.max(0, Math.min(1, x))
export const u8 = (v: number) => Math.round(255 * unit(v))
export type Input = {
  src: Pixels
  prior: Uint8Array
  fg: Uint8Array
  bg: Uint8Array
  unknown: Uint8Array
  protect: Uint8Array
  zone?: Uint8Array
  focus?: Uint8Array
}
const cosine = Float32Array.from({ length: 256 }, (_, i) =>
  Math.cos((i * Math.PI) / 127.5 - Math.PI),
)
const sine = Float32Array.from({ length: 256 }, (_, i) => Math.sin((i * Math.PI) / 127.5 - Math.PI))
export function reach(s: Config) {
  return s.adaptive ? s.max : s.radius
}
export function search(s: Config) {
  return Math.min(320, Math.max(s.search, 2 * reach(s) + 3))
}
export function features(p: Input, s: Config, g = gradients(p.src)) {
  const { width: w, height: h, data } = p.src,
    n = w * h,
    fine = new Uint8Array(n),
    coherence = new Uint8Array(n),
    angle = new Uint8Array(n)
  const { light, direction, magnitude, detail } = g
  // Structure tensor of local gradient vectors. Its principal eigenvector is the normal.
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = x + w * y
      if (!detail[i] && !magnitude[i] && !p.unknown[i] && p.prior[i] !== 128) continue
      let xx = 0,
        xy = 0,
        yy = 0,
        ridge = 0,
        alpha = 0,
        variation = 0
      for (let v = -1; v <= 1; v++)
        for (let u = -1; u <= 1; u++) {
          if (x + u < 0 || x + u >= w || y + v < 0 || y + v >= h) continue
          const j = i + u + w * v,
            m = magnitude[j]!,
            a = direction[j]!,
            dx = m * cosine[a]!,
            dy = m * sine[a]!
          xx += dx * dx
          xy += dx * dy
          yy += dy * dy
          alpha += Math.abs(data[j * 4 + 3]! - data[i * 4 + 3]!) / 2295
          variation += Math.abs(p.prior[j]! - p.prior[i]!) / 2295
        }
      const c = Math.sqrt((xx - yy) ** 2 + 4 * xy * xy) / (xx + yy + 0.00001)
      const normal = Math.atan2(2 * xy, xx - yy) / 2
      angle[i] = Math.round((normal / Math.PI + 1) * 127.5)
      coherence[i] = u8(c)
      for (const k of s.quality === 'mtFast'
        ? [1]
        : [1, 2, Math.min(5, 1 + Math.floor(s.length / 4))]) {
        if (x >= k && x + k < w)
          ridge = Math.max(ridge, Math.abs(2 * light[i]! - light[i - k]! - light[i + k]!))
        if (y >= k && y + k < h)
          ridge = Math.max(ridge, Math.abs(2 * light[i]! - light[i - k * w]! - light[i + k * w]!))
      }
      fine[i] = u8(
        unit(ridge / 245) * (0.34 + 0.36 * c) +
          (detail[i]! / 255) * (0.3 + s.texture / 130 + s.fur / 230) +
          alpha +
          variation * 0.34,
      )
    }
  return { fine, coherence, angle, magnitude }
}
export type Features = ReturnType<typeof features>
export function trimap(p: Input, s: Config, g: Features) {
  const {
    prior,
    src: { width: w, height: h, data },
  } = p
  const dist = field(prior, w, 'moClamp', 128),
    n = prior.length,
    labels = new Uint8Array(n),
    hair = new Uint8Array(n)
  const front = new Int32Array(n).fill(-1),
    back = new Int32Array(n).fill(-1)
  let count = 0
  for (let i = 0; i < n; i++) {
    const d = dist[i]!,
      a = prior[i]!,
      slope = g.fine[i]! / 255,
      complex = unit(slope * (0.3 + s.priority / 70) + g.magnitude[i]! / 1400)
    const r = s.adaptive
      ? Math.min(s.max, Math.max(s.min, s.radius * (0.48 + complex * (0.55 + s.edge / 42))))
      : s.radius
    const mixed = a > 0 && a < 255,
      partial = data[i * 4 + 3]! > 0 && data[i * 4 + 3]! < 255
    const lock = p.fg[i] ? 255 : p.bg[i] ? 0 : undefined
    labels[i] =
      lock ??
      (p.unknown[i] || mixed || Math.abs(d) <= r || (partial && Math.abs(d) <= reach(s)) ? 128 : a)
    if (labels[i] === 128) {
      count++
      hair[i] = u8(
        (slope * (0.65 + g.coherence[i]! / 480) + Number(mixed || partial) * 0.12) *
          unit(1.35 - Math.max(0, d) / (reach(s) + 1)),
      )
    }
  }
  if (count) {
    const max = search(s)
    for (const side of [true, false]) {
      const selected = side ? front : back
      nearest(
        w,
        h,
        (i) => labels[i] === (side ? 255 : 0) && data[i * 4 + 3]! > 0,
        (i, d, j) => {
          if (d <= max * max) selected[i] = j
        },
      )
    }
  }
  return { dist, labels, hair, front, back, count }
}
export type Trimap = ReturnType<typeof trimap>
export function normal(a: number) {
  return [cosine[a]!, sine[a]!] as const
}
