import { applyStack, sourceKey, identity, clearFilters } from '../filters/cache'
import { filterSurface } from '../smart/filters'
import { activeEffects, compileEffects, type Effect } from '../../core/layer/effects'
import type { Layer } from '../../core/layer/model'
import { forgetSource } from '../transform/sampling'
type Item = {
  source: ImageBitmap | HTMLCanvasElement
  canvas: HTMLCanvasElement
  key: string
  size: number
}
const cache = new Set<Item>()
export const effectStats = { bytes: 0, hits: 0, renders: 0, lastMs: 0, peak: 0 }
export function releaseEffects(source?: ImageBitmap | HTMLCanvasElement) {
  if (!source) clearFilters()
  for (const item of cache) if (!source || item.source === source) evict(item)
}
function evict(item: Item) {
  forgetSource(item.canvas)
  item.canvas.width = item.canvas.height = 0
  effectStats.bytes -= item.size
  cache.delete(item)
}
export function applySurface(ctx: CanvasRenderingContext2D, stack?: Effect[]) {
  if (!stack || !activeEffects(stack).length) return
  const fn = compileEffects(stack)
  const { width, height } = ctx.canvas
  const lines = Math.max(1, Math.floor(1048576 / width))
  for (let y = 0; y < height; y += lines) {
    const pixels = ctx.getImageData(0, y, width, Math.min(height - y, lines))
    fn(pixels.data)
    ctx.putImageData(pixels, 0, y)
  }
}
export function paintColor(color: string, stack?: Effect[]) {
  if (!stack || !activeEffects(stack).length) return color
  const rgb = new Uint8ClampedArray(
    [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)).concat(255),
  )
  compileEffects(stack)(rgb)
  return 'rgb(' + rgb.slice(0, 3).join(',') + ')'
}
export function painted(source: ImageBitmap | HTMLCanvasElement, l: Layer, stabilize = false) {
  const stack = activeEffects(l.effects)
  const filters = l.smart?.filters.filter((f) => f.enabled && f.opacity)
  if (
    !stack.length &&
    !filters?.length &&
    !l.filterStack?.enabled &&
    (!stabilize || source.width * source.height > 24 * 1024 ** 2)
  )
    return source
  const key = [
    stabilize,
    JSON.stringify(filters),
    identity(l.filterStack),
    l.contentRevision,
    ...stack.map((e) => e.type + e.amount),
  ].join('/')
  for (const item of cache)
    if (item.source === source && item.key === key) {
      cache.delete(item)
      cache.add(item)
      effectStats.hits++
      return item.canvas
    }
  const now = performance.now(),
    size = source.width * source.height * 4
  for (const item of cache) {
    if (cache.size < 64 && effectStats.bytes + size <= 96 * 1024 ** 2) break
    evict(item)
  }
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw Error('canvasError')
    // Drawing an accelerated bitmap can promote the destination to a GPU surface,
    // changing its rounding and sampling. Copy straight pixels in bounded strips.
    if (stabilize) {
      const c = document.createElement('canvas')
      c.width = source.width
      c.height = Math.min(source.height, Math.max(1, Math.floor(1048576 / source.width)))
      try {
        const reader = c.getContext('2d', { willReadFrequently: true })
        if (!reader) throw Error('canvasError')
        reader.globalCompositeOperation = 'copy'
        for (let y = 0; y < source.height; y += c.height) {
          reader.drawImage(source, 0, -y)
          ctx.putImageData(
            reader.getImageData(0, 0, c.width, Math.min(c.height, source.height - y)),
            0,
            y,
          )
          if (reader.isContextLost?.()) throw Error('canvasError')
        }
      } finally {
        c.width = 0
      }
    } else ctx.drawImage(source, 0, 0)
    if (filters?.length) filterSurface(ctx, filters)
    applyStack(ctx, sourceKey(l), l.filterStack)
    applySurface(ctx, stack)
    if (ctx.isContextLost?.()) throw Error('canvasError')
    cache.add({ source, canvas, size, key })
    effectStats.renders++
    effectStats.bytes += size
    effectStats.peak = Math.max(effectStats.peak, effectStats.bytes)
    effectStats.lastMs = performance.now() - now
    return canvas
  } catch (e) {
    canvas.width = canvas.height = 0
    throw e
  }
}
