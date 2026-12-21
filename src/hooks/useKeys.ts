import { vectorKey } from '../services/vectorActions'
import { transformMask } from '../engines/masks/geometry'
import { translate } from '../engines/transform/matrix'
import { changeDraft, startDraft, applyDraft, cancelDraft, draft } from '../services/maskEditor'
import { maskActive, swap, blackWhite } from '../stores/brush'
import { fillMask, moveMask } from '../services/masks'
import { useMasks, maskUI } from '../services/maskSession'
import { requestEdit } from '../engines/image/controller'

import { cropKey, image } from '../engines/image/controller'
import { moveKey, move } from '../engines/transform/session'
import { chord } from '../workspace/layout/shortcuts'
import { gesture as layoutGesture } from '../workspace/layout/gesture'
import { screenMode, studio } from '../workspace/layout/store'
import { useEffect, useRef } from 'react'
import { current, useWorkspace } from '../stores/workspace'
import type { Menus } from '../workspace/menus/MenuBar'

export function useKeys(
  menus: Menus,
  blocked: boolean,
  dirty: boolean,
  receive: (data: DataTransfer) => void,
) {
  const gesture = useRef('')
  useEffect(() => {
    const hand = (active: boolean) => useWorkspace.setState({ temporaryHand: active })
    function down(e: KeyboardEvent) {
      if (
        blocked ||
        document.querySelector('dialog[open]') ||
        e.isComposing ||
        (e.altKey && !e.metaKey && !e.ctrlKey) ||
        (e.target instanceof HTMLElement &&
          e.target.closest('input, textarea, select, [contenteditable]') &&
          !(move().active?.clipEdit && e.target.matches('.cx-edit input[type=checkbox]')))
      )
        return
      if (layoutGesture || e.defaultPrevented) return
      if (image().dragging) return
      const w = useWorkspace.getState(),
        a = current(w)
      if (a && w.tool === 'pen' && !draft() && vectorKey(a, e)) {
        e.preventDefault()
        return
      }
      if (draft() && (e.key === 'Escape' || e.key === 'Enter')) {
        e.preventDefault()
        if (e.key === 'Escape') cancelDraft()
        else applyDraft()
        return
      }
      if (a && maskActive(a) && chord(e) === 'Ctrl+T') {
        e.preventDefault()
        startDraft(a, 'mxTransform')
        return
      }
      const d = draft()
      if (d && e.key.startsWith('Arrow')) {
        e.preventDefault()
        const n = e.shiftKey ? 10 : 1
        if (d.kind === 'mxTransform')
          changeDraft({
            mask: transformMask(
              d.l,
              d.mask,
              translate(
                e.key === 'ArrowLeft' ? -n : e.key === 'ArrowRight' ? n : 0,
                e.key === 'ArrowUp' ? -n : e.key === 'ArrowDown' ? n : 0,
              ),
            ),
            action: 'lmMove',
          })
        return
      }
      if (draft() && ['Delete', 'Backspace'].includes(e.key)) {
        e.preventDefault()
        return
      }
      if (e.key === 'Escape' && useMasks.getState().cancel) {
        useMasks.getState().cancel?.()
        e.preventDefault()
        return
      }
      if (a && maskActive(a) && !image().crop && !move().active) {
        if (['Delete', 'Backspace'].includes(e.key) && !e.ctrlKey && !e.metaKey) {
          e.preventDefault()
          if (!e.repeat) void fillMask(a, 0).catch(() => maskUI({ failure: 'lmFail' }))
          return
        }
        if (
          w.tool === 'move' &&
          !a.doc.layers.find((l) => l.id === a.doc.activeLayerId)?.pasteMask?.linked &&
          /^Arrow/.test(e.key)
        ) {
          const step = e.shiftKey ? 10 : 1
          e.preventDefault()
          moveMask(
            a,
            e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0,
            e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0,
          )
          return
        }
      }
      if (cropKey(e) || (!image().crop && moveKey(e))) {
        e.preventDefault()
        return
      }
      if (move().dragging) return
      if (
        e.key === 'Escape' &&
        !move().active &&
        !image().crop &&
        !document.querySelector('dialog[open]')
      ) {
        const tab = current(useWorkspace.getState())
        if (tab?.clipPreview || tab?.independent?.length) {
          useWorkspace
            .getState()
            .patch(tab.session, (v) =>
              v.clipPreview ? { ...v, clipPreview: undefined } : { ...v, independent: undefined },
            )
          return
        }
        if (tab?.isolation || tab?.bypassEffects) {
          useWorkspace
            .getState()
            .patch(tab.session, (t) => ({ ...t, isolation: undefined, bypassEffects: false }))
          return
        }
      }
      if (e.key === 'Escape' && studio().mode !== 'standard') {
        void screenMode('standard')
        return
      }
      if (
        e.key === 'Tab' &&
        e.target instanceof HTMLElement &&
        e.target.closest('button,dialog,[role=listbox],[role=separator]')
      )
        return
      const shortcut = chord(e)
      const item = Object.values(menus)
        .flat()
        .find((item) =>
          shortcut === 'Ctrl+Y' && e.ctrlKey ? item.key === 'redo' : item.shortcut === shortcut,
        )
      if (item?.key === 'clipPaste' && shortcut === 'Ctrl+V') return
      if (item) {
        e.preventDefault()
        if (!item.disabled && (item.key === 'moveUp' || item.key === 'moveDown')) {
          if (!e.repeat || !gesture.current) gesture.current = crypto.randomUUID()
          item.run?.(gesture.current)
        } else if (!item.disabled && !e.repeat) item.run?.()
      }
      if (item) return
      if (
        a &&
        maskActive(a) &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey &&
        ['KeyX', 'KeyD'].includes(e.code)
      ) {
        e.preventDefault()
        if (!e.repeat) {
          if (e.code === 'KeyX') swap()
          else blackWhite()
        }
        return
      }
      if (e.code === 'Space' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault()
        if (!e.repeat) hand(true)
      }
    }
    function paste(e: ClipboardEvent) {
      if (
        blocked ||
        e.defaultPrevented ||
        (e.target instanceof HTMLElement &&
          e.target.closest('input,textarea,select,[contenteditable]'))
      )
        return
      if (!e.clipboardData || document.querySelector('dialog[open]')) return
      e.preventDefault()
      const data = e.clipboardData
      requestEdit(() => receive(data))
    }
    window.addEventListener('paste', paste)
    function up(e: KeyboardEvent) {
      gesture.current = ''
      if (e.code === 'Space') hand(false)
    }
    function blur() {
      hand(false)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('paste', paste)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [menus, blocked, receive])
  useEffect(() => {
    if (!dirty) return
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
}
