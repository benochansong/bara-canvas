import { zipSync } from 'fflate'
import { detect } from './detection'
import { Binary, valid } from './binary'
import { mime, type Options } from './registry'
import { bmp, tga, writePixels } from './pixels'
import { tiff, writeTiff } from './tiff'
import { icon, writeIcon } from './ico'
import { stamp } from './metadata'
import type { WritePsd } from './psd'
export type Job =
  | { op: 'zip'; files: Array<{ name: string; blob: Blob }> }
  | { op: 'inspect' | 'decode' | 'psd'; file: Blob; index?: number }
  | { op: 'write'; psd: WritePsd }
  | { op: 'encode'; source: ImageBitmap; o: Options; metadata: Record<string, string> }
function orient(data: ImageData, o = 1) {
  const { width: w, height: h } = data
  if (o === 1) return createImageBitmap(data)
  const src = new OffscreenCanvas(w, h)
  src.getContext('2d')!.putImageData(data, 0, 0)
  const dst = new OffscreenCanvas(o >= 5 ? h : w, o >= 5 ? w : h)
  const ctx = dst.getContext('2d')!
  const matrices: [number, number, number, number, number, number][] = [
    [-1, 0, 0, 1, w, 0],
    [-1, 0, 0, -1, w, h],
    [1, 0, 0, -1, 0, h],
    [0, 1, 1, 0, 0, 0],
    [0, 1, -1, 0, h, 0],
    [0, -1, -1, 0, h, w],
    [0, -1, 1, 0, 0, w],
  ]
  ctx.transform(...matrices[o - 2]!)
  ctx.drawImage(src, 0, 0)
  return dst.transferToImageBitmap()
}
async function encode(source: ImageBitmap, o: Options, metadata: Record<string, string>) {
  const { width, height } = source,
    type = mime(o.format)
  if (o.format === 'ico') return writeIcon(source, o)
  const canvas = new OffscreenCanvas(width, height),
    ctx = canvas.getContext('2d')!
  ctx.drawImage(source, 0, 0)
  source.close()
  if (o.format === 'png' || o.format === 'jpeg' || (o.format === 'webp' && !o.lossless)) {
    const blob = await canvas.convertToBlob({ type, quality: o.quality / 100 })
    valid(blob.type === type && !ctx.isContextLost())
    return o.format === 'webp' ? blob : stamp(blob, o, metadata)
  }
  const data = ctx.getImageData(0, 0, width, height)
  valid(!ctx.isContextLost())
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
async function run(job: Job) {
  if (job.op === 'zip') {
    const files: Record<string, Uint8Array> = Object.create(null)
    for (const file of job.files) {
      valid(
        !Object.hasOwn(files, file.name) &&
          file.name.split('/').every((k) => k && k !== '.' && k !== '..'),
      )
      files[file.name] = new Uint8Array(await file.blob.arrayBuffer())
    }
    return new Blob([new Uint8Array(zipSync(files, { level: 0 }))], { type: 'application/zip' })
  }
  if (job.op === 'write') return (await import('./psd')).encodePsd(job.psd)
  if (job.op === 'encode') return encode(job.source, job.o, job.metadata)
  const bytes = new Uint8Array(await job.file.arrayBuffer())
  const h = detect(bytes)
  if (job.op === 'inspect') return h
  if (job.op === 'psd') {
    valid(h.format === 'psd')
    return (await import('./psd')).decodePsd(bytes)
  }
  const d = new Binary(bytes)
  switch (h.format) {
    case 'bmp':
      return orient(bmp(d).pixels())
    case 'tga':
      return orient(tga(d).pixels())
    case 'tiff': {
      const page = tiff(bytes, job.index)
      return orient(page.pixels(), page.h.orientation)
    }
    case 'ico': {
      const entry = icon(d).pages[job.index ?? 0]
      valid(entry)
      if (!entry.png) return orient(bmp(new Binary(entry.bytes), true).pixels())
      valid(detect(entry.bytes).format === 'png')
      return createImageBitmap(new Blob([entry.bytes], { type: 'image/png' }))
    }
    default:
      throw Error('unsupported')
  }
}
self.onmessage = async (e: MessageEvent<Job>) => {
  try {
    const value = await run(e.data)
    const transfer: Transferable[] = value instanceof ImageBitmap ? [value] : []
    if ('buffers' in value)
      for (const item of [...Object.values(value.buffers), value.composite])
        if (item) transfer.push(item.data.buffer)
    self.postMessage({ value }, { transfer })
  } catch (err) {
    self.postMessage({ error: err instanceof Error ? err.message : 'decodeError' })
  }
}
