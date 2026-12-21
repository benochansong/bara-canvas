import type { RasterDocument } from '../../core/document/model'
import type { Layer } from '../../core/layer/model'
import { requireLayer, LayerTree } from '../../core/layer/tree'
import type { Bounds } from '../../core/types/geometry'
import { siblingIndex } from '../../core/layer/clipping'
import { surface } from '../blend/renderer'
import { coverageSource, stamp } from '../render/clipping'
import { composite } from '../render/compositor'
import { layerRegions } from '../render/regions'
import {
  bounds,
  mul,
  inverse,
  homography,
  identity,
  rect,
  translate,
  scale,
  project,
  type Quad,
} from './matrix'

export const placements = ['cxFit', 'cxFill', 'cxCenter', 'cxReset'] as const
export type Placement = (typeof placements)[number]
const extents = new WeakMap<Layer, { key: string; box: Bounds }>()
export function visibleExtent(doc: RasterDocument, l: Layer) {
  const key =
    stamp(l, siblingIndex(doc.layers)) +
    JSON.stringify([doc.id, doc.width, doc.height, doc.globalLight])
  const hit = extents.get(l)
  if (hit?.key === key) return hit.box
  const area = layerRegions(doc, l).clipped
  const source = coverageSource(l)
  let left = doc.width,
    top = doc.height,
    right = -1,
    bottom = -1
  for (let y = Math.floor(area.y); y < area.y + area.height; y += 512)
    for (let x = Math.floor(area.x); x < area.x + area.width; x += 512) {
      const w = Math.min(512, Math.ceil(area.x + area.width) - x),
        h = Math.min(512, Math.ceil(area.y + area.height) - y)
      const g = surface(w, h)
      try {
        g.translate(-x, -y)
        composite(g, doc, source, { x, y, width: w, height: h })
        const data = g.getImageData(0, 0, w, h).data
        for (let i = 3; i < data.length; i += 4)
          if (data[i]) {
            const n = i >> 2,
              px = x + (n % w),
              py = y + Math.floor(n / w)
            left = Math.min(left, px)
            top = Math.min(top, py)
            right = Math.max(right, px)
            bottom = Math.max(bottom, py)
          }
        requireLayer(!g.isContextLost?.(), 'canvasError')
      } finally {
        g.canvas.width = 0
      }
    }
  requireLayer(right >= left && bottom >= top, 'noPixels')
  const box = { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
  extents.set(l, { key, box })
  return box
}
export function contentBox(doc: RasterDocument) {
  const tree = new LayerTree(doc.layers),
    l = tree.get(doc.activeLayerId)
  requireLayer(l.clip && tree.visible(tree.get(l.clip.base)), 'badClip')
  return visibleExtent(doc, tree.get(l.clip.base))
}
export function placement(q: Quad, target: Bounds, op: Placement, original?: Layer) {
  requireLayer(op !== 'cxReset' || original, 'lockedTransform')
  const next = op === 'cxReset' ? rect(original!) : q
  const reset = op === 'cxReset' ? homography(q, next) : identity
  const from = bounds(next),
    tx = target.x + target.width / 2,
    ty = target.y + target.height / 2
  const center = translate(-from.x - from.width / 2, -from.y - from.height / 2)
  let ratio = 1
  if (op === 'cxFit') ratio = Math.min(target.width / from.width, target.height / from.height)
  if (op === 'cxFill') {
    // Contain all four corners even after a rotation or a skew.
    const local = inverse(
      mul(center, homography(rect({ width: 2, height: 2 }, { x: -1, y: -1 }), q)),
    )
    const mid = project(local, { x: 0, y: 0 })
    ratio = Math.max(
      ...rect(target, target).flatMap((p) => {
        const v = project(local, { x: p.x - tx, y: p.y - ty })
        return [Math.abs(v.x - mid.x), Math.abs(v.y - mid.y)]
      }),
    )
  }
  return mul(translate(tx, ty), mul(scale(ratio), mul(center, reset)))
}
