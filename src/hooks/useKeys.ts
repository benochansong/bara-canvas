import { openSources } from '../services/lifecycle'
import { requestEdit } from '../engines/image/controller'
import { current } from '../stores/workspace'
import { cropKey, image } from '../engines/image/controller'
import { moveKey, move } from '../engines/transform/session'
import { chord } from '../workspace/layout/shortcuts'
import { gesture as layoutGesture } from '../workspace/layout/gesture'
import { screenMode, studio } from '../workspace/layout/store'
import { useEffect, useRef } from 'react'
import { useWorkspace } from '../stores/workspace'
import type { Menus } from '../workspace/menus/MenuBar'

export function useKeys(menus: Menus, blocked: boolean, dirty: boolean) {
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
          e.target.closest('input, textarea, select, [contenteditable]'))
      )
        return
      if (layoutGesture || e.defaultPrevented) return
      if (image().dragging) return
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
      if (item?.key === 'pasteImage' && shortcut === 'Ctrl+V') return
      if (item) {
        e.preventDefault()
        if (!item.disabled && (item.key === 'moveUp' || item.key === 'moveDown')) {
          if (!e.repeat || !gesture.current) gesture.current = crypto.randomUUID()
          item.run?.(gesture.current)
        } else if (!item.disabled && !e.repeat) item.run?.()
      }
      if (item) return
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
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) =>
        f.type.startsWith('image/'),
      )
      if (!files.length) return
      e.preventDefault()
      const action = menus.edit?.find((m) => m.key === 'pasteImage')
      if (!action?.disabled)
        requestEdit(() => void openSources(files, !!current(useWorkspace.getState())))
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
  }, [menus, blocked])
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
