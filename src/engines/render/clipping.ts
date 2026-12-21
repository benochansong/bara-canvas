import type { Layer } from '../../core/layer/model'
import type { Bounds } from '../../core/types/geometry'
import { requireLayer } from '../../core/layer/tree'
import { releaseGroups } from './groups'
// All renderable layer types supply their unstyled, masked content via paint.
// A pass-through base must measure its own shape on transparent black.
export function coverageSource(base: Layer): Layer {
  return {
    ...base,
    clipView: undefined,
    clip: undefined,
    style: undefined,
    blending: undefined,
    blendView: undefined,
    blendMode: 'normal',
    opacity: 1,
    fillOpacity: 1,
    composition: base.type === 'group' ? 'isolated' : undefined,
  }
}
type Context = CanvasRenderingContext2D
type Tile = { mask: HTMLCanvasElement; bytes: number; empty: boolean }
const cache = new Map<string, Tile>(),
  ids = new WeakMap<Layer, number>()
let token = 0
export const clipStats = {
  hits: 0,
  misses: 0,
  bytes: 0,
  count: 0,
  lastMs: 0,
  alphaMs: 0,
  tiles: 0,
  skipped: 0,
  peak: 0,
}
const limit = 32 * 1024 ** 2
function free(tile: Tile) {
  tile.mask.width = tile.mask.height = 0
}
export function releaseClips() {
  releaseGroups()
  cache.forEach(free)
  cache.clear()
  clipStats.bytes = clipStats.count = 0
}
function retain(key: string, tile: Tile) {
  if (cache.has(key)) {
    free(tile)
    return
  }
  for (const [k, v] of cache) {
    if (clipStats.bytes + tile.bytes <= limit && cache.size < 128) break
    free(v)
    cache.delete(k)
    clipStats.bytes -= v.bytes
  }
  cache.set(key, tile)
  clipStats.bytes += tile.bytes
  clipStats.count = cache.size
  clipStats.peak = Math.max(clipStats.peak, clipStats.bytes)
}
function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })
  requireLayer(ctx, 'canvasError')
  return ctx
}
function identity(l: Layer) {
  if (!ids.has(l)) ids.set(l, ++token)
  return ids.get(l)!
}
export function stamp(base: Layer, children: Map<string | null, Layer[]>): string {
  return (
    identity(base) +
    '[' +
    (children.get(base.id) ?? []).map((l) => stamp(l, children)).join(',') +
    ']'
  )
}
type Paint = (ctx: Context, l: Layer) => void
function place(ctx: Context, m: DOMMatrix, x: number, y: number, outer: Context) {
  ctx.setTransform(m.a, m.b, m.c, m.d, m.e - x, m.f - y)
  ctx.imageSmoothingEnabled = outer.imageSmoothingEnabled
  ctx.imageSmoothingQuality = outer.imageSmoothingQuality
}
export function clipBlocks(
  out: Context,
  base: Layer,
  items: Layer[],
  key: string,
  operation: GlobalCompositeOperation,
  paint: Paint,
  area: Bounds,
  splitX = area.x + area.width / 2,
) {
  const view = base.clipView
  if (
    !base.visible ||
    (!base.opacity && view !== 'alphaPreview') ||
    (!base.fillOpacity && view !== 'alphaPreview')
  )
    return
  const start = performance.now(),
    m = out.getTransform()
  const tag = JSON.stringify([
    key,
    m.a,
    m.b,
    m.c,
    m.d,
    m.e,
    m.f,
    out.imageSmoothingEnabled,
    out.imageSmoothingQuality,
  ])
  out.save()
  try {
    out.resetTransform()
    out.globalCompositeOperation = view ? 'source-over' : operation
    requireLayer(view || out.globalCompositeOperation === operation, 'unsupportedFeature')
    const alpha = base.opacity * base.fillOpacity
    const limitX = out.canvas.width,
      limitY = out.canvas.height
    for (let y = 0; y < limitY; y += 512)
      for (let x = 0; x < limitX; x += 512) {
        const w = Math.min(512, limitX - x),
          h = Math.min(512, limitY - y),
          id = tag + '/' + [x, y, w, h].join('/')
        let tile = cache.get(id)
        // A nested draw can evict other tiles. Lease this one until its last use.
        if (tile) {
          cache.delete(id)
          clipStats.bytes -= tile.bytes
          clipStats.hits++
        } else {
          const ts = performance.now(),
            mask = canvas(w, h)
          try {
            place(mask, m, x, y, out)
            paint(mask, coverageSource(base))
            const data = mask.getImageData(0, 0, w, h).data
            let empty = true
            for (let i = 3; i < data.length; i += 4)
              if (data[i]) {
                empty = false
                break
              }
            requireLayer(!mask.isContextLost?.(), 'canvasError')
            tile = { mask: mask.canvas, empty, bytes: w * h * 4 }
            clipStats.misses++
            clipStats.alphaMs = performance.now() - ts
          } catch (e) {
            mask.canvas.width = 0
            throw e
          }
        }
        let work: Context | undefined
        try {
          if (
            tile.empty &&
            view !== 'alphaPreview' &&
            view !== 'cxOutside' &&
            view !== 'cxCompare'
          ) {
            clipStats.skipped++
            continue
          }
          clipStats.tiles++
          work = canvas(w, h)
          if (view === 'alphaPreview') {
            work.drawImage(tile.mask, 0, 0)
            work.globalCompositeOperation = 'source-in'
            work.fillStyle = 'white'
            work.fillRect(0, 0, w, h)
            work.globalAlpha = 1
            work.globalCompositeOperation = 'destination-over'
            work.fillStyle = 'black'
            work.fillRect(0, 0, w, h)
            out.globalAlpha = 1
          } else {
            if (view !== 'clippedResult') {
              // Remove coverage from the color accumulator. All blend modes now see an opaque backdrop.
              const pixels = tile.mask.getContext('2d')!.getImageData(0, 0, w, h)
              for (let i = 3; i < pixels.data.length; i += 4) pixels.data[i] = 255
              work.putImageData(pixels, 0, 0)
            }
            place(work, m, x, y, out)
            for (const item of items) if (item.visible) paint(work, item)
            work.resetTransform()
            work.globalCompositeOperation = 'destination-in'
            work.globalAlpha = 1
            work.drawImage(tile.mask, 0, 0)
            if (view === 'cxOverlay') {
              work.globalCompositeOperation = 'source-atop'
              work.fillStyle = 'rgba(13,212,255,.5)'
              work.fillRect(0, 0, w, h)
            }
            if (view === 'cxOutside' || view === 'cxCompare') {
              const before = canvas(w, h)
              try {
                if (view === 'cxCompare') before.drawImage(tile.mask, 0, 0)
                place(before, m, x, y, out)
                for (const item of items) if (item.visible) paint(before, item)
                work.save()
                if (view === 'cxCompare') {
                  work.beginPath()
                  work.rect(0, 0, Math.max(0, Math.round(m.a * splitX + m.e) - x), h)
                  work.clip()
                  work.globalCompositeOperation = 'copy'
                } else {
                  work.globalCompositeOperation = 'destination-over'
                  work.globalAlpha = 0.32
                }
                work.drawImage(before.canvas, 0, 0)
                work.restore()
              } finally {
                before.canvas.width = 0
              }
            }
            out.globalAlpha = alpha
          }
          requireLayer(!work.isContextLost?.(), 'canvasError')
          out.drawImage(work.canvas, x, y)
        } finally {
          if (work) work.canvas.width = work.canvas.height = 0
          retain(id, tile)
        }
      }
    if (view === 'baseBounds') {
      const b = area
      out.setTransform(m)
      out.globalAlpha = 1
      out.strokeStyle = '#5fd5ff'
      out.lineWidth = 1 / Math.max(0.001, Math.hypot(m.a, m.b))
      out.setLineDash([4 * out.lineWidth, 3 * out.lineWidth])
      out.strokeRect(b.x, b.y, b.width, b.height)
    }
  } finally {
    out.restore()
    clipStats.lastMs = performance.now() - start
  }
}
