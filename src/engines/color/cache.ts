import type { Bounds } from '../../core/types/geometry'
import type { Pixels } from '../magnetic/edges'
import type { Read } from './sample'
export class Budget<T> {
  private items = new Map<string, { v: T; bytes: number }>()
  bytes = 0
  hits = 0
  misses = 0
  constructor(readonly limit: number) {}
  get(key: string) {
    const item = this.items.get(key)
    if (!item) {
      this.misses++
      return
    }
    this.hits++
    this.items.delete(key)
    this.items.set(key, item)
    return item.v
  }
  set(key: string, v: T, bytes: number) {
    this.bytes -= this.items.get(key)?.bytes ?? 0
    this.items.delete(key)
    this.items.set(key, { v, bytes })
    this.bytes += bytes
    while (this.bytes > this.limit) {
      const k = this.items.keys().next().value!
      this.bytes -= this.items.get(k)!.bytes
      this.items.delete(k)
    }
    return v
  }
}
export class Sources extends Budget<Pixels> {
  constructor() {
    super(16 * 1024 * 1024)
  }
  reader(source: Read, revision: string) {
    return async (box: Bounds) => {
      const k = [revision, box.x, box.y, box.width, box.height].join(':')
      const cached = this.get(k)
      if (cached) return cached
      const v = await source(box)
      return this.set(k, v, v.data.byteLength)
    }
  }
}
