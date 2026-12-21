import type { Bounds, Size } from '../../core/types/geometry'
import type { EdgeMapProvider } from '../lasso/magnetic'
import {
  allocate,
  detect,
  finalize,
  paste,
  tileBytes,
  type Features,
  type Pixels,
  type Tile,
} from './edges'
import { detectionKey, mapKey, type Tracking } from './settings'
import { tick } from './solver'
export const side = 128
export const limit = 24 * 1024 * 1024
export type Read = (box: Bounds, scale: number) => Promise<Pixels>
export class Cache {
  tiles = new Map<string, Tile>()
  bytes = 0
  hits = 0
  misses = 0
  peak = 0
  last?: { id: string; map: Features }
  get(id: string) {
    const tile = this.tiles.get(id)
    if (tile) {
      this.tiles.delete(id)
      this.tiles.set(id, tile)
      this.hits++
    } else this.misses++
    return tile
  }
  put(id: string, t: Tile) {
    this.tiles.set(id, t)
    this.bytes += tileBytes(t)
    while (this.bytes > limit) {
      const key = this.tiles.keys().next().value!
      this.bytes -= tileBytes(this.tiles.get(key)!)
      this.tiles.delete(key)
    }
    this.peak = Math.max(this.bytes, this.peak)
  }
  clear() {
    this.tiles.clear()
    this.bytes = 0
    this.last = undefined
  }
}
export function windowBox(s: Size, x: number, y: number, w: number, h: number): Bounds {
  const l = Math.max(0, Math.floor(x)),
    t = Math.max(0, Math.floor(y))
  return {
    x: l,
    y: t,
    width: Math.min(s.width, Math.ceil(x + w)) - l,
    height: Math.min(s.height, Math.ceil(y + h)) - t,
  }
}
export class Atlas implements EdgeMapProvider {
  size: Size
  constructor(
    readonly doc: Size,
    readonly scale: number,
    readonly o: Tracking,
    readonly cache: Cache,
    readonly source: Read,
  ) {
    this.size = { width: Math.ceil(doc.width / scale), height: Math.ceil(doc.height / scale) }
  }
  async read(box: Bounds, revision: number, signal: AbortSignal) {
    signal.throwIfAborted()
    const { o, cache, size, scale } = this
    if (box.width <= 0 || box.height <= 0 || box.width * box.height > 650000) throw Error('lpLimit')
    const id = [revision, mapKey(o), scale, box.x, box.y, box.width, box.height].join(':')
    if (cache.last?.id === id) {
      cache.hits++
      return cache.last.map
    }
    const result = allocate(box),
      pad = Math.ceil(o.sigma * 3) + 4
    let start = performance.now()
    for (let y = Math.floor(box.y / side) * side; y < box.y + box.height; y += side) {
      for (let x = Math.floor(box.x / side) * side; x < box.x + box.width; x += side) {
        signal.throwIfAborted()
        const key = [revision, detectionKey(o), scale, x, y].join(':')
        let tile = cache.get(key)
        if (!tile) {
          const padded = windowBox(size, x - pad, y - pad, side + 2 * pad, side + 2 * pad)
          const pixels = await this.source(padded, scale)
          signal.throwIfAborted()
          tile = allocate(windowBox(size, x, y, side, side))
          paste(tile, detect(pixels, o, { x: padded.x, y: padded.y }))
          cache.put(key, tile)
        }
        paste(result, tile)
        if (performance.now() - start > 14) {
          await tick()
          start = performance.now()
        }
      }
    }
    signal.throwIfAborted()
    const map = finalize(result, o)
    cache.last = { id, map }
    return map
  }
}
