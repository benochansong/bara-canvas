import type { RasterDocument } from '../../core/document/model'
import type { Layer } from '../../core/layer/model'
import type { Size } from '../../core/types/geometry'
import { resources } from '../../services/resources'
import { origin, type View } from './coordinates'

export interface Renderer {
  draw(
    canvas: HTMLCanvasElement,
    doc: RasterDocument,
    view: View,
    area: Size,
    dpr: number,
    layer?: Layer,
  ): void
}

export function context(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx || ctx.isContextLost()) throw new Error('canvas unavailable')
  return ctx
}

// The same bottom-to-top compositor powers export, previews and the viewport.
export function composite(ctx: CanvasRenderingContext2D, layers: Layer[], single?: Layer) {
  for (const layer of single ? [single] : layers) {
    if (!single && !layer.visible) continue
    ctx.globalAlpha = layer.opacity
    ctx.globalCompositeOperation = 'source-over'
    const { x, y, width, height } = layer
    if (layer.type === 'image') ctx.drawImage(resources.get(layer.resourceId), x, y, width, height)
    else if (layer.color) {
      ctx.fillStyle = layer.color
      ctx.fillRect(x, y, width, height)
    }
  }
  ctx.globalAlpha = 1
}
function checker(ctx: CanvasRenderingContext2D) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 16
  const c = context(tile)
  c.fillStyle = '#ddd'
  c.fillRect(0, 0, 16, 16)
  c.fillStyle = '#bbb'
  c.fillRect(0, 0, 8, 8)
  c.fillRect(8, 8, 8, 8)
  const pattern = ctx.createPattern(tile, 'repeat')
  if (!pattern) throw new Error('checker unavailable')
  return pattern
}
const patterns = new WeakMap<HTMLCanvasElement, CanvasPattern>()
export const canvasRenderer: Renderer = {
  draw(canvas, doc, view, area, dpr, layer) {
    const w = Math.round(area.width * dpr),
      h = Math.round(area.height * dpr)
    if (w < 1 || h < 1) return
    if (canvas.width !== w) canvas.width = w
    if (canvas.height !== h) canvas.height = h
    const ctx = context(canvas)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, area.width, area.height)
    const o = origin(doc, area, view)
    const pattern = patterns.get(canvas) ?? checker(ctx)
    patterns.set(canvas, pattern)
    ctx.save()
    try {
      // Avoid half-pixel interpolation at actual size on odd-sized viewports.
      if (Number.isInteger(view.zoom * dpr))
        ctx.translate(Math.floor(o.x * dpr) / dpr, Math.floor(o.y * dpr) / dpr)
      else ctx.translate(o.x, o.y)
      ctx.fillStyle = pattern
      ctx.fillRect(0, 0, doc.width * view.zoom, doc.height * view.zoom)
      ctx.scale(view.zoom, view.zoom)
      ctx.beginPath()
      ctx.rect(0, 0, doc.width, doc.height)
      ctx.clip()
      ctx.imageSmoothingEnabled = view.zoom < 3
      ctx.imageSmoothingQuality = 'high'
      composite(ctx, doc.layers, layer)
    } finally {
      ctx.restore()
    }
  },
}
