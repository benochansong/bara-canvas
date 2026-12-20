type PixelSource = ImageBitmap | HTMLCanvasElement
import type { Layer } from '../../core/layer/model'
import { bounds, inverse, mapQuad, matrix, mul, rect, type Matrix } from './matrix'

const side = 256
type Tile = { source: PixelSource; data: Uint8ClampedArray }
const tiles = new Map<string, Tile>()
const keys = new WeakMap<PixelSource, number>()
let id = 0
const levels = new Set<{ image: PixelSource; canvas: HTMLCanvasElement; bytes: number }>()
export let pyramidBytes = 0
function drop(level: typeof levels extends Set<infer V> ? V : never) {
  levels.delete(level)
  pyramidBytes -= level.bytes
  forgetSource(level.canvas)
  level.canvas.width = 0
}
export function reduced(image: PixelSource, ratio: number, l: Layer) {
  if (!l.smart || l.interpolation === 'nearest' || ratio > 0.5 || ratio <= 0) return image
  const k = 2 ** Math.floor(Math.log2(1 / ratio))
  const w = Math.max(1, Math.ceil(image.width / k)),
    h = Math.max(1, Math.ceil(image.height / k)),
    bytes = w * h * 4
  if (bytes > 48 * 1024 ** 2) return image
  for (const v of levels)
    if (v.image === image && v.canvas.width === w && v.canvas.height === h) {
      levels.delete(v)
      levels.add(v)
      return v.canvas
    }
  for (const v of levels) {
    if (pyramidBytes + bytes <= 48 * 1024 ** 2 && levels.size < 48) break
    drop(v)
  }
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return image
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, w, h)
  if (ctx.isContextLost?.()) return image
  levels.add({ image, canvas, bytes })
  pyramidBytes += bytes
  return canvas
}
export function forgetSource(image: PixelSource) {
  for (const v of levels) if (v.image === image) drop(v)
  for (const [key, tile] of tiles) if (tile.source === image) tiles.delete(key)
}
export function clearSamples() {
  for (const level of levels) drop(level)
  tiles.clear()
}
export const samplingStats = () => ({
  sourceBytes: tiles.size * side * side * 4,
  blockBytes: side * side * 8,
})
export function sampler(source: PixelSource) {
  if (!keys.has(source)) keys.set(source, ++id)
  const prefix = keys.get(source) + '/'
  let last = -1,
    pixels: Uint8ClampedArray
  const width = source.width,
    height = source.height
  function load(index: number, x: number, y: number) {
    const key = prefix + index
    let tile = tiles.get(key)
    if (!tile) {
      const c = document.createElement('canvas')
      c.width = c.height = side
      const ctx = c.getContext('2d', { willReadFrequently: true })
      if (!ctx) throw Error('canvasError')
      ctx.drawImage(source, x, y, side, side, 0, 0, side, side)
      const data = ctx.getImageData(0, 0, side, side).data
      if (ctx.isContextLost?.()) throw Error('canvasError')
      c.width = 0
      if (tiles.size >= 64) tiles.delete(tiles.keys().next().value!)
      tile = { source, data }
    }
    tiles.delete(key)
    tiles.set(key, tile)
    pixels = tile.data
    last = index
  }
  function offset(x: number, y: number) {
    const index = (y >> 8) * 256 + (x >> 8)
    if (index !== last) load(index, x & ~255, y & ~255)
    return ((y & 255) * 256 + (x & 255)) * 4
  }
  let r = 0,
    g = 0,
    b = 0,
    a = 0
  function sample(x: number, y: number, weight: number) {
    const i = offset(Math.max(0, Math.min(width - 1, x)), Math.max(0, Math.min(height - 1, y)))
    const alpha = weight * pixels[i + 3]!
    a += alpha
    r += alpha * pixels[i]!
    g += alpha * pixels[i + 1]!
    b += alpha * pixels[i + 2]!
  }
  function cubic(x: number) {
    const t = Math.abs(x)
    return t <= 1 ? 1 + t * t * (1.5 * t - 2.5) : t < 2 ? 2 + t * (-4 + t * (2.5 - 0.5 * t)) : 0
  }
  return {
    alpha(x: number, y: number) {
      const i = offset(Math.floor(x), Math.floor(y))
      return pixels[i + 3]!
    },
    write(
      data: Uint8ClampedArray,
      index: number,
      x: number,
      y: number,
      quality: Layer['interpolation'],
    ) {
      if (!(x >= 0 && y >= 0 && x < width && y < height)) return
      if (quality === 'nearest') {
        const i = offset(Math.floor(x), Math.floor(y))
        for (let j = 0; j < 4; j++) data[index + j] = pixels[i + j]!
        return
      }
      x -= 0.5
      y -= 0.5
      const i = Math.floor(x),
        j = Math.floor(y),
        u = x - i,
        v = y - j
      r = g = b = a = 0
      if (quality === 'highQuality') {
        for (let row = -1; row <= 2; row++)
          for (let col = -1; col <= 2; col++)
            sample(i + col, j + row, cubic(row - v) * cubic(col - u))
      } else {
        sample(i, j, (1 - u) * (1 - v))
        sample(i + 1, j, u * (1 - v))
        sample(i, j + 1, (1 - u) * v)
        sample(i + 1, j + 1, u * v)
      }
      if (a > 0) {
        data[index] = r / a
        data[index + 1] = g / a
        data[index + 2] = b / a
        data[index + 3] = a
      }
    },
  }
}
// Project pixel centers in bounded device-space blocks, then apply the parent's blend and clip.
export function drawMapped(out: CanvasRenderingContext2D, l: Layer, image: PixelSource) {
  const { a, b, c, d, e, f } = out.getTransform()
  const view: Matrix = [a, c, e, b, d, f, 0, 0, 1],
    m = mul(view, matrix(l)),
    inv = inverse(m)
  const box = bounds(mapQuad(m, rect(l)))
  const left = Math.max(0, Math.floor(box.x)),
    right = Math.min(out.canvas.width, Math.ceil(box.x + box.width))
  const top = Math.max(0, Math.floor(box.y)),
    bottom = Math.min(out.canvas.height, Math.ceil(box.y + box.height))
  if (left >= right || top >= bottom) return
  const buffer = document.createElement('canvas')
  buffer.width = buffer.height = side
  const ctx = buffer.getContext('2d')
  if (!ctx) throw Error('canvasError')
  image = reduced(image, Math.max(box.width / l.width, box.height / l.height), l)
  const source = sampler(image),
    sx = image.width / l.width,
    sy = image.height / l.height
  out.resetTransform()
  for (let y = top; y < bottom; y += side)
    for (let x = left; x < right; x += side) {
      const w = Math.min(side, right - x),
        h = Math.min(side, bottom - y)
      const block = ctx.createImageData(w, h)
      let i = 0
      for (let j = 0; j < h; j++) {
        const v = y + j + 0.5
        for (let k = 0; k < w; k++, i += 4) {
          const u = x + k + 0.5,
            t = inv[6] * u + inv[7] * v + inv[8]
          if (Math.abs(t) < 1e-12) continue
          source.write(
            block.data,
            i,
            (sx * (inv[0] * u + inv[1] * v + inv[2])) / t,
            (sy * (inv[3] * u + inv[4] * v + inv[5])) / t,
            l.interpolation,
          )
        }
      }
      ctx.putImageData(block, 0, 0)
      out.drawImage(buffer, 0, 0, w, h, x, y, w, h)
    }
  buffer.width = 0
}
