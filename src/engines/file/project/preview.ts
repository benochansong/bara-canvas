import type { RasterDocument } from '../../../core/document/model'
import { resources } from '../../../services/resources'
import { composite, context } from '../../render/canvas'
import { workerTask } from './worker'
import { check } from './limits'

async function png(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  try {
    canvas.width = width
    canvas.height = height
    const ctx = context(canvas, true)
    paint(ctx)
    check(!ctx.isContextLost?.(), 'canvasError')
    const result = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    check(result, 'canvasError')
    return result
  } finally {
    canvas.width = canvas.height = 0
  }
}
export function makePreview(doc: RasterDocument) {
  const scale = Math.min(1, 512 / doc.width, 512 / doc.height)
  const w = Math.max(1, Math.round(doc.width * scale)),
    h = Math.max(1, Math.round(doc.height * scale))
  return png(w, h, (ctx) => {
    ctx.scale(w / doc.width, h / doc.height)
    ctx.imageSmoothingQuality = 'high'
    composite(ctx, doc)
  })
}
export async function lossless(id: string, signal: AbortSignal) {
  const existing = resources.cached(id)
  if (existing) return existing
  const image = resources.get(id)
  let blob: Blob | null = null
  if (image.width * image.height >= 4_000_000 && typeof OffscreenCanvas !== 'undefined') {
    const copy = await createImageBitmap(image)
    try {
      signal.throwIfAborted()
      const worker = new Worker(new URL('../../../workers/raster.worker.ts', import.meta.url), {
        type: 'module',
      })
      blob = await workerTask<Blob | null>(worker, copy, signal, [copy])
    } finally {
      copy.close()
    }
  }
  signal.throwIfAborted()
  if (!blob) blob = await png(image.width, image.height, (ctx) => ctx.drawImage(image, 0, 0))
  resources.cache(id, blob)
  return blob
}
