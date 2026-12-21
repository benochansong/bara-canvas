import { VERSION } from '../../../app/identity'
import type { RasterDocument } from '../../../core/document/model'
import { imageIds, resources } from '../../../services/resources'
import type { View } from '../../render/coordinates'
import { sideLimit } from '../images'
import { check, MAX_ARCHIVE, MAX_DECODED } from './limits'
import type { Job, Decoded } from './codec'
import { lossless, makePreview } from './preview'

export type Stage = 'preview' | 'assets' | 'packing' | 'checking' | 'decoding' | 'writing'
type Progress = (step: Stage) => void
import { workerTask } from './worker'
async function run<J extends Job>(job: J, signal: AbortSignal) {
  signal.throwIfAborted()
  const worker = new Worker(new URL('../../../workers/project.worker.ts', import.meta.url), {
    type: 'module',
  })
  const response = await workerTask<
    { error: string } | { result: J extends { op: 'encode' } ? Blob : Decoded }
  >(worker, job, signal)
  if ('error' in response) throw new Error(response.error)
  return response.result
}
export async function serialize(
  doc: RasterDocument,
  view: View,
  signal: AbortSignal,
  progress?: Progress,
) {
  check(resources.bytes(doc) <= MAX_DECODED, 'tooLarge')
  const release = resources.pin(doc)
  try {
    progress?.('preview')
    const preview = await makePreview(doc)
    signal.throwIfAborted()
    progress?.('assets')
    const assets: Record<string, Blob> = {}
    for (const id of imageIds(doc)) {
      assets[id] = await lossless(id, signal)
      signal.throwIfAborted()
    }
    progress?.('packing')
    const file = await run(
      { op: 'encode', snapshot: { doc, view, assets, preview, appVersion: VERSION } },
      signal,
    )
    return { file, preview }
  } finally {
    release()
  }
}
export async function deserialize(file: Blob, signal: AbortSignal, progress?: Progress) {
  check(file.size <= MAX_ARCHIVE, 'tooLarge')
  progress?.('checking')
  const { doc, view, assets, preview, dimensions, repairs } = await run(
    { op: 'decode', file, limit: sideLimit() },
    signal,
  )
  progress?.('decoding')
  const loaded = new Map<string, string>()
  try {
    const thumbnail = await createImageBitmap(preview)
    const valid = thumbnail.width === dimensions.width && thumbnail.height === dimensions.height
    thumbnail.close()
    check(valid)
    for (const [id, blob] of Object.entries(assets)) {
      signal.throwIfAborted()
      const bitmap = await createImageBitmap(blob)
      loaded.set(id, resources.add(bitmap, blob, id))
      const layer = doc.layers.find((layer) => layer.resourceId === id)
      check(layer && layer.width === bitmap.width && layer.height === bitmap.height)
    }
    signal.throwIfAborted()
    for (const layer of doc.layers)
      if (layer.resourceId) layer.resourceId = loaded.get(layer.resourceId)!
    return { doc, view, preview, repairs }
  } catch (error) {
    for (const id of loaded.values()) resources.release(id)
    throw error
  }
}
