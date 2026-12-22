import { defaults, item, type Options } from '../src/engines/composite/model'
import type { Image } from '../src/engines/channels/png'
export function pixels(w: number, h: number, p: (x: number, y: number) => number[]) {
  const data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(p(x, y), 4 * (x + y * w))
  return { width: w, height: h, data }
}
export function chart(w = 230, h = 158, offset = 0) {
  return pixels(w, h, (u, y) => {
    const x = u + offset,
      t = Math.floor(x / 13) * 4139 + Math.floor(y / 11) * 1073,
      a = Math.floor((Math.sin(t) + 1) * 74)
    const z = Math.round(24 + 16 * Math.cos(0.14 * x - 0.24 * y))
    return [(a + z) % 255, ((a * 17) % 150) + z, ((x * 5 + y * 2) % 150) + 48, 255]
  })
}
export const gray = (x: number, a = 255) => [x, x, x, a]
export function draft(images: Image[], options: Partial<Options> = {}) {
  const items = images.map((im, i) => item(im, 'Frame ' + (i + 1)))
  return { items, reference: items[0]!.s.id, options: { ...defaults(), ...options } }
}
export const px = (im: Image, x: number, y: number, c = 0) => im.data[(y * im.width + x) * 4 + c]!
