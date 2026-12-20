import { useEffect } from 'react'
import { useWorkspace } from '../stores/workspace'
import type { Menus } from '../workspace/menus/MenuBar'

export function useKeys(menus: Menus, blocked: boolean, dirty: boolean) {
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
      const mod = e.metaKey || e.ctrlKey
      if (mod || e.key === 'Delete' || e.key === 'F2') {
        const key =
          e.code === 'BracketLeft'
            ? '['
            : e.code === 'BracketRight'
              ? ']'
              : e.key === 'Delete'
                ? e.key
                : e.key.toUpperCase()
        const shortcut =
          (mod ? 'Ctrl+' : '') +
          (key === '=' || key === '+'
            ? '+'
            : (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + key)
        const item = Object.values(menus)
          .flat()
          .find((item) => item.shortcut === shortcut)
        if (item) {
          e.preventDefault()
          if (!item.disabled && !e.repeat) item.run?.()
        }
        return
      }
      if (e.code === 'Space') {
        e.preventDefault()
        if (!e.repeat) hand(true)
      }
      if (e.key.toLowerCase() === 'h') useWorkspace.getState().selectTool('hand')
      if (e.key.toLowerCase() === 'z') useWorkspace.getState().selectTool('zoom')
    }
    function up(e: KeyboardEvent) {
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
