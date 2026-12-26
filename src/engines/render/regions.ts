import { extent } from '../local/model'
import { overflow } from '../styles/model'
import { LayerTree } from '../../core/layer/tree'
import { Dependencies } from '../../core/layer/dependencies'
import { bounds as envelope, corners } from '../transform/matrix'
import type { Bounds, Size } from '../../core/types/geometry'
import type { Layer } from '../../core/layer/model'
import type { RasterDocument } from '../../core/document/model'
import type { Damage } from './types'

export function bounds(size: Size): Bounds {
  return { x: 0, y: 0, width: size.width, height: size.height }
}
export function intersection(a: Bounds, b: Bounds): Bounds {
  const x = Math.max(a.x, b.x),
    y = Math.max(a.y, b.y)
  return {
    x,
    y,
    width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x),
    height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y),
  }
}
export const nonempty = (r: Bounds) => r.width > 0 && r.height > 0
export const intersects = (a: Bounds, b: Bounds) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
export function expand(b: Bounds, n: number): Bounds {
  return { x: b.x - n, y: b.y - n, width: b.width + 2 * n, height: b.height + 2 * n }
}
export function layerBounds(l: Layer): Bounds {
  if (l.projection) return envelope(corners(l))
  const [a, b, c, d, e, f] = l.transform
  const w = a * l.width,
    h = c * l.height,
    u = b * l.width,
    v = d * l.height
  return {
    x: l.x + e + Math.min(0, w) + Math.min(0, h),
    y: l.y + f + Math.min(0, u) + Math.min(0, v),
    width: Math.abs(w) + Math.abs(h),
    height: Math.abs(u) + Math.abs(v),
  }
}
function samePaint(a: Layer, b: Layer) {
  return (
    a === b ||
    (a.id === b.id &&
      a.type === b.type &&
      a.parentId === b.parentId &&
      a.contentRevision === b.contentRevision &&
      a.resourceId === b.resourceId &&
      a.clip?.base === b.clip?.base &&
      a.clipView === b.clipView &&
      a.opacity === b.opacity &&
      a.fillOpacity === b.fillOpacity &&
      a.composition === b.composition &&
      a.smart === b.smart &&
      a.filterStack === b.filterStack &&
      (a.type !== 'adjustment' ||
        (b.type === 'adjustment' && a.adjustment === b.adjustment && a.compare === b.compare)) &&
      a.localFilter === b.localFilter &&
      a.retouch === b.retouch &&
      a.vectorMask === b.vectorMask &&
      a.pasteMask === b.pasteMask &&
      a.style === b.style &&
      a.effects === b.effects &&
      a.blendMode === b.blendMode &&
      a.blending === b.blending &&
      a.blendView === b.blendView &&
      a.x === b.x &&
      a.y === b.y &&
      a.width === b.width &&
      a.height === b.height &&
      a.projection?.[0] === b.projection?.[0] &&
      a.projection?.[1] === b.projection?.[1] &&
      a.interpolation === b.interpolation &&
      a.transform.every((v, i) => v === b.transform[i]) &&
      (a.type !== 'background' || (b.type === 'background' && a.color === b.color)))
  )
}
const history = new WeakMap<Layer, { source: WeakRef<Layer>; area: Bounds }>()
export function markPaint(layer: Layer, next: Layer, area: Bounds) {
  if (layer.projection || layer.style || layer.effects?.length || layer.type === 'group') return
  const [a, b, c, d] = layer.transform
  const pad = 4 * Math.max(1, Math.abs(a) + Math.abs(c), Math.abs(b) + Math.abs(d))
  history.set(next, {
    source: new WeakRef(layer),
    area: expand(area, pad + 3 * Math.ceil(next.pasteMask?.feather ?? 0)),
  })
}
function paintArea(a: Layer, b: Layer) {
  const p = history.get(a),
    q = history.get(b)
  if (p?.source.deref() === b) return p.area
  if (q?.source.deref() === a) return q.area
  if (p && q && p.source.deref() && p.source.deref() === q.source.deref())
    return unionBounds([p.area, q.area])
}
export function documentDamage(
  previous: RasterDocument | undefined,
  doc: RasterDocument,
): Damage | null {
  if (
    !previous ||
    previous.chroma !== doc.chroma ||
    previous.globalLight !== doc.globalLight ||
    previous.id !== doc.id ||
    previous.width !== doc.width ||
    previous.height !== doc.height
  )
    return { kind: 'document' }
  if (previous.layers === doc.layers) return null
  if ([...previous.layers, ...doc.layers].some((l) => l.type === 'group' && l.style))
    return { kind: 'document' }
  if ([...previous.layers, ...doc.layers].some((l) => l.clipView || l.blendView))
    return { kind: 'document' }
  const rects: Bounds[] = [],
    layers = new Set<string>()
  const max = Math.max(previous.layers.length, doc.layers.length)
  for (let i = 0; i < max; i++) {
    const a = previous.layers[i],
      b = doc.layers[i]
    if (a && b && samePaint(a, b) && a.visible === b.visible) continue
    const area = a && b && paintArea(a, b)
    if (area) {
      rects.push(intersection(bounds(doc), area))
      layers.add(a!.id)
      continue
    }
    for (const layer of [a, b]) {
      if (!layer?.visible) continue
      if (layer.type === 'group' && layer.style) return { kind: 'document' }
      const frame = layer === a ? previous : doc
      const base = layer.clip && frame.layers.find((n) => n.id === layer.clip!.base)
      const limit = base && !base.style ? layerRegions(frame, base).clipped : bounds(doc)
      const rect = intersection(
        limit,
        layer.type === 'group'
          ? layerRegions(frame, layer).visual
          : expand(layerBounds(layer), overflow(layer.style)),
      )
      if (!Object.values(rect).every(Number.isFinite)) return { kind: 'document' }
      if (nonempty(rect)) {
        rects.push(rect)
        layers.add(layer.id)
      }
    }
  }
  if (rects.length && doc.layers.some((l) => l.parentId || l.clip)) {
    const graph = new Dependencies(new LayerTree(doc.layers))
    for (const id of [...layers]) for (const dep of graph.invalidate(id)) layers.add(dep)
  }
  const pad = doc.layers.reduce(
    (r, l) => (l.visible && l.localFilter ? r + extent(l.localFilter.settings) : r),
    0,
  )
  if (pad)
    for (let i = 0; i < rects.length; i++)
      rects[i] = intersection(bounds(doc), expand(rects[i]!, pad))
  return rects.length ? { kind: 'region', rects, layers: [...layers] } : null
}
export function sameThumbnail(a: Layer, b: Layer) {
  return samePaint(a, b)
}
export function covers(rect: Bounds, area: Bounds) {
  return (
    rect.x <= area.x &&
    rect.y <= area.y &&
    rect.x + rect.width >= area.x + area.width &&
    rect.y + rect.height >= area.y + area.height
  )
}

export function unionBounds(list: Bounds[]): Bounds {
  const boxes = list.filter(nonempty)
  if (!boxes.length) return { x: 0, y: 0, width: 0, height: 0 }
  const x = Math.min(...boxes.map((b) => b.x)),
    y = Math.min(...boxes.map((b) => b.y))
  return {
    x,
    y,
    width: Math.max(...boxes.map((b) => b.x + b.width)) - x,
    height: Math.max(...boxes.map((b) => b.y + b.height)) - y,
  }
}
export function layerRegions(
  doc: RasterDocument,
  l: Layer,
  content = bounds(l),
  halo = 0,
  old?: Bounds,
) {
  const descendants = l.type === 'group' ? new LayerTree(doc.layers).branch(l) : undefined
  const group = descendants
    ? unionBounds(descendants.filter((v) => v.type !== 'group').map(layerBounds))
    : undefined
  const transform = group ?? layerBounds(l)
  // A child stroke may contribute pixels to a group used as a clipping base.
  const childMargin =
    descendants?.reduce((n, v) => (v === l ? n : Math.max(n, overflow(v.style))), 0) ?? 0
  const visual = nonempty(transform)
    ? expand(transform, halo + overflow(l.style) + childMargin)
    : transform
  return {
    source: bounds(l),
    local: bounds(l),
    content,
    transform,
    visual,
    group,
    clipped: intersection(visual, bounds(doc)),
    dirty: old ? unionBounds([old, visual]) : visual,
  }
}
