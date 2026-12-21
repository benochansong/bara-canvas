import { type RasterDocument, validSize } from '../../core/document/model'
import type { Size } from '../../core/types/geometry'
import { resources, imageIds } from '../../services/resources'
import { sideLimit } from '../file/registry'
import { MAX_DECODED } from '../file/project/limits'
import { matrix, mul, scale, transformed } from '../transform/matrix'
import { type Filter } from './filters'
import { checkSize, layout, roundSize, size, type Fit } from './units'
import { resizedDocument } from './geometry'
export const processStats = { workers: 0, peakRows: 0, ms: 0, cancelled: 0 }
export type Progress = (fraction: number) => void
function copyPixels(source: ImageBitmap | HTMLCanvasElement) {
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  try {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw Error('canvasError')
    ctx.drawImage(source, 0, 0)
    const pixels = ctx.getImageData(0, 0, source.width, source.height)
    if (ctx.isContextLost?.()) throw Error('canvasError')
    return pixels
  } finally {
    canvas.width = 0
  }
}
export async function resample(
  source: ImageBitmap | HTMLCanvasElement,
  target: Size,
  method: Filter,
  linear: boolean,
  signal: AbortSignal,
  progress: Progress,
) {
  checkSize(target)
  if (!validSize(target, sideLimit())) throw Error('invalidSize')
  signal.throwIfAborted()
  const worker = new Worker(new URL('./resample.worker.ts', import.meta.url), { type: 'module' })
  processStats.workers++
  let abort: () => void = () => {}
  try {
    const copy =
      typeof OffscreenCanvas === 'undefined' ? copyPixels(source) : await createImageBitmap(source)
    if (signal.aborted) {
      if ('close' in copy) copy.close()
      signal.throwIfAborted()
    }
    return await new Promise<ImageBitmap>((resolve, reject) => {
      abort = () => reject(signal.reason)
      signal.addEventListener('abort', abort, { once: true })
      worker.onerror = () => reject(Error('canvasError'))
      worker.onmessage = (e) => {
        if (e.data.error) reject(Error('canvasError'))
        else if (e.data.pixels) {
          processStats.peakRows = e.data.peak
          resolve(createImageBitmap(e.data.pixels))
        } else if (e.data.result) {
          processStats.peakRows = e.data.peak
          resolve(e.data.result)
        } else progress(e.data.progress)
      }
      worker.postMessage({ source: copy, target, method, linear }, [
        'data' in copy ? copy.data.buffer : copy,
      ])
    })
  } finally {
    worker.terminate()
    processStats.workers--
    signal.removeEventListener('abort', abort)
    if (signal.aborted) processStats.cancelled++
  }
}
export function plans(doc: RasterDocument, to: Size, fit: Fit) {
  const { scale: s } = layout(doc, to, fit)
  let bytes = 0
  const work = Array.from(imageIds(doc)).map((id) => {
    const source = resources.get(id)
    const target = doc.layers.some((l) => l.resourceId === id && l.smart)
      ? { width: source.width, height: source.height }
      : roundSize(size(Math.max(1, source.width * s.width), Math.max(1, source.height * s.height)))
    if (!validSize(target, sideLimit())) throw Error('invalidSize')
    bytes += target.width * target.height * 4
    return { id, source, target }
  })
  if (bytes > MAX_DECODED) throw Error('tooLarge')
  return work
}
export async function processSize(
  doc: RasterDocument,
  to: Size,
  fit: Fit,
  ppi: number,
  method: Filter,
  linear: boolean,
  signal: AbortSignal,
  progress: Progress,
  created: string[],
) {
  const next = resizedDocument(doc, to, fit, ppi)
  const work = plans(doc, to, fit)
  for (const [i, { id, source, target }] of work.entries()) {
    if (source.width === target.width && source.height === target.height) continue
    const bitmap = await resample(source, target, method, linear, signal, (v) =>
      progress((i + v) / work.length),
    )
    const resourceId = resources.add(bitmap)
    created.push(resourceId)
    signal.throwIfAborted()
    next.layers = next.layers.map((l) => {
      if (l.resourceId !== id) return l
      const adjusted = mul(matrix(l), scale(l.width / target.width, l.height / target.height))
      const base = {
        ...l,
        ...target,
        resourceId,
        projection: undefined,
        x: 0,
        y: 0,
        transform: [1, 0, 0, 1, 0, 0] as typeof l.transform,
      }
      return {
        ...transformed({ ...base, pivot: undefined }, adjusted),
        pivot: l.pivot,
        interpolation: method === 'nearest' ? 'nearest' : 'automatic',
        contentRevision: l.contentRevision + 1,
      }
    })
  }
  return next
}
