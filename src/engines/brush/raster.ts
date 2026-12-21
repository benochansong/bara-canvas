import type { Size } from '../../core/types/geometry'
import { edge } from '../selection/mask'
import { forgetSource } from '../transform/sampling'
import { releaseEffects } from '../render/effects'
export type BufferTile = {
  x: number
  y: number
  width: number
  height: number
  data: Uint8ClampedArray<ArrayBuffer>
}
const views = new Map<Raster, CanvasRenderingContext2D>()
let viewBytes = 0
const budget = 160 * 1024 ** 2
// Tile payloads are immutable once committed. Only the display surface is expendable.
export class Raster {
  private parent?: WeakRef<Raster>
  private shared = false
  readonly tiles: Map<number, BufferTile>
  readonly width: number
  readonly height: number
  constructor(
    size: Size,
    public readonly base?: string,
    previous?: Raster,
  ) {
    this.width = size.width
    this.height = size.height
    this.tiles = new Map(previous?.tiles)
    if (previous) this.parent = new WeakRef(previous)
  }
  get bytes() {
    return this.width * this.height * 4
  }
  write(key: number, tile: BufferTile) {
    this.tiles.set(key, tile)
    const ctx = views.get(this)
    if (ctx) this.put(ctx, tile)
  }
  private put(ctx: CanvasRenderingContext2D, t: BufferTile) {
    ctx.putImageData(new ImageData(t.data, t.width, t.height), t.x, t.y)
  }
  invalidate() {
    const ctx = views.get(this)
    if (ctx) {
      forgetSource(ctx.canvas)
      releaseEffects(ctx.canvas)
    }
  }
  release() {
    if (views.has(this)) {
      this.invalidate()
      views.delete(this)
      viewBytes -= this.bytes
    }
  }
  view(base?: ImageBitmap, forRender = false) {
    if (!forRender) this.shared = true
    const old = views.get(this)
    if (old && !old.isContextLost?.()) {
      views.delete(this)
      views.set(this, old)
      return old.canvas
    }
    this.release()
    // Only borrow a private rendering surface. References returned for IO or
    // other asynchronous consumers must keep their original pixels.
    const parent = this.parent?.deref(),
      source = parent && views.get(parent)
    if (
      parent &&
      source &&
      !parent.shared &&
      !source.isContextLost?.() &&
      parent.width === this.width &&
      parent.height === this.height
    ) {
      parent.release()
      for (const [id, tile] of this.tiles) if (parent.tiles.get(id) !== tile) this.put(source, tile)
      if (source.isContextLost?.()) throw Error('canvasError')
      views.set(this, source)
      viewBytes += this.bytes
      return source.canvas
    }
    while (views.size && viewBytes + this.bytes > budget) views.keys().next().value!.release()
    const canvas = document.createElement('canvas')
    canvas.width = this.width
    canvas.height = this.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw Error('canvasError')
    if (base) ctx.drawImage(base, 0, 0)
    for (const tile of this.tiles.values()) this.put(ctx, tile)
    if (ctx.isContextLost?.()) throw Error('canvasError')
    views.set(this, ctx)
    viewBytes += this.bytes
    return canvas
  }
}
export function readTile(base?: ImageBitmap) {
  let g: CanvasRenderingContext2D | undefined
  return (x: number, y: number, w: number, h: number) => {
    if (!base) return new Uint8ClampedArray(4 * w * h)
    if (!g) {
      const c = document.createElement('canvas')
      c.width = c.height = edge
      g = c.getContext('2d', { willReadFrequently: true }) ?? undefined
      if (!g) throw Error('canvasError')
      g.globalCompositeOperation = 'copy'
    }
    g.drawImage(base, x, y, w, h, 0, 0, w, h)
    const data = g.getImageData(0, 0, w, h).data
    if (g.isContextLost?.()) throw Error('canvasError')
    return data
  }
}
export const viewStats = () => ({ count: views.size, bytes: viewBytes })
export function clearViews() {
  for (const v of views.keys()) v.release()
}
