import type { Pixels } from '../magnetic/edges'
import { luminance, clamp } from '../magnetic/edges'
import { field, nearest } from '../modify/distance'
import { gaussian } from '../modify/feather'
import type { Settings } from './model'
const byte = (v: number) => Math.round(clamp(v, 255))
export function range(s: Settings) {
  return Math.max(s.smart ? s.max : s.radius, s.decontaminate || s.matte !== 'smOff' ? s.reach : 0)
}
// Normalized color-line projection, including alpha as a fourth signal for transparent sources.
export function projection(data: Uint8ClampedArray, i: number, f: number, b: number) {
  let dot = 0,
    norm = 0,
    e = 0
  for (let k = 0; k < 4; k++) {
    const a = data[i * 4 + k]! - data[b * 4 + k]!,
      d = data[f * 4 + k]! - data[b * 4 + k]!
    dot += a * d
    norm += d * d
    e += a * a
  }
  const t = clamp(dot / Math.max(1, norm)),
    residual = Math.sqrt(Math.max(0, e - 2 * dot * t + norm * t * t))
  return { t, confidence: clamp((Math.sqrt(norm) - 12) / 60) / (1 + (residual / 54) ** 2) }
}
export function gradients(src: Pixels) {
  const { width: w, height: h, data: p } = src,
    n = w * h
  const light = new Uint8Array(n),
    magnitude = new Uint8Array(n),
    direction = new Uint8Array(n),
    density = new Uint8Array(n)
  for (let i = 0; i < n; i++)
    light[i] = (luminance(p[4 * i]!, p[4 * i + 1]!, p[4 * i + 2]!) * p[4 * i + 3]!) / 255
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x,
        l = i - 1,
        r = i + 1,
        t = i - w,
        b = i + w
      const dx =
        (light[r - w]! +
          2 * light[r]! +
          light[r + w]! -
          light[l - w]! -
          2 * light[l]! -
          light[l + w]!) /
        4
      const dy =
        (light[b - 1]! +
          2 * light[b]! +
          light[b + 1]! -
          light[t - 1]! -
          2 * light[t]! -
          light[t + 1]!) /
        4
      let v = dx * dx + dy * dy
      for (let k = 0; k < 4; k++)
        v += ((p[4 * r + k]! - p[4 * l + k]!) ** 2 + (p[4 * b + k]! - p[4 * t + k]!) ** 2) / 4
      magnitude[i] = byte(Math.sqrt(v))
      direction[i] = byte((Math.atan2(dy, dx) / Math.PI + 1) * 127.5)
    }
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x
      let total = 0,
        sq = 0,
        edges = 0,
        turn = 0,
        peak = 0
      for (let j = -2; j <= 2; j++)
        for (let k = -2; k <= 2; k++) {
          const u = i + w * j + k,
            l = light[u]!,
            g = magnitude[u]!
          total += l
          sq += l * l
          peak = Math.max(peak, g)
          if (g > 28) {
            edges++
            const d = Math.abs(direction[u]! - direction[i]!)
            turn += Math.min(d, 255 - d) / 127.5
          }
        }
      const contrast = Math.sqrt(Math.max(0, sq / 25 - (total / 25) ** 2))
      const complex = clamp((edges - 9) / 12) * 0.5 + (turn / 25) * 0.3 + clamp(contrast / 65) * 0.2
      density[i] = byte(255 * clamp(complex + 0.16 - peak / 900))
    }
  return { light, magnitude, direction, detail: gaussian(density, w, 1, 'moClamp') }
}
export function maps(
  src: Pixels,
  a: Uint8Array,
  s: Settings,
  fg: Uint8Array,
  bg: Uint8Array,
  texture = gradients(src),
) {
  const { width: w, height: h, data } = src,
    n = a.length
  const { magnitude, direction, detail } = texture,
    radius = new Uint8Array(n),
    labels = new Uint8Array(n),
    hair = new Uint8Array(n)
  const d = field(a, w, 'moClamp', 128)
  const foreground = new Int32Array(n),
    background = new Int32Array(n),
    confidence = new Uint8Array(n),
    estimate = a.slice()
  const limit = range(s)
  for (let i = 0; i < n; i++) {
    const r = s.smart
      ? Math.max(
          s.min,
          Math.min(
            s.max,
            Math.round(s.radius * (0.5 + ((detail[i]! / 255) * 3 * s.sensitivity) / 50)),
          ),
        )
      : s.radius
    radius[i] = r
    const v = a[i]!,
      safe = Math.max(r, s.decontaminate ? s.reach : 0)
    labels[i] = fg[i]
      ? 255
      : bg[i]
        ? 0
        : v === 255 && d[i]! < -safe
          ? 255
          : !v && d[i]! > safe
            ? 0
            : 128
  }
  for (const front of [true, false])
    nearest(
      w,
      h,
      (i) => labels[i] === (front ? 255 : 0) && (!front || data[i * 4 + 3]! > 15),
      (i, cost, j) => {
        ;(front ? foreground : background)[i] = cost <= (limit * 2 + 2) ** 2 ? j : -1
      },
    )
  for (let i = 0; i < n; i++) {
    if (labels[i] !== 128) continue
    const f = foreground[i]!,
      b = background[i]!
    const partial = (a[i] !== 0 && a[i] !== 255) || (data[i * 4 + 3]! > 0 && data[i * 4 + 3]! < 255)
    hair[i] = byte((partial ? 64 : 0) + detail[i]! * 0.6 + magnitude[i]! * 0.35)
    if (f < 0 || b < 0) continue
    const v = projection(data, i, f, b)
    confidence[i] = byte(255 * v.confidence)
    if (!radius[i] || (Math.abs(d[i]!) > radius[i]! && !partial)) continue
    const weight = v.confidence * clamp(1.3 - (Math.abs(d[i]!) / Math.max(1, radius[i]!)) * 0.6)
    estimate[i] = byte(a[i]! + (255 * v.t - a[i]!) * weight)
  }
  return {
    magnitude,
    direction,
    detail,
    hair,
    foreground,
    background,
    confidence,
    radius,
    labels,
    estimate,
  }
}
export type Maps = ReturnType<typeof maps>
export function decontaminate(
  src: Pixels,
  a: Uint8Array,
  m: Maps,
  s: Settings,
  out: Uint8ClampedArray,
) {
  const p = src.data,
    w = src.width
  for (let i = 0; i < a.length; i++) {
    const f = m.foreground[i]!,
      b = m.background[i]!
    if (!a[i] || m.labels[i] !== 128 || f < 0 || b < 0 || m.confidence[i]! < 16) continue
    const j = i * 4
    if (Math.hypot((b % w) - (i % w), Math.floor(b / w) - Math.floor(i / w)) > s.reach * 2 + 2)
      continue
    const { t, confidence } = projection(p, i, f, b)
    const spill = (1 - t) * confidence
    const weight =
      (s.amount / 100) * confidence * clamp(spill * (s.safe ? 2 : 4)) * (s.safe ? clamp(t * 5) : 1)
    if (!weight) continue
    const preserve = s.luma
      ? luminance(p[j]!, p[j + 1]!, p[j + 2]!) - luminance(p[f * 4]!, p[f * 4 + 1]!, p[f * 4 + 2]!)
      : 0
    for (let c = 0; c < 3; c++)
      out[j + c] = byte(out[j + c]! + (p[f * 4 + c]! + preserve - out[j + c]!) * weight)
  }
}
