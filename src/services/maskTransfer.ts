import { LayerTree } from '../core/layer/tree'
import type { Tab } from '../stores/workspace'
import { maskActive } from '../stores/brush'
import { inDocument, maskSchema } from '../engines/clipboard/mask'
import { maskBytes } from '../engines/masks/raster'
import { placeMask } from '../engines/masks/geometry'
import type { Transfer } from '../engines/masks/studio'
import { maskUI, trackMaskEdit, useMasks } from './maskSession'
import { accessMask } from './masks'
import { layer } from './layerMask'
import { publish } from './smart'
import { currentMaskTask } from './maskJobs'

export function copyMask(t: Tab, props = false) {
  const { l, m } = accessMask(t)
  if (!m?.pixels) return
  if (props) maskUI({ properties: { density: m.density, feather: m.feather } })
  else maskUI({ clipboard: inDocument(l, m) })
}
export function accepts(t: Tab, id: string, from?: string) {
  const tree = new LayerTree(t.doc.layers),
    l = tree.get(id)
  return (
    id !== from &&
    l.type !== 'background' &&
    !l.retouch &&
    !l.localFilter &&
    tree.visible(l) &&
    tree.allowed(l, 'pixels') &&
    !t.pending &&
    !t.solo
  )
}
export function askTransfer(t: Tab, action: Transfer['action'], dest?: string) {
  if (!currentMaskTask(t)) return
  const { l, m, special, edit } = accessMask(t)
  const from = action === 'mxPaste' ? undefined : l.id
  if (action === 'mxMove' && (special || !edit)) return
  const source = from && m ? inDocument(l, m) : useMasks.getState().clipboard
  if (!source?.pixels || (from && !m)) return
  const id =
    dest ?? (action === 'mxPaste' ? l.id : t.doc.layers.find((v) => accepts(t, v.id, from))?.id)
  if (!id || !accepts(t, id, from)) return maskUI({ failure: id ? 'mxInvalid' : 'mxEmpty' })
  const op: Transfer = { t, source, from, dest: id, action, placement: 'mxPlace', confirm: false }
  if (dest && !t.doc.layers.find((v) => v.id === id)?.pasteMask) return transfer(op)
  maskUI({ transfer: op })
}
export function transfer(op: Transfer) {
  const { t, source, from, dest, placement, action } = op
  if (!currentMaskTask(t) || !accepts(t, dest, from)) return
  const destLayer = new LayerTree(t.doc.layers).get(dest),
    move = action === 'mxMove'
  if (from && (from !== layer(t).id || layer(t).pasteMask?.id !== source.id)) return
  if (move && (!from || !accessMask(t).edit || accessMask(t).special)) return
  if (destLayer.pasteMask && !op.confirm) {
    maskUI({ transfer: { ...op, confirm: true } })
    return
  }
  const mask = placeMask(source, destLayer, placement, move)
  maskSchema.parse(mask)
  const before = maskActive(t)
  const layers = t.doc.layers.map((l) =>
    l.id === dest || (move && l.id === from)
      ? {
          ...l,
          pasteMask: l.id === dest ? mask : undefined,
          modifiedAt: Date.now(),
          thumbnailRevision: l.thumbnailRevision + 1,
        }
      : l,
  )
  if (maskBytes(layers, t.doc.marquee) > 192 * 1024 ** 2) throw Error('tooLarge')
  maskUI({ transfer: undefined })
  publish(t, action, { ...t.doc, layers, activeLayerId: dest }, [dest])
  trackMaskEdit(t, true, before)
}
