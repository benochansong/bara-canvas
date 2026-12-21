import { plan } from '../core/layer/operations'
import { LayerTree } from '../core/layer/tree'
import type { Tab } from '../stores/workspace'
import { layer } from './layerMask'

// Editing a copy must preserve the appearance outside the stroke, including partial alpha.
// Keep the original and its visibility change in the same reversible transaction.
export function retouchCopy(t: Tab, name?: string): Tab {
  const base = layer(t)
  if (t.solo || t.selected.length !== 1 || t.pending) throw Error('brSelect')
  const tree = new LayerTree(t.doc.layers)
  if (!tree.visible(base)) throw Error('brHidden')
  if (!tree.allowed(base, 'pixels')) throw Error('brLocked')
  if (
    base.clip ||
    t.doc.layers.some((l) => l.clip?.base === base.id) ||
    base.smart ||
    base.retouch ||
    base.localFilter ||
    base.type === 'group' ||
    base.type === 'background'
  )
    throw Error('brRaster')
  const op = plan(t.doc, t.selected, { kind: 'duplicateLayer' })
  if (!op) throw Error('brRaster')
  const { selected, ...patch } = op.after
  const doc = { ...t.doc, ...patch }
  doc.layers = doc.layers.map((l) =>
    l.id === base.id
      ? { ...l, visible: false }
      : name && l.id === doc.activeLayerId
        ? { ...l, name }
        : l,
  )
  return { ...t, doc, selected }
}
