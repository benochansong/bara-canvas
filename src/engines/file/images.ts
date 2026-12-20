import { withDensity } from './density'
import { createDocument, MAX_SIDE, validSize, type RasterDocument } from '../../core/document/model'
import { resources } from '../../services/resources'
import { composite, context } from '../render/canvas'
import type { Size } from '../../core/types/geometry'

export type FileError =
  'unsupported' | 'invalidSize' | 'decodeError' | 'canvasError' | 'exportError'
export const sideLimit = () =>
  ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 2 ? 4096 : MAX_SIDE
export type Format = 'png' | 'jpeg'

// Reject oversized rasters before asking the browser to allocate a bitmap.
export async function inspectImage(file: File): Promise<Size> {
  const data = new DataView(await file.slice(0, 1024 * 1024).arrayBuffer())
  const u8 = (i: number) => data.getUint8(i)
  const tag = (i: number) => data.getUint32(i)
  const le = (i: number) => data.getUint16(i, true)
  if (data.byteLength >= 24 && tag(0) === 0x89504e47 && tag(4) === 0x0d0a1a0a)
    return { width: tag(16), height: tag(20) }
  if (data.byteLength >= 30 && tag(0) === 0x52494646 && tag(8) === 0x57454250) {
    switch (tag(12)) {
      case 0x56503858:
        return { width: 1 + le(24) + u8(26) * 65536, height: 1 + le(27) + u8(29) * 65536 }
      case 0x56503820:
        return { width: le(26) & 0x3fff, height: le(28) & 0x3fff }
      case 0x5650384c:
        return {
          width: 1 + (le(21) & 0x3fff),
          height: 1 + ((data.getUint32(21, true) >>> 14) & 0x3fff),
        }
    }
  }
  if (data.byteLength >= 4 && data.getUint16(0) === 0xffd8) {
    let i = 2
    while (i + 9 < data.byteLength && u8(i) === 255) {
      if (u8(i + 1) === 255) {
        i++
        continue
      }
      const marker = u8(i + 1)
      if (
        [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(
          marker,
        )
      )
        return { height: data.getUint16(i + 5), width: data.getUint16(i + 7) }
      const length = data.getUint16(i + 2)
      if (length < 2 || marker === 0xda) break
      i += length + 2
    }
  }
  throw new Error(file.type.match(/^image\/(png|jpeg|webp)$/i) ? 'decodeError' : 'unsupported')
}

export async function loadImage(
  file: File,
  confirmLarge: (size: Size) => boolean,
  signal?: AbortSignal,
): Promise<RasterDocument | undefined> {
  const size = await inspectImage(file)
  if (!validSize(size, sideLimit())) throw new Error('invalidSize')
  if (!confirmLarge(size)) return
  signal?.throwIfAborted()
  const bitmap = await createImageBitmap(file)
  if (signal?.aborted) {
    bitmap.close()
    signal.throwIfAborted()
  }
  if (!validSize(bitmap, sideLimit())) {
    bitmap.close()
    throw new Error('invalidSize')
  }
  const id = resources.add(bitmap)
  try {
    return createDocument(
      {
        name: file.name.slice(0, 255),
        width: bitmap.width,
        height: bitmap.height,
        background: 'transparent',
        color: '',
      },
      id,
    )
  } catch (error) {
    resources.release(id)
    throw error
  }
}

export async function exportImage(doc: RasterDocument, format: Format, quality: number) {
  const canvas = document.createElement('canvas')
  try {
    canvas.width = doc.width
    canvas.height = doc.height
    const ctx = context(canvas)
    composite(ctx, doc)
    if (format === 'jpeg') {
      ctx.globalCompositeOperation = 'destination-over'
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, doc.width, doc.height)
    }
    if (ctx.isContextLost()) throw new Error('canvasError')
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/' + format, quality),
    )
    if (!blob || blob.type !== 'image/' + format) throw new Error('exportError')
    return withDensity(blob, doc.resolution)
  } finally {
    canvas.width = canvas.height = 0
  }
}

export function download(blob: Blob, name: string, format: Format) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download =
    (name.replace(/\.(jpe?g|png|webp)$/i, '') || 'BARA') + (format === 'png' ? '.png' : '.jpg')
  try {
    link.click()
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  }
}
