import { inspect } from './pipeline'
import type { Size } from '../../core/types/geometry'
export { sideLimit } from './registry'
export type Format = 'png' | 'jpeg'
export async function inspectImage(file: File): Promise<Size> {
  const h = await inspect(file, new AbortController().signal)
  if (!['png', 'jpeg', 'webp'].includes(h.format)) throw Error('unsupported')
  return h
}

// Preserve the Phase 003 benchmark API while sharing the current image pipeline.
export async function exportImage(
  doc: import('../../core/document/model').RasterDocument,
  format: Format,
  quality: number,
) {
  const { output } = await import('./output')
  const { defaults } = await import('./registry')
  const { blob } = await output(
    doc,
    { ...defaults(format, doc.resolution), quality: Math.max(1, Math.round(quality * 100)) },
    new AbortController().signal,
  )
  return blob
}

export async function loadImage(
  file: File,
  confirmLarge: (size: Size) => boolean,
  signal = new AbortController().signal,
) {
  const { importImage } = await import('./importer')
  const result = await importImage(file, signal, false, false, confirmLarge)
  return result.docs[0]
}
