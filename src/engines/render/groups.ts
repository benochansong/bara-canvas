import type { RasterDocument } from '../../core/document/model'
import type { Layer } from '../../core/layer/model'
import { requireLayer } from '../../core/layer/tree'
import { applyMask, inDocument } from '../clipboard/mask'
import { applyVector } from '../vector/raster'
import { surface } from '../blend/renderer'
import { applySurface } from './effects'

type Context = CanvasRenderingContext2D
const cache = new Map<string, HTMLCanvasElement>()
export const groupStats = { bytes: 0, hits: 0, misses: 0, passTiles: 0 }
export function releaseGroups() {
  for (const tile of cache.values()) tile.width = 0
  cache.clear()
  groupStats.bytes = 0
}
function store(key: string, tile: HTMLCanvasElement) {
  const bytes = tile.width * tile.height * 4
  for (const [k, v] of cache) {
    if (groupStats.bytes + bytes <= 24 * 1024 ** 2 && cache.size < 96) break
    groupStats.bytes -= v.width * v.height * 4
    cache.delete(k)
    v.width = 0
  }
  groupStats.bytes += bytes
  cache.set(key, tile)
}

// Canvas readback is straight RGBA. Interpolate in premultiplied space,
// returning the exact original endpoints, including translucent backdrops.
export function interpolateGroup(
  before: Uint8ClampedArray,
  after: Uint8ClampedArray,
  weight: number,
  mask?: Uint8ClampedArray,
) {
  for (let i = 3; i < after.length; i += 4) {
    const t = mask ? (weight * mask[i]!) / 255 : weight
    if (t === 1) continue
    if (t === 0) {
      for (let j = i - 3; j <= i; j++) after[j] = before[j]!
      continue
    }
    const a = before[i]! * (1 - t),
      b = after[i]! * t,
      alpha = a + b
    for (let j = i - 3; j < i; j++) after[j] = alpha ? (a * before[j]! + b * after[j]!) / alpha : 0
    after[i] = alpha
  }
}
export function groupBlocks(
  out: Context,
  doc: RasterDocument,
  l: Layer,
  key: string | undefined,
  draw: (g: Context) => void,
) {
  const pass = l.composition === 'passThrough',
    weight = l.opacity * l.fillOpacity
  const raster = l.pasteMask?.enabled === false ? undefined : l.pasteMask,
    vector = l.vectorMask?.enabled
  if (pass && weight === 1 && !raster && !vector) {
    draw(out)
    return
  }
  function limit(g: Context) {
    if (vector) applyVector(g, l, doc)
    else if (raster) applyMask(g, inDocument(l, raster))
  }
  const m = out.getTransform()
  const prefix =
    !pass && key
      ? JSON.stringify([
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
      : undefined
  out.resetTransform()
  for (let y = 0; y < out.canvas.height; y += 512)
    for (let x = 0; x < out.canvas.width; x += 512) {
      const w = Math.min(512, out.canvas.width - x),
        h = Math.min(512, out.canvas.height - y)
      const id = prefix && prefix + '/' + [x, y, w, h].join('/')
      const saved = id ? cache.get(id) : undefined
      if (id && saved) {
        groupStats.hits++
        cache.delete(id)
        cache.set(id, saved)
        out.drawImage(saved, x, y)
        continue
      }
      const g = surface(w, h)
      let retained = false
      try {
        g.imageSmoothingEnabled = out.imageSmoothingEnabled
        g.imageSmoothingQuality = out.imageSmoothingQuality
        g.setTransform(m.a, m.b, m.c, m.d, m.e - x, m.f - y)
        const before = pass ? out.getImageData(x, y, w, h) : undefined
        if (before) g.putImageData(before, 0, 0)
        draw(g)
        requireLayer(!g.isContextLost?.(), 'canvasError')
        if (before) {
          groupStats.passTiles++
          const after = g.getImageData(0, 0, w, h)
          let mask: Uint8ClampedArray | undefined
          if (vector || raster) {
            g.save()
            g.resetTransform()
            g.fillStyle = '#ffffff'
            g.fillRect(0, 0, w, h)
            g.restore()
            limit(g)
            mask = g.getImageData(0, 0, w, h).data
          }
          interpolateGroup(before.data, after.data, weight, mask)
          g.putImageData(after, 0, 0)
          // putImageData ignores the caller's document/viewport clip.
          out.save()
          out.beginPath()
          out.rect(x, y, w, h)
          out.clip()
          out.globalAlpha = 1
          out.globalCompositeOperation = 'copy'
          out.drawImage(g.canvas, x, y)
          out.restore()
        } else {
          limit(g)
          applySurface(g, l.effects)
          requireLayer(!g.isContextLost?.(), 'canvasError')
          out.drawImage(g.canvas, x, y)
          if (id) {
            groupStats.misses++
            store(id, g.canvas)
            retained = true
          }
        }
      } finally {
        if (!retained) g.canvas.width = 0
      }
    }
}
