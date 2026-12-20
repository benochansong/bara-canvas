import type { RasterDocument } from '../core/document/model'
import type { Timeline } from '../core/history/timeline'
export function imageIds(doc: RasterDocument) {
  return new Set(doc.layers.flatMap((layer) => (layer.resourceId ? [layer.resourceId] : [])))
}
export function ownedIds(tab: Timeline) {
  const ids = imageIds(tab.doc)
  for (const { command } of [...tab.past, ...tab.future]) {
    if (command.key === 'stack')
      for (const state of [command.before, command.after])
        for (const l of state.layers) if (l.resourceId) ids.add(l.resourceId)
    if (command.key === 'insert' && command.layer.resourceId) ids.add(command.layer.resourceId)
  }
  return ids
}

export class ImageResources {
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
      item.bitmap.close()
      this.entries.delete(id)
    }
  }
  pin(doc: RasterDocument) {
    const ids = imageIds(doc)
    for (const id of ids) this.retain(id)
    return () => {
      for (const id of ids) this.release(id)
    }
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
