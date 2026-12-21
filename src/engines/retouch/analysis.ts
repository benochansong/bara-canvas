import { histogram } from '../range/analysis'
import { relative } from '../color/polar'
import { encode } from '../healing/model'
import type { Pixels } from '../magnetic/edges'

export type Warnings = {
  high: boolean
  low: boolean
  rgb: boolean
  newOnly: boolean
  threshold: number
}
// Keep high and low flags separate for each channel so a pre-existing
// clipped channel does not suppress a different, newly clipped one.
export function clipping(r: number, g: number, b: number, n = 0) {
  const h = 255 - n
  return (
    (r >= h ? 1 : 0) |
    (g >= h ? 2 : 0) |
    (b >= h ? 4 : 0) |
    (r <= n ? 8 : 0) |
    (g <= n ? 16 : 0) |
    (b <= n ? 32 : 0)
  )
}
export function warning(s: Warnings, c: number, previous: number) {
  const old = s.newOnly ? previous : 0
  if (s.high && (c & 7) === 7 && (old & 7) !== 7) return '#ff4040'
  if (s.low && (c & 56) === 56 && (old & 56) !== 56) return '#4080ff'
  if (s.rgb && c & ~old) return c & ~old & 7 ? '#ff4040' : '#4080ff'
}
export function statistics(p: Pixels, threshold = 0, weight?: (x: number, y: number) => number) {
  const bins = histogram()
  let n = 0,
    sum = 0,
    square = 0,
    min = 255,
    max = 0,
    high = 0,
    low = 0
  for (let i = 0; i < p.data.length; i += 4) {
    if (!p.data[i + 3]) continue
    const j = i >>> 2,
      w = weight ? weight(j % p.width, Math.floor(j / p.width)) : 255
    if (!w) continue
    const r = p.data[i]!,
      g = p.data[i + 1]!,
      b = p.data[i + 2]!
    const y = Math.round(encode(relative(r, g, b)))
    bins.crRed[r]! += w
    bins.crGreenChannel[g]! += w
    bins.crBlueChannel[b]! += w
    bins.crLum[y]! += w
    bins.crRGB[Math.round((r + g + b) / 3)]! += w
    min = Math.min(min, y)
    max = Math.max(max, y)
    n += w
    sum += w * y
    square += w * y * y
    if (Math.min(r, g, b) >= 255 - threshold) high += w
    if (Math.max(r, g, b) <= threshold) low += w
  }
  const mean = n ? sum / n : 0
  return {
    bins,
    min: n ? min : 0,
    max,
    mean,
    sd: n ? Math.sqrt(Math.max(0, square / n - mean ** 2)) : 0,
    high: n ? (high * 100) / n : 0,
    low: n ? (low * 100) / n : 0,
    count: n / 255,
  }
}
