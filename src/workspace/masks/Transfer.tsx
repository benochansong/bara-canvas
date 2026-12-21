import { type DragEvent } from 'react'
import type { Tab } from '../../stores/workspace'
import { useText } from '../../i18n'
import { Dialog } from '../../components/Dialog'
import { accepts, askTransfer, transfer } from '../../services/maskTransfer'
import { maskUI, useMasks } from '../../services/maskSession'
import type { Placement } from '../../engines/masks/geometry'
import { getTab } from '../../services/selection'

let drag: { tab: Tab; alt: boolean } | undefined
function clear() {
  document.querySelectorAll('[data-mask-drop]').forEach((n) => n.removeAttribute('data-mask-drop'))
}
export function startDrag(e: DragEvent, t: Tab) {
  e.stopPropagation()
  if (useMasks.getState().draft) {
    e.preventDefault()
    return
  }
  drag = { tab: t, alt: e.altKey }
  e.dataTransfer.effectAllowed = 'copyMove'
  e.dataTransfer.setData('application/x-bara-layer-mask', t.doc.activeLayerId)
  const c = e.currentTarget.querySelector('canvas')
  if (c) e.dataTransfer.setDragImage(c, 12, 10)
}
export function endDrag() {
  drag = undefined
  clear()
}
export function dragging(e: DragEvent, id: string, drop = false) {
  if (!drag) return false
  e.stopPropagation()
  e.preventDefault()
  const { tab } = drag,
    copy = e.altKey || drag.alt
  const src = tab.doc.layers.find((l) => l.id === tab.doc.activeLayerId)!
  const ok =
    getTab()?.doc === tab.doc &&
    accepts(tab, id, src.id) &&
    (copy || (!src.localFilter && !src.retouch && accepts(tab, src.id)))
  clear()
  if (drop) {
    endDrag()
    if (ok)
      try {
        askTransfer(tab, copy ? 'mxDuplicate' : 'mxMove', id)
      } catch {
        maskUI({ failure: 'lmFail' })
      }
    return true
  }
  e.dataTransfer.dropEffect = ok ? (copy ? 'copy' : 'move') : 'none'
  const node = e.currentTarget as HTMLElement
  node.dataset.maskDrop = !ok
    ? 'invalid'
    : tab.doc.layers.find((l) => l.id === id)?.pasteMask
      ? 'replace'
      : copy
        ? 'copy'
        : 'move'
  const list = node.closest('.layer-list')
  if (list) {
    const box = list.getBoundingClientRect()
    if (e.clientY < box.top + 26) list.scrollTop -= 20
    if (e.clientY > box.bottom - 26) list.scrollTop += 20
  }
  return true
}
export function TransferDialog() {
  const t = useText(),
    op = useMasks((s) => s.transfer)
  if (!op) return null
  const close = () => maskUI({ transfer: undefined })
  const dest = op.t.doc.layers.find((v) => v.id === op.dest)
  return (
    <Dialog title={t[op.action]} dismiss={close} className="lm-dialog">
      <div className="mx-transfer">
        <label>
          {t.mxTarget}
          <select
            disabled={op.confirm || op.action === 'mxPaste'}
            value={op.dest}
            onChange={(e) => maskUI({ transfer: { ...op, dest: e.target.value } })}
          >
            {op.t.doc.layers
              .filter((l) => accepts(op.t, l.id, op.from))
              .map((l) => (
                <option value={l.id} key={l.id}>
                  {l.name}
                </option>
              ))}
          </select>
        </label>
        {op.action !== 'mxMove' && !op.confirm && (
          <select
            aria-label={t.mxPosition}
            value={op.placement}
            onChange={(e) =>
              maskUI({ transfer: { ...op, placement: e.target.value as Placement } })
            }
          >
            {(['mxPlace', 'mxFit', 'mxCenter'] as const).map((k) => (
              <option key={k} value={k}>
                {t[k]}
              </option>
            ))}
          </select>
        )}
        {dest?.pasteMask && <p>{t.mxConflict}</p>}
      </div>
      <footer>
        <button onClick={close}>{t.cancel}</button>
        <button
          className="primary"
          onClick={() => {
            try {
              transfer(op)
            } catch {
              close()
              maskUI({ failure: 'lmFail' })
            }
          }}
        >
          {t[op.confirm ? 'mxReplace' : op.action]}
        </button>
      </footer>
    </Dialog>
  )
}
