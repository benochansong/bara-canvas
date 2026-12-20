import { GIFEncoder, quantize, applyPalette } from 'gifenc'
import type { Options } from './registry'
import { valid } from './binary'
export function encodeGif({ data, width, height }: ImageData, o: Options) {
  valid(o.colors >= 2 && o.colors <= 256 && o.threshold >= 0 && o.threshold <= 255)
  const alpha = o.alpha && data.some((n, i) => i % 4 === 3 && n < o.threshold)
  if (o.dither) {
    const noise = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
    for (let i = 0; i < data.length; i += 4) {
      const value = noise[(((i / 4) % width) % 4) + (Math.floor(i / 4 / width) % 4) * 4]! - 7.5
      for (let j = 0; j < 3; j++) data[i + j] = data[i + j]! + value * 2
    }
  }
  const palette = quantize(data, o.colors - Number(alpha))
  const idx = applyPalette(data, palette)
  if (alpha) {
    for (let i = 0; i < idx.length; i++) if (data[i * 4 + 3]! < o.threshold) idx[i] = palette.length
    palette.push([0, 0, 0])
  }
  if (palette.length === 1) palette.push([0, 0, 0])
  const gif = GIFEncoder()
  gif.writeFrame(idx, width, height, {
    palette,
    transparent: alpha,
    transparentIndex: alpha ? palette.length - 1 : 0,
  })
  gif.finish()
  return new Blob([new Uint8Array(gif.bytes())], { type: 'image/gif' })
}
