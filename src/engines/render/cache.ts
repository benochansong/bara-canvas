import type { RasterDocument } from '../../core/document/model'
import type { Bounds } from '../../core/types/geometry'
import { documentDamage, intersects, sameThumbnail } from './regions'
import type { Damage } from './types'

interface Entry {
  session: string
  canvas: HTMLCanvasElement
  bytes: number
  sample: Bounds
  layer?: string
  tile: boolean
}
export const MiB = 1024 ** 2
export class RenderCache {
  private entries = new Map<string, Entry>()
  private last = new Map<string, RasterDocument>()
  bytes = 0
  hits = 0
  misses = 0
  constructor(private limit = 96 * MiB) {}
  configure(bytes: number) {
    if (!Number.isFinite(bytes)) return
    this.limit = Math.max(0, Math.min(512 * MiB, bytes))
    this.trim(0)
  }
  private remove(key: string) {
    const item = this.entries.get(key)
    if (!item) return
    this.entries.delete(key)
    this.bytes -= item.bytes
    item.canvas.width = item.canvas.height = 0
  }
  private trim(extra: number) {
    while (this.entries.size && this.bytes + extra > this.limit)
      this.remove(this.entries.keys().next().value!)
  }
  get(key: string) {
    const entry = this.entries.get(key)
    if (!entry) {
      this.misses++
      return
    }
    this.hits++
    this.entries.delete(key)
    this.entries.set(key, entry)
    return entry.canvas
  }
  put(key: string, data: Omit<Entry, 'bytes'>) {
    const bytes = data.canvas.width * data.canvas.height * 4
    if (!bytes || bytes > this.limit) return false
    this.remove(key)
    this.trim(bytes)
    this.entries.set(key, { ...data, bytes })
    this.bytes += bytes
    return true
  }
  stats(session: string) {
    let thumbBytes = 0,
      bytes = 0,
      tiles = 0,
      count = 0
    for (const e of this.entries.values())
      if (e.session === session) {
        bytes += e.bytes
        count++
        if (e.layer) thumbBytes += e.bytes
        if (e.tile) tiles++
      }
    return { bytes, tiles, count, thumbBytes }
  }
  sync(session: string, doc: RasterDocument) {
    const old = this.last.get(session)
    if (old === doc) return
    const change = documentDamage(old, doc)
    if (change) this.invalidate(session, change)
    if (old && old.layers !== doc.layers) {
      for (const [key, item] of this.entries)
        if (item.session === session && item.layer) {
          const a = old.layers.find((l) => l.id === item.layer),
            b = doc.layers.find((l) => l.id === item.layer)
          if (!a || !b || !sameThumbnail(a, b) || (b.type === 'group' && change)) this.remove(key)
        }
    }
    this.last.set(session, doc)
  }
  invalidate(session: string, change: Damage) {
    if (change.kind === 'viewport') return
    for (const [key, item] of this.entries) {
      if (session !== item.session) continue
      if (
        change.kind === 'document' ||
        (change.kind === 'region' &&
          !item.layer &&
          change.rects.some((r) => intersects(r, item.sample)))
      )
        this.remove(key)
    }
  }
  clear(session?: string) {
    for (const [key, item] of this.entries)
      if (!session || session === item.session) this.remove(key)
    if (session) this.last.delete(session)
    else this.last.clear()
  }
}
export const cache = new RenderCache()
