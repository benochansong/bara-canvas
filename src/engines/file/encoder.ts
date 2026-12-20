import { valid } from './binary'
import { mime, type Options } from './registry'
import { writePixels } from './pixels'
import { writeTiff } from './tiff'
import { writeIcon } from './ico'
import { stamp } from './metadata'
import { surface, toBlob } from './surface'
export async function encode(source: ImageBitmap, o: Options, metadata: Record<string, string>) {
  const { width, height } = source,
    type = mime(o.format)
  if (o.format === 'ico') return writeIcon(source, o)
  const canvas = surface(width, height),
    ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(source, 0, 0)
  source.close()
  if (o.format === 'png' || o.format === 'jpeg' || (o.format === 'webp' && !o.lossless)) {
    const blob = await toBlob(canvas, { type, quality: o.quality / 100 })
    valid(blob.type === type && !ctx.isContextLost?.())
    return o.format === 'webp' ? blob : stamp(blob, o, metadata)
  }
  const data = ctx.getImageData(0, 0, width, height)
  valid(!ctx.isContextLost?.())
  canvas.width = 0
  switch (o.format) {
    case 'bmp':
    case 'tga':
      return writePixels(data, o)
    case 'tiff':
      return writeTiff(data, o)
    case 'gif':
      return (await import('./gif')).encodeGif(data, o)
    case 'avif':
      return new Blob(
        [
          await (
            await import('@jsquash/avif/encode.js')
          ).default(data, { quality: o.quality, qualityAlpha: 100, speed: 8 }),
        ],
        { type },
      )
    case 'webp':
      return new Blob(
        [
          await (
            await import('@jsquash/webp/encode.js')
          ).default(data, { lossless: 1, quality: 100 }),
        ],
        { type },
      )
    default:
      throw Error('unsupported')
  }
}
