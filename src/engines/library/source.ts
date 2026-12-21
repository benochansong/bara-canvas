import { sample } from '../magnetic/source'
import { initial } from '../magnetic/settings'
import { at } from '../selection/mask'
import { detect, identify } from '../file/detection'
import type { RasterDocument } from '../../core/document/model'
import type { Pixels } from './definition'
export function capture(doc: RasterDocument, k: 'layer' | 'selection' | 'merged') {
  const mask = k === 'selection' ? doc.marquee?.active : undefined
  if (k === 'selection' && !mask?.count) throw Error('empty')
  const box = mask?.box ?? { x: 0, y: 0, width: doc.width, height: doc.height }
  const scale = Math.max(1, Math.max(box.width, box.height) / 4096)
  const area = {
    x: box.x / scale,
    y: box.y / scale,
    width: Math.ceil(box.width / scale),
    height: Math.ceil(box.height / scale),
  }
  const p = sample(
    doc,
    { ...initial, source: k === 'merged' ? 'mgAll' : 'mgLayer', effects: k === 'merged' },
    area,
    scale,
  )
  if (mask)
    for (let y = 0; y < p.height; y++)
      for (let x = 0; x < p.width; x++) {
        const i = 4 * (y * p.width + x) + 3
        p.data[i] =
          (p.data[i]! *
            at(
              mask,
              Math.floor(box.x + (x + 0.5) * scale),
              Math.floor(box.y + (y + 0.5) * scale),
            )) /
          255
      }
  return p
}
export async function imageFile(file: File): Promise<Pixels> {
  if (file.size > 64 * 1024 ** 2) throw Error('badSize')
  const h = identify(detect(new Uint8Array(await file.arrayBuffer())), file)
  if (h.mismatch || !['png', 'jpeg', 'webp'].includes(h.format)) throw Error('unsupported')
  if (
    !h.width ||
    !h.height ||
    Math.max(h.width, h.height) > 16384 ||
    h.width * h.height > 32 * 1024 ** 2
  )
    throw Error('badSize')
  const image = await createImageBitmap(file)
  try {
    const ratio = Math.min(1, 4096 / Math.max(image.width, image.height)),
      c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(image.width * ratio))
    c.height = Math.max(1, Math.round(image.height * ratio))
    const g = c.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    g.drawImage(image, 0, 0, c.width, c.height)
    const { data, width, height } = g.getImageData(0, 0, c.width, c.height)
    return { data, width, height }
  } finally {
    image.close()
  }
}
export function canvasOf(p: Pixels) {
  const c = document.createElement('canvas')
  c.width = p.width
  c.height = p.height
  c.getContext('2d')!.putImageData(
    new ImageData(new Uint8ClampedArray(p.data), p.width, p.height),
    0,
    0,
  )
  return c
}
export const png = (c: HTMLCanvasElement) =>
  new Promise<Blob>((ok, fail) => c.toBlob((v) => (v ? ok(v) : fail(Error('invalid')))))
