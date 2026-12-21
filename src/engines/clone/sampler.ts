import type { Bounds, Size } from '../../core/types/geometry'
import type { RGB } from '../blend/math'
import type { Quality } from './mapping'
import { unit } from '../blend/math'
type Pixels = Size & { data: Uint8ClampedArray }
type Tile = Pixels & { x: number; y: number }
const side = 256
const cubic = (n: number) => {
  const x = Math.abs(n)
  return x < 1 ? 1 + x * x * (1.5 * x - 2.5) : x < 2 ? 2 + x * (-4 + x * (2.5 - 0.5 * x)) : 0
}
// A loader always closes over a single immutable document revision, never over live preview tiles.
export class Snapshot {
  private tiles = new Map<number, Tile>()
  private last?: Tile
  bytes = 0
  fetched = 0
  peak = 0
  constructor(
    readonly size: Size,
    private load: (box: Bounds) => Pixels,
    private limit = 128,
  ) {}
  clear() {
    this.last = undefined
    this.tiles.clear()
    this.bytes = 0
  }
  private tile(x: number, y: number) {
    const last = this.last
    if (last && x >= last.x && y >= last.y && x < last.x + last.width && y < last.y + last.height)
      return last
    const left = x & ~255,
      top = y & ~255,
      key = top * 65536 + left
    let t = this.tiles.get(key)
    if (t) this.tiles.delete(key)
    else {
      const box = {
        x: left,
        y: top,
        width: Math.min(side, this.size.width - left),
        height: Math.min(side, this.size.height - top),
      }
      const data = this.load(box).data
      if (data.length !== box.width * box.height * 4) throw Error('clUnavailable')
      if (this.tiles.size >= this.limit) {
        const [id, old] = this.tiles.entries().next().value!
        this.bytes -= old.data.byteLength
        this.tiles.delete(id)
      }
      t = { ...box, data }
      this.bytes += data.byteLength
      this.peak = Math.max(this.peak, this.bytes)
      this.fetched++
    }
    this.tiles.set(key, t)
    this.last = t
    return t
  }
  copy(box: import('../../core/types/geometry').Bounds) {
    const { x, y, width, height } = box
    const data = new Uint8ClampedArray(width * height * 4)
    for (let u = x; u < x + width; u = (u & ~255) + side)
      for (let v = y; v < y + height; v = (v & ~255) + side) {
        const t = this.tile(u, v),
          n = 4 * Math.min(t.x + t.width - u, x + width - u)
        for (let row = v; row < Math.min(t.y + t.height, y + height); row++) {
          const j = 4 * ((row - t.y) * t.width + u - t.x)
          data.set(t.data.subarray(j, j + n), 4 * ((row - y) * width + u - x))
        }
      }
    return { ...box, data }
  }
  sample(quality: Quality) {
    const { width, height } = this.size
    const wide = quality === 'clCubic'
    return (x: number, y: number, out: RGB) => {
      if (!(x >= 0 && y >= 0 && x < width && y < height)) return 0
      const px = x - 0.5,
        py = y - 0.5,
        l = Math.floor(px),
        top = Math.floor(py)
      if (quality === 'clNearest' || (px === l && py === top)) {
        const u = Math.floor(x),
          v = Math.floor(y),
          t = this.tile(u, v),
          j = 4 * ((v - t.y) * t.width + u - t.x),
          p = t.data
        out[0] = p[j]! / 255
        out[1] = p[j + 1]! / 255
        out[2] = p[j + 2]! / 255
        return p[j + 3]! / 255
      }
      let a = 0,
        r = 0,
        g = 0,
        b = 0
      for (
        let v = Math.max(0, top - (wide ? 1 : 0));
        v <= Math.min(height - 1, top + (wide ? 2 : 1));
        v++
      ) {
        const dy = wide ? cubic(py - v) : 1 - Math.abs(py - v)
        if (!dy) continue
        for (
          let u = Math.max(0, l - (wide ? 1 : 0));
          u <= Math.min(width - 1, l + (wide ? 2 : 1));
          u++
        ) {
          const weight = dy * (wide ? cubic(px - u) : 1 - Math.abs(px - u))
          if (!weight) continue
          const t = this.tile(u, v),
            j = 4 * ((v - t.y) * t.width + u - t.x),
            p = t.data,
            w = weight * p[j + 3]!
          a += w
          r += w * p[j]!
          g += w * p[j + 1]!
          b += w * p[j + 2]!
        }
      }
      if (a <= 1e-6) return 0
      const f = 1 / (a * 255)
      out[0] = unit(r * f)
      out[1] = unit(g * f)
      out[2] = unit(b * f)
      return unit(a / 255)
    }
  }
}
