import { Chains } from '../core/layer/clipping'
import { layerDefaults, type Layer } from '../core/layer/model'
import { LayerTree, requireLayer } from '../core/layer/tree'
import type { Tab } from '../stores/workspace'
import { schema, type Adjustment } from '../engines/adjust/model'
import type { AdjustmentLayer } from '../engines/adjust/render'
import { createMask, maskBytes } from '../engines/masks/raster'
import { messages } from '../i18n'
import { publish } from './smart'

export function addAdjustments(
  t: Tab,
  items: Adjustment[],
  name?: string,
  action: 'ajCreate' | 'ajPreset' | 'ajAuto' | 'luStudio' = 'ajCreate',
  luminosity?: {
    pixels: import('../engines/selection/mask').Mask
    binding: import('../engines/luma/model').Binding
  },
) {
  const doc = t.doc,
    tree = new LayerTree(doc.layers),
    active = tree.get(doc.activeLayerId)
  const { width, height } = doc
  requireLayer(
    !t.solo &&
      !t.pending &&
      items.length &&
      (!active.parentId || tree.allowed(tree.get(active.parentId))),
    'protectedLayer',
  )
  const rows = doc.layers.slice()
  const index = rows.indexOf(new Chains(tree).chain(active).at(-1)!) + 1
  const names = new Set(rows.map((l) => l.name))
  const group: Layer | undefined =
    items.length > 1
      ? {
          ...layerDefaults(name || messages().ajLooks, width, height),
          type: 'group',
          resourceId: null,
          composition: 'passThrough',
          parentId: active.parentId,
        }
      : undefined
  const layers = items.map((item): AdjustmentLayer => {
    const adjustment = schema.parse(item)
    const prefix = messages()[`aj${item.kind}`]
    let n = 1
    while (names.has(prefix + ' ' + n)) n++
    names.add(prefix + ' ' + n)
    return {
      ...layerDefaults(prefix + ' ' + n, width, height),
      type: 'adjustment',
      resourceId: null,
      parameterVersion: 1,
      processingVersion: 1,
      adjustment,
      parentId: group?.id ?? active.parentId,
    }
  })
  const last = layers.at(-1)!,
    owner = group ?? last
  const selection = luminosity?.pixels ?? doc.marquee?.active
  if (selection) owner.pasteMask = createMask(owner, doc, 'lmShowSelection', selection)
  if (luminosity && owner.pasteMask) owner.pasteMask.luminosity = luminosity.binding
  rows.splice(index, 0, ...layers, ...(group ? [group] : []))
  requireLayer(maskBytes(rows, doc.marquee) <= 192 * 1024 ** 2, 'tooLarge')
  publish(t, action, { ...doc, layers: rows, activeLayerId: last.id }, [last.id])
  return last
}
export function editAdjustment(
  t: Tab,
  l: AdjustmentLayer,
  value: Adjustment,
  action: 'ajEdit' | 'ajPreset' | 'ajAuto' | 'ajReset' | 'ajPaste' = 'ajEdit',
) {
  const tree = new LayerTree(t.doc.layers)
  requireLayer(
    !t.solo && !t.pending && tree.get(l.id) === l && tree.allowed(l, 'effects'),
    'protectedLayer',
  )
  requireLayer(value.kind === l.adjustment.kind, 'ajInvalid')
  const adjustment = schema.parse(value)
  if (JSON.stringify(adjustment) === JSON.stringify(l.adjustment)) return
  const next = {
    ...l,
    adjustment,
    modifiedAt: Date.now(),
    contentRevision: l.contentRevision + 1,
    thumbnailRevision: l.thumbnailRevision + 1,
  }
  publish(t, action, { ...t.doc, layers: t.doc.layers.map((p) => (p === l ? next : p)) })
}
