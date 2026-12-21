import type { Bounds, Size } from '../../core/types/geometry'
import { at, edge, key, type Mask } from '../selection/mask'
import { bounds, inverse, mapQuad, rect, type Matrix } from '../transform/matrix'
import { intersection, nonempty, unionBounds } from '../render/regions'
import type { BufferTile } from './raster'
import { accumulate, paint } from './composite'
import { StrokePath, type Dab } from './path'
import type { Settings, Ink } from './settings'
import { cache } from './tip'
export type PaintTarget = Size & {
  doc: Size
  matrix: Matrix
  selection?: Mask
  locked: boolean
  mask: boolean
  read: (key: number, x: number, y: number, width: number, height: number) => Uint8ClampedArray
}
type Tile = { original: Uint8ClampedArray; result: BufferTile; coverage: Float32Array }
const extent = (s: Size) => ({ x: 0, y: 0, width: s.width, height: s.height })
// The path is independent of frame scheduling. Yield only at tile boundaries.
export class Stroke {
  readonly path: StrokePath
  readonly tiles = new Map<number, Tile>()
  readonly updated = new Map<number, BufferTile>()
  dirty?: Bounds
  private back: Matrix
  private compose: ReturnType<typeof paint>
  private queue: Dab[] = []
  private index = 0
  private current?: Generator<void>
  private bytes = 0
  constructor(
    readonly target: PaintTarget,
    readonly s: Settings,
    ink: Ink,
  ) {
    this.back = inverse(target.matrix)
    this.compose = paint(s, ink, target.locked, target.mask)
    this.path = new StrokePath(s, (d) => {
      if (this.queue.length >= 500000) throw Error('brMemory')
      this.queue.push(d)
    })
  }
  private open(id: number, x: number, y: number) {
    const t = this.target,
      width = Math.min(edge, t.width - x),
      height = Math.min(edge, t.height - y)
    this.bytes += width * height * (t.mask ? 6 : 12)
    if (this.bytes > 512 * 1024 ** 2) throw Error('brMemory')
    const original = t.read(id, x, y, width, height)
    const tile = {
      original,
      coverage: new Float32Array(width * height),
      result: { x, y, width, height, data: original.slice() },
    }
    this.tiles.set(id, tile)
    return tile
  }
  private *stamp(dab: Dab) {
    const t = this.target,
      tip = cache.get(this.s, dab.size)
    const area = intersection(extent(t.doc), {
      x: dab.x - tip.xRadius,
      y: dab.y - tip.yRadius,
      width: 2 * tip.xRadius,
      height: 2 * tip.yRadius,
    })
    if (!nonempty(area) || !this.s.flow || !this.s.opacity) return
    const quad = rect(area, area)
    const horizon = quad.map((p) => p.x * this.back[6] + p.y * this.back[7] + this.back[8])
    const local =
      Math.min(...horizon) <= 0 && Math.max(...horizon) >= 0
        ? extent(t)
        : intersection(extent(t), bounds(mapQuad(this.back, quad)))
    if (!nonempty(local)) return
    const [a, b, c, d, e, f, g, h, i] = t.matrix,
      flow = this.s.flow / 100
    const left = Math.floor(local.x),
      top = Math.floor(local.y),
      right = Math.ceil(local.x + local.width),
      bottom = Math.ceil(local.y + local.height)
    const stride = t.mask ? 1 : 4
    for (let y = top & ~255; y < bottom; y += edge)
      for (let x = left & ~255; x < right; x += edge) {
        const id = key(x, y),
          { original, result, coverage } = this.tiles.get(id) ?? this.open(id, x, y)
        const endX = Math.min(right, x + result.width),
          endY = Math.min(bottom, y + result.height)
        let modified = false
        for (let v = Math.max(top, y); v < endY; v++) {
          const k = v + 0.5,
            bx = b * k + c,
            by = e * k + f,
            bw = h * k + i
          for (let u = Math.max(left, x); u < endX; u++) {
            const j = (v - y) * result.width + u - x,
              prev = coverage[j]!
            if (prev === 1) continue
            const r = u + 0.5,
              w = g * r + bw,
              px = (a * r + bx) / w,
              py = (d * r + by) / w
            if (!(px >= 0 && py >= 0 && px < t.doc.width && py < t.doc.height)) continue
            const sample = tip.sample(px - dab.x, py - dab.y)
            if (!sample) continue
            const selection = t.selection
              ? at(t.selection, Math.floor(px), Math.floor(py)) / 255
              : 1
            if (!selection) continue
            const value = accumulate(prev, sample * flow)
            coverage[j] = value
            if (this.compose(result.data, original, j * stride, value * selection)) modified = true
          }
        }
        if (modified) {
          this.updated.set(id, result)
          this.dirty = this.dirty ? unionBounds([this.dirty, area]) : area
        }
        yield
      }
  }
  flush(ms = Infinity) {
    const end = performance.now() + ms
    do {
      if (!this.current) {
        if (this.index >= this.queue.length) {
          this.index = this.queue.length = 0
          return true
        }
        this.current = this.stamp(this.queue[this.index++]!)
      }
      if (this.current.next().done) this.current = undefined
    } while (performance.now() < end)
    return false
  }
}
