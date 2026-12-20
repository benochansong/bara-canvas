import { releaseStyles } from '../engines/styles/renderer'
import { releaseBlends } from '../engines/blend/renderer'
import { releaseClips } from '../engines/render/clipping'
import { releaseEffects } from '../engines/render/effects'
import { cache } from '../engines/render/cache'
import { clearSamples, forgetSource } from '../engines/transform/sampling'
import type { RasterDocument } from '../core/document/model'
import type { Timeline } from '../core/history/timeline'
export function imageIds(doc: RasterDocument) {
  return new Set(doc.layers.flatMap((layer) => (layer.resourceId ? [layer.resourceId] : [])))
}
export function ownedIds(tab: Timeline) {
  const ids = imageIds(tab.doc)
  for (const { command } of [...tab.past, ...tab.future])
    for (const id of command.resources) ids.add(id)
  for (const snap of tab.snapshots) for (const id of imageIds(snap.doc)) ids.add(id)
  return ids
}

export class ImageResources {
  disposalErrors = 0
  private entries = new Map<string, { bitmap: ImageBitmap; refs: number; png?: Blob }>()
  add(bitmap: ImageBitmap, png?: Blob, preferred?: string) {
    const id = preferred && !this.entries.has(preferred) ? preferred : crypto.randomUUID()
    this.entries.set(id, { bitmap, refs: 1, png })
    return id
  }
  private entry(id: string) {
    const item = this.entries.get(id)
    if (!item) throw new Error('missing bitmap')
    return item
  }
  get(id: string) {
    return this.entry(id).bitmap
  }
  cached(id: string) {
    return this.entry(id).png
  }
  cache(id: string, png: Blob) {
    this.entry(id).png = png
  }
  retain(id: string) {
    this.entry(id).refs++
  }
  release(id: string) {
    const item = this.entries.get(id)
    if (item && --item.refs === 0) {
      try {
        releaseClips()
        releaseStyles()
        releaseBlends()
        releaseEffects(item.bitmap)
        forgetSource(item.bitmap)
        item.bitmap.close()
      } catch {
        this.disposalErrors++
      } finally {
        this.entries.delete(id)
      }
    }
  }
  pin(doc: RasterDocument) {
    const ids = imageIds(doc)
    for (const id of ids) this.retain(id)
    return () => {
      for (const id of ids) this.release(id)
    }
  }
  sizeOf(id: string) {
    const item = this.entries.get(id)
    return item
      ? (item.bitmap.width || 0) * (item.bitmap.height || 0) * 4 + (item.png?.size ?? 0)
      : 0
  }
  shared(id: string) {
    return (this.entries.get(id)?.refs ?? 0) > 1
  }
  has(id: string) {
    return this.entries.has(id)
  }
  get count() {
    return this.entries.size
  }
  bytes(doc: RasterDocument) {
    let total = 0
    for (const id of imageIds(doc)) {
      const { width, height } = this.get(id)
      total += width * height * 4
    }
    return total
  }
}
export const resources = new ImageResources()

export function purgeCaches() {
  cache.clear()
  releaseClips()
  releaseStyles()
  releaseBlends()
  releaseEffects()
  clearSamples()
}
