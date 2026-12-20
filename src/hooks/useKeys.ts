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
