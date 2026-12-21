import { LayerTree } from '../core/layer/tree'
import { projectedMask } from '../engines/masks/raster'
import type { Tab } from '../stores/workspace'
import { record, valid } from './selection'
import { publish } from './smart'
export const layer = (t: Tab) => new LayerTree(t.doc.layers).get(t.doc.activeLayerId)
export function existing(t: Tab, effective = false) {
  const l = layer(t),
    p = l.pasteMask
  if (!p) return
  return projectedMask(t.doc, l, p, effective)
}
export function toggle(t: Tab) {
  maskCommand(t, 'smToggle')
}
export function maskCommand(
  t: Tab,
  action: 'smToggle' | 'smRemoveMask' | 'smInvertMask' | 'smLoadMask',
) {
  const l = layer(t),
    mask = l.pasteMask
  if (!valid(t) || !mask) return
  if (action === 'smLoadMask') return record(t, action, { active: existing(t) })
  if (!new LayerTree(t.doc.layers).allowed(l, 'pixels')) return
  const layers = t.doc.layers.map((p) =>
    p === l
      ? {
          ...p,
          pasteMask:
            action === 'smRemoveMask'
              ? undefined
              : action === 'smInvertMask'
                ? { ...mask, inverted: !mask.inverted }
                : { ...mask, enabled: mask.enabled === false },
          thumbnailRevision: p.thumbnailRevision + 1,
        }
      : p,
  )
  publish(t, action, { ...t.doc, layers })
}
