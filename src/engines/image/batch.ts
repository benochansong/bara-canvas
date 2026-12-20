import type { Format } from '../file/images'
import { sideLimit } from '../file/registry'
import { inspect } from '../file/pipeline'
import { validSize } from '../../core/document/model'
import type { Size } from '../../core/types/geometry'
import { layout, roundSize, size, type Fit } from './units'
import type { Filter } from './filters'
import { resample, type Progress } from './processing'
export type Job = {
  file: File
  source?: Size
  target?: Size
  name?: string
  progress: number
  status: 'waitingFile' | 'processingImage' | 'fileComplete' | 'fileFailed'
  blob?: Blob
}
export type BatchSettings = {
  target: Size
  percent?: number
  fit: Fit
  method: Filter
  format: Format
  quality: number
  preserve: boolean
  prefix: string
  suffix: string
  numbering: boolean
}
export function batchName(file: File, index: number, settings: BatchSettings) {
  const { prefix, suffix, numbering, format } = settings
  const stem = prefix + file.name.replace(/\.[^.]*$/, '') + suffix
  return (
    stem.replace(/[^\p{L}\p{N} _.-]/gu, '_').slice(0, 180) +
    (numbering ? '_' + String(index + 1).padStart(3, '0') : '') +
    '.' +
    format
  )
}
export async function batchFile(
  file: File,
  options: BatchSettings,
  signal: AbortSignal,
  progress: Progress,
  info: (source: Size, target: Size) => void,
) {
  const header = await inspect(file, signal)
  if (!['png', 'jpeg', 'webp'].includes(header.format)) throw Error('unsupported')
  if (!validSize(header, sideLimit())) throw Error('invalidSize')
  signal.throwIfAborted()
  const bitmap = await createImageBitmap(file)
  let result: ImageBitmap | undefined
  const c = document.createElement('canvas')
  try {
    const source = size(bitmap.width, bitmap.height)
    const to =
      options.percent === undefined
        ? options.target
        : roundSize(
            size((source.width * options.percent) / 100, (source.height * options.percent) / 100),
          )
    const fit = layout(source, to, options.fit)
    const content = roundSize(
      size(source.width * fit.scale.width, source.height * fit.scale.height),
    )
    info(source, fit.output)
    if (!validSize(fit.output, sideLimit())) throw Error('invalidSize')
    result = await resample(bitmap, content, options.method, false, signal, progress)
    signal.throwIfAborted()
    c.width = fit.output.width
    c.height = fit.output.height
    const ctx = c.getContext('2d')
    if (!ctx) throw Error('canvasError')
    if (!options.preserve || options.format === 'jpeg') {
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, c.width, c.height)
    }
    ctx.drawImage(
      result,
      Math.floor((c.width - content.width) / 2),
      Math.floor((c.height - content.height) / 2),
    )
    if (ctx.isContextLost?.()) throw Error('canvasError')
    const blob = await new Promise<Blob | null>((r) =>
      c.toBlob(r, 'image/' + options.format, options.quality / 100),
    )
    signal.throwIfAborted()
    if (!blob || blob.type !== 'image/' + options.format) throw Error('exportError')
    return blob
  } finally {
    c.width = 0
    result?.close()
    bitmap.close()
  }
}
