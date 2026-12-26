import type { RasterDocument } from '../../document/model'
import { LayerTree, requireLayer } from '../../layer/tree'
import { Chains } from '../../layer/clipping'
import { layerDefaults, MAX_NODES, type Layer } from '../../layer/model'
import { defaults, ramp } from '../../../engines/adjust/model'
import { createMask, maskBytes } from '../../../engines/masks/raster'
import { hex } from '../text'
import { output } from './rules'
import type { Harmony } from './model'
export type Links = Record<string, string>
function transform<T>(value: T, visit: (code: string) => string): T {
  if (!value || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((item) => transform(item, visit)) as T
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [
      k,
      typeof v === 'string' &&
      ['color', 'highlight', 'shadow'].includes(k) &&
      /^#[a-f0-9]{6}$/i.test(v)
        ? visit(v)
        : transform(v, visit),
    ]),
  ) as T
}
function mapLayers(doc: RasterDocument, selected: string[], map: (s: string) => string) {
  const tree = new LayerTree(doc.layers)
  return doc.layers.map((l): Layer => {
    if (!selected.includes(l.id) || !tree.allowed(l, 'effects') || !tree.allowed(l, 'pixels'))
      return l
    let changed = false
    function visit(v: string) {
      const next = map(v.toUpperCase())
      if (next === v.toUpperCase()) return v
      changed = true
      return next
    }
    const item = { ...l }
    if (item.type === 'background' && item.color) item.color = visit(item.color)
    if (item.style) item.style = transform(item.style, visit)
    if (item.type === 'adjustment') item.adjustment = transform(item.adjustment, visit)
    return changed
      ? {
          ...item,
          modifiedAt: Date.now(),
          contentRevision: l.contentRevision + 1,
          thumbnailRevision: l.thumbnailRevision + 1,
        }
      : l
  })
}
export function targets(doc: RasterDocument, selected: string[]) {
  const set = new Set<string>()
  mapLayers(doc, selected, (s) => {
    set.add(s)
    return s
  })
  return [...set]
}
export function recolor(
  doc: RasterDocument,
  selected: string[],
  s: Harmony,
  links: Links,
  selection = false,
): RasterDocument {
  const palette = new Map(s.colors.map((c) => [c.id, hex(output(s, c))]))
  const layers = mapLayers(doc, selected, (v) => palette.get(links[v] ?? '') ?? v)
  const next = { ...doc, layers, harmony: s }
  const bottom = layers[0]
  if (bottom?.type === 'background' && bottom.color !== doc.backgroundColor) {
    next.backgroundColor = bottom.color
    next.background = bottom.color ? 'customColor' : 'transparent'
  }
  if (selection) {
    const tree = new LayerTree(layers),
      active = tree.get(doc.activeLayerId),
      mask = doc.marquee?.active
    requireLayer(
      !!mask &&
        tree.allowed(active, 'effects') &&
        tree.allowed(active, 'pixels') &&
        layers.length < MAX_NODES,
      'protectedLayer',
    )
    const layer: Layer = {
      ...layerDefaults('Chroma · ' + s.name, doc.width, doc.height),
      parentId: active.parentId,
      type: 'adjustment',
      resourceId: null,
      parameterVersion: 1,
      processingVersion: 1,
      adjustment: { ...defaults('gradientMap'), stops: ramp(...palette.values()) },
    }
    layer.pasteMask = createMask(layer, doc, 'lmShowSelection', mask!)
    layers.splice(layers.indexOf(new Chains(tree).chain(active).at(-1)!) + 1, 0, layer)
    requireLayer(maskBytes(layers, doc.marquee) <= 192 * 1024 ** 2, 'tooLarge')
    next.activeLayerId = layer.id
  }
  return next
}
