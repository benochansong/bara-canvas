import type { Color } from './membership'
import type { RGBA } from '../color/space'
import type { Channel } from './settings'
export function histogram() {
  const plane = () => new Uint32Array(256)
  return {
    crRGB: plane(),
    crRed: plane(),
    crGreenChannel: plane(),
    crBlueChannel: plane(),
    crLum: plane(),
    crOpacity: plane(),
    crHueBin: new Uint32Array(360),
    crSat: new Uint32Array(101),
    crLight: plane(),
  }
}
export type Histogram = ReturnType<typeof histogram>
export type Chip = { rgba: RGBA; count: number; x: number; y: number }
export type Distribution = {
  bins: Histogram
  visible: number
  sumAlpha: number
  colors: Map<number, Chip>
}
export function distribution(): Distribution {
  return { bins: histogram(), visible: 0, sumAlpha: 0, colors: new Map() }
}
export function bin(c: Color, k: Channel) {
  const [r, g, b, a] = c.rgba
  switch (k) {
    case 'crRGB':
      return Math.round((r + g + b) / 3)
    case 'crRed':
      return r
    case 'crGreenChannel':
      return g
    case 'crBlueChannel':
      return b
    case 'crOpacity':
      return a
    case 'crHueBin':
      return c.polar.h === null ? -1 : Math.floor(c.polar.h)
    case 'crSat':
      return Math.round(c.polar.s)
    case 'crLight':
      return Math.round(c.lab[0] * 2.55)
    default:
      return Math.round(c.luma)
  }
}
export function observe(d: Distribution, c: Color, x: number, y: number, n = 1) {
  const [r, g, b, a] = c.rgba,
    h = d.bins
  h.crOpacity[a]! += n
  if (!a) return
  d.visible += n
  d.sumAlpha += a * n
  h.crRGB[bin(c, 'crRGB')]! += n
  h.crRed[r]! += n
  h.crGreenChannel[g]! += n
  h.crBlueChannel[b]! += n
  h.crLum[bin(c, 'crLum')]! += n
  h.crLight[bin(c, 'crLight')]! += n
  h.crSat[bin(c, 'crSat')]! += n
  if (c.polar.h !== null) h.crHueBin[Math.floor(c.polar.h)]! += n
  const key = (r >> 3) * 1024 + (g >> 3) * 32 + (b >> 3)
  const hit = d.colors.get(key)
  if (hit) {
    hit.count += n
    for (let i = 0; i < 4; i++) hit.rgba[i]! += ((c.rgba[i]! - hit.rgba[i]!) * n) / hit.count
  } else d.colors.set(key, { x, y, rgba: [r, g, b, a], count: n })
}
function bucket(items: Chip[]) {
  const lo = [255, 255, 255],
    hi = [0, 0, 0]
  let count = 0
  for (const item of items) {
    count += item.count
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, item.rgba[i]!)
      hi[i] = Math.max(hi[i]!, item.rgba[i]!)
    }
  }
  const sizes = hi.map((v, i) => v - lo[i]!),
    span = Math.max(...sizes)
  return { items, count, axis: sizes.indexOf(span), priority: span * Math.sqrt(count) }
}
export function palette(d: Distribution, n: number): Chip[] {
  if (!d.visible) return []
  const groups = [bucket([...d.colors.values()])]
  while (groups.length < n) {
    groups.sort((a, b) => b.priority - a.priority)
    if (!groups[0]!.priority) break
    const { items, count, axis } = groups.shift()!
    items.sort((a, b) => a.rgba[axis]! - b.rgba[axis]!)
    let k = 1,
      total = items[0]!.count
    while (k < items.length - 1 && total < count / 2) total += items[k++]!.count
    groups.push(bucket(items.slice(0, k)), bucket(items.slice(k)))
  }
  return groups
    .map(({ items, count }) => {
      const avg: RGBA = [0, 0, 0, 0]
      for (const p of items) for (let i = 0; i < 4; i++) avg[i]! += p.rgba[i]! * p.count
      for (let i = 0; i < 4; i++) avg[i] = Math.round(avg[i]! / count)
      const best = items.reduce((a, b) => (a.count >= b.count ? a : b))
      return { x: best.x, y: best.y, rgba: avg, count }
    })
    .sort((a, b) => b.count - a.count)
}
export type Spill = { channel: 'green' | 'blue'; threshold: number; strength: number }
export function spill(pixels: Uint8ClampedArray, mask: Uint8Array, w: number, o: Spill) {
  const out = new Uint8Array(mask.length)
  for (let i = 0; i < mask.length; i++) {
    const v = mask[i]!
    if (
      (!v || v === 255) &&
      !(i % w && mask[i - 1] !== v) &&
      !(i % w < w - 1 && mask[i + 1] !== v) &&
      !(i >= w && mask[i - w] !== v) &&
      !(i + w < mask.length && mask[i + w] !== v)
    )
      continue
    const j = i * 4,
      k = o.channel === 'green' ? 1 : 2
    const excess = pixels[j + k]! - Math.max(pixels[j]!, pixels[j + 3 - k]!)
    if (pixels[j + 3] && excess > o.threshold * 2.55) out[i] = Math.round(o.strength * excess)
  }
  return out
}
