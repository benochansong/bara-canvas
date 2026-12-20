import { clipBlocks, stamp } from './clipping'
import { applySurface, painted, paintColor } from './effects'
import { layerRegistry } from '../../core/layer/registry'
import { corners } from '../transform/matrix'
import { drawMapped } from '../transform/sampling'
import type { RasterDocument } from '../../core/document/model'
import type { Layer } from '../../core/layer/model'
import { isIdentity, type BlendMode } from '../../core/layer/blend'
import type { Bounds } from '../../core/types/geometry'
import { resources } from '../../services/resources'
import { intersects, layerBounds, layerRegions } from './regions'

export const operations: Record<BlendMode, GlobalCompositeOperation> = {
  normal: 'source-over',
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  darken: 'darken',
  lighten: 'lighten',
  difference: 'difference',
  exclusion: 'exclusion',
  colorBurn: 'color-burn',
  colorDodge: 'color-dodge',
  softLight: 'soft-light',
  hardLight: 'hard-light',
  hue: 'hue',
  saturation: 'saturation',
  color: 'color',
  luminosity: 'luminosity',
}
export const panelOrder = (layers: Layer[]) => [...layers].reverse()

export function supportsBlend(mode: BlendMode) {
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return false
  ctx.globalCompositeOperation = operations[mode]
  return ctx.globalCompositeOperation === operations[mode]
}

// Isolate group pixels in device space. Block borders use
// integer ownership so nested groups never allocate one full document per level.
export function composite(
  ctx: CanvasRenderingContext2D,
  doc: RasterDocument,
  single?: Layer,
  region?: Bounds,
) {
  const children = new Map<string | null, Layer[]>()
  if (!single || single.type === 'group')
    for (const l of doc.layers) {
      const group = children.get(l.parentId) ?? []
      group.push(l)
      children.set(l.parentId, group)
    }
  function drawList(out: CanvasRenderingContext2D, list: Layer[]) {
    for (let i = 0; i < list.length; i++) {
      const base = list[i]!
      if (base.clip) throw Error('badClip')
      const items: Layer[] = []
      while (list[i + 1]?.clip?.base === base.id) items.push(list[++i]!)
      if (!items.length && !base.clipView) {
        draw(out, base)
        continue
      }
      if (base.composition === 'passThrough' || items.some((l) => l.composition === 'passThrough'))
        throw Error('badClip')
      const area = base.type === 'group' ? layerRegions(doc, base).transform : layerBounds(base)
      if (region && base.clipView !== 'alphaPreview' && !intersects(region, area)) continue
      clipBlocks(
        out,
        base,
        items,
        doc.id + stamp(base, children) + JSON.stringify(region),
        operations[base.blendMode],
        draw,
        area,
      )
    }
  }
  function draw(out: CanvasRenderingContext2D, l: Layer) {
    if ((l !== single && !l.visible) || !l.opacity || !l.fillOpacity) return
    if (region && l.type !== 'group' && !intersects(region, layerBounds(l))) return
    out.save()
    try {
      out.globalAlpha = l.opacity * l.fillOpacity
      const kind = layerRegistry[l.type].render(l)
      if (kind === 'empty') return
      const op = l === single ? 'source-over' : operations[l.blendMode]
      out.globalCompositeOperation = op
      if (out.globalCompositeOperation !== op) throw new Error('unsupportedFeature')
      if (kind === 'children') {
        const list = children.get(l.id)
        if (!list) return
        if (l.composition === 'passThrough') {
          drawList(out, list)
          return
        }
        const transform = out.getTransform()
        out.resetTransform()
        for (let y = 0; y < out.canvas.height; y += 1024)
          for (let x = 0; x < out.canvas.width; x += 1024) {
            const w = Math.min(1024, out.canvas.width - x),
              h = Math.min(1024, out.canvas.height - y)
            const temp = document.createElement('canvas')
            try {
              temp.width = w
              temp.height = h
              const inner = temp.getContext('2d')
              if (!inner) throw new Error('canvasError')
              inner.imageSmoothingEnabled = out.imageSmoothingEnabled
              inner.imageSmoothingQuality = out.imageSmoothingQuality
              inner.translate(-x, -y)
              inner.transform(
                transform.a,
                transform.b,
                transform.c,
                transform.d,
                transform.e,
                transform.f,
              )
              drawList(inner, list)
              applySurface(inner, l.effects)
              if (inner.isContextLost?.()) throw new Error('canvasError')
              out.drawImage(temp, x, y)
            } finally {
              temp.width = temp.height = 0
            }
          }
      } else {
        if (l.resourceId && (l.projection || l.interpolation === 'bilinear')) {
          drawMapped(out, l, painted(resources.get(l.resourceId), l))
          return
        }
        if (l.interpolation === 'nearest') out.imageSmoothingEnabled = false
        if (l.interpolation === 'highQuality') {
          out.imageSmoothingEnabled = true
          out.imageSmoothingQuality = 'high'
        }
        if (l.type === 'background' && l.color && l.projection) {
          out.beginPath()
          for (const p of corners(l)) out.lineTo(p.x, p.y)
          out.closePath()
          out.fillStyle = paintColor(l.color, l.effects)
          out.fill()
          return
        }
        out.translate(l.x, l.y)
        if (!isIdentity(l.transform)) out.transform(...l.transform)
        if (l.resourceId)
          out.drawImage(painted(resources.get(l.resourceId), l), 0, 0, l.width, l.height)
        else if (l.type === 'background' && l.color) {
          out.fillStyle = paintColor(l.color, l.effects)
          out.fillRect(0, 0, l.width, l.height)
        }
      }
    } finally {
      out.restore()
    }
  }
  ctx.save()
  try {
    ctx.beginPath()
    ctx.rect(0, 0, doc.width, doc.height)
    ctx.clip()
    if (single) draw(ctx, single)
    else drawList(ctx, children.get(null) ?? [])
  } finally {
    ctx.restore()
  }
}
