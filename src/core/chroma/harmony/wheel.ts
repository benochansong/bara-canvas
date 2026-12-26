import { clamp, encode, fromOK, hue, type Space } from '../math'
import { limit, ryb, type Wheel } from './model'
export type Frame = Wheel & { size: number; l: number }
export const frameKey = (p: Frame) => [p.size, p.mode, p.l, p.space, p.relative].join('/')
const cache = new Map<string, Float32Array>()
const cos = Float64Array.from({ length: 1440 }, (_, i) => Math.cos((i * Math.PI) / 720))
const paint = cos.map((_, i) => ryb(i / 4))
export function boundary(l: number, space: Space) {
  const id = l + space
  if (!cache.has(id)) {
    if (cache.size >= 16) cache.delete(cache.keys().next().value!)
    cache.set(
      id,
      Float32Array.from({ length: 1440 }, (_, i) => limit(l, i / 4, space)),
    )
  }
  return cache.get(id)!
}
export function background(p: Frame) {
  const { size, mode, l } = p
  const pixels = new Uint8ClampedArray(size * size * 4)
  const edge = mode === 'oklch' ? boundary(l, p.space) : null
  const r = size / 2
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const a = x + 0.5 - r,
        b = y + 0.5 - r,
        d = Math.sqrt(a * a + b * b) / r
      if (d > 1) continue
      const h = hue((Math.atan2(b, a) * 180) / Math.PI),
        i = Math.round(h * 4) % 1440,
        k = (y * size + x) * 4
      if (edge) {
        const max = edge[i]!,
          c = d * (p.relative ? max : 0.42)
        const v = fromOK([l, c * cos[i]!, c * cos[(i + 1080) % 1440]!])
        const over = c > max,
          line = !p.relative && Math.abs(c - max) < 0.5 / r
        for (let j = 0; j < 3; j++) {
          const channel = encode(clamp(v[j]!)) * 255
          pixels[k + j] = line
            ? 230
            : over
              ? channel * 0.47 + ((x + y) % 10 < 3 ? 92 : 24)
              : channel
        }
      } else {
        const u = (mode === 'ryb' ? paint[i]! : h) / 60
        const chroma = d * (mode === 'hsl' ? 1 - Math.abs(2 * l - 1) : l)
        const floor = mode === 'hsl' ? l - chroma / 2 : l - chroma
        for (let j = 0; j < 3; j++)
          pixels[k + j] = 255 * (floor + chroma * clamp(Math.abs(((u + 6 - 2 * j) % 6) - 3) - 1))
      }
      pixels[k + 3] = 255
    }
  return pixels
}
export class Frames {
  private revision = 0
  request() {
    return ++this.revision
  }
  current(id: number) {
    return id === this.revision
  }
}
