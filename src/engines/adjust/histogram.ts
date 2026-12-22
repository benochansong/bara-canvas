import { linear } from '../color/space'
import { polar } from '../color/polar'
import { defaults, type Adjustment } from './model'
import { luma } from './color'
import { clamp } from './curves'

export const histogram = () => ({
  bins: Array.from({ length: 5 }, () => new Float64Array(256)),
  count: 0,
  weight: 0,
  neutral: [0, 0, 0, 0],
  tones: new Float64Array(6),
  families: new Float64Array(6),
})
export type Histogram = ReturnType<typeof histogram>
export function collect(h: Histogram, rgba: Uint8ClampedArray) {
  const [r, g, b, y, all] = h.bins
  for (let i = 0; i < rgba.length; i += 4) {
    const w = rgba[i + 3]! / 255
    if (!w) continue
    const a = rgba[i]!,
      c = rgba[i + 1]!,
      d = rgba[i + 2]!,
      v = Math.round(luma(a, c, d))
    h.count++
    h.weight += w
    r![a]! += w
    g![c]! += w
    b![d]! += w
    y![v]! += w
    all![a]! += w / 3
    all![c]! += w / 3
    all![d]! += w / 3
    if (v >= 32 && v <= 225 && Math.max(a, c, d) - Math.min(a, c, d) < 32) {
      h.neutral[0]! += a * w
      h.neutral[1]! += c * w
      h.neutral[2]! += d * w
      h.neutral[3]! += w
    }
    const hue = polar(a, c, d).h
    if (hue !== null) {
      const k = Math.round(hue / 60) % 6
      h.families[k]! += w
      h.tones[k]! += v * w
    }
  }
  return h
}
export function percentile(bins: Float64Array, p: number) {
  const total = bins.reduce((a, b) => a + b, 0)
  if (!total) return 0
  let sum = 0
  for (const [i, n] of bins.entries()) {
    sum += n
    if (n && sum >= total * p - 1e-8) return i
  }
  return 255
}
export function summary(bins: Float64Array) {
  const count = bins.reduce((a, b) => a + b, 0) || 1
  const mean = bins.reduce((s, v, i) => s + i * v, 0) / count
  const sd = Math.sqrt(bins.reduce((s, v, i) => s + v * (i - mean) ** 2, 0) / count)
  return {
    ajMin: percentile(bins, 0),
    ajMax: percentile(bins, 1),
    ajMean: +mean.toFixed(2),
    ajMedian: percentile(bins, 0.5),
    ajStd: +sd.toFixed(2),
    P05: percentile(bins, 0.05),
    P95: percentile(bins, 0.95),
    ajLowClip: +((100 * bins[0]!) / count).toFixed(2),
    ajHighClip: +((100 * bins[255]!) / count).toFixed(2),
  }
}
export function otsu(bins: Float64Array) {
  const total = bins.reduce((s, x) => s + x, 0),
    sum = bins.reduce((s, x, i) => s + x * i, 0)
  let w = 0,
    v = 0,
    best = 0,
    first = 0,
    last = 0
  for (let i = 0; i < 255; i++) {
    w += bins[i]!
    v += bins[i]! * i
    if (w <= 0 || total - w < 1e-8) continue
    const score = (sum * w - total * v) ** 2 / (w * (total - w))
    if (score > best) {
      best = score
      first = last = i
    } else if (score === best) last = i
  }
  return best ? Math.round((first + last) / 2) + 1 : 128
}
export const automatics = [
  'ajAutoLevels',
  'ajAutoContrast',
  'ajAutoColor',
  'ajAutoExposure',
  'ajAutoBW',
  'ajAutoCut',
] as const
export type Auto = (typeof automatics)[number]
export function auto(h: Histogram, op: Auto, lo = 0.5, hi = 0.5): Adjustment | undefined {
  const range = (c: number) =>
    [percentile(h.bins[c]!, lo / 100), percentile(h.bins[c]!, 1 - hi / 100)] as const
  const [black, white] = range(3)
  if (!h.weight || white - black < 2) return
  switch (op) {
    case 'ajAutoCut':
      return { kind: 'threshold', cut: otsu(h.bins[3]!) }
    case 'ajAutoExposure': {
      const mid = percentile(h.bins[3]!, 0.5)
      return {
        ...defaults('exposure'),
        ev: +clamp(Math.log2(0.18 / linear(Math.max(1, mid))), -3, 3).toFixed(2),
      }
    }
    case 'ajAutoContrast':
      return {
        kind: 'brightnessContrast',
        brightness: clamp(Math.round((255 - black - white) / 2), -80, 80),
        contrast: clamp(Math.round((1 - (white - black) / 255) / 0.009), 0, 85),
      }
    case 'ajAutoBW':
      return {
        ...defaults('blackWhite'),
        weights: Array.from(h.tones, (v, i) =>
          h.families[i] ? clamp(Math.round((128 - v / h.families[i]!) * 0.22), -30, 30) : 0,
        ),
      }
    default: {
      const a = defaults('levels')
      const count = h.neutral[3]!,
        goal = (h.neutral[0]! + h.neutral[1]! + h.neutral[2]!) / (3 * count || 1)
      for (let i = 0; i < 3; i++) {
        const [min, max] = range(i),
          p = a.channels[i + 1]!
        if (max - min >= 10) {
          p.black = Math.min(min, 75)
          p.white = Math.max(max, 180)
        }
        if (op === 'ajAutoColor' && count > h.weight * 0.005) {
          const value = (h.neutral[i]! / count - p.black) / (p.white - p.black)
          if (value > 0.02 && value < 0.98)
            p.gamma = +clamp(Math.log(value) / Math.log(goal / 255), 0.72, 1.38).toFixed(3)
        }
      }
      return a
    }
  }
}
