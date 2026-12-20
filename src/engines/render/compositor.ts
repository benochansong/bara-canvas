import type { RasterDocument } from '../../core/document/model'
import type { Layer } from '../../core/layer/model'
import { isIdentity, type BlendMode } from '../../core/layer/blend'
import type { Bounds } from '../../core/types/geometry'
import { resources } from '../../services/resources'
import { intersects, layerBounds } from './regions'

export const operations: Record<BlendMode, GlobalCompositeOperation> = {
  normal: 'source-over',
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  darken: 'darken',
  lighten: 'lighten',
  difference: 'difference',
  exclusion: 'exclusion',
}
export const panelOrder = (layers: Layer[]) => [...layers].reverse()

// Document space, bottom to top. Display decorations and JPEG matte are applied afterwards.
export function composite(
  ctx: CanvasRenderingContext2D,
  doc: RasterDocument,
  single?: Layer,
  region?: Bounds,
) {
  ctx.save()
  try {
    ctx.beginPath()
    ctx.rect(0, 0, doc.width, doc.height)
    ctx.clip()
    for (const layer of single ? [single] : doc.layers) {
      if (
        (!single && !layer.visible) ||
        !layer.opacity ||
        (layer.type === 'background' && !layer.color)
      )
        continue
      if (region && !intersects(region, layerBounds(layer))) continue
      ctx.save()
      try {
        ctx.globalAlpha = layer.opacity
        ctx.globalCompositeOperation = single ? 'source-over' : operations[layer.blendMode]
        const { x, y, width, height, transform } = layer
        ctx.translate(x, y)
        if (!isIdentity(transform)) ctx.transform(...transform)
        if (layer.type === 'image')
          ctx.drawImage(resources.get(layer.resourceId), 0, 0, width, height)
        else if (layer.color) {
          ctx.fillStyle = layer.color
          ctx.fillRect(0, 0, width, height)
        }
      } finally {
        ctx.restore()
      }
    }
  } finally {
    ctx.restore()
  }
}
