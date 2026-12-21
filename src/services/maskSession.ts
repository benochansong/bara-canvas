import type { Session, Transfer } from '../engines/masks/studio'
import type { AlphaMask } from '../engines/clipboard/mask'
import { clearFeather } from '../engines/masks/feather'
import { create } from 'zustand'
import { current, useWorkspace, type Tab } from '../stores/workspace'
import { maskActive, switchPalette, targetId, state } from '../stores/brush'
import { ui, prefs } from '../stores/selection'
import type { TextKey } from '../i18n'
export type View = 'normal' | 'only' | 'overlay'
export const useMasks = create(() => ({
  draft: undefined as Session | undefined,
  clipboard: undefined as AlphaMask | undefined,
  properties: undefined as Pick<AlphaMask, 'feather' | 'density'> | undefined,
  transfer: undefined as Transfer | undefined,
  view: 'normal' as View,
  color: '#ff0000',
  opacity: 50,
  selected: false,
  confirm: undefined as { t: Tab; action: 'lmApply' | 'smRemoveMask' | 'lmTransfer' } | undefined,
  failure: undefined as TextKey | undefined,
  cancel: undefined as (() => void) | undefined,
}))
export const maskUI = useMasks.setState
export function maskView(view: View) {
  if (view !== 'normal' && prefs().quick) ui({ quick: false })
  maskUI({ view })
}
export function focusMask(t: Tab, editing: boolean) {
  const key =
    editing && t.doc.layers.some((l) => l.id === t.doc.activeLayerId && l.pasteMask)
      ? targetId(t)
      : ''
  if (key !== state().mask) maskView('normal')
  switchPalette(key)
}
const sessions = new Map<string, string>()
const modes = new WeakMap<object, { before: boolean; after: boolean }>()
export function trackMaskEdit(t: Tab, editing: boolean, before: boolean) {
  const next = current(useWorkspace.getState())
  if (!next || next.session !== t.session || next.stateId === t.stateId) return
  const step = next.past.at(-1)
  if (step) modes.set(step, { before, after: editing })
  focusMask(next, editing)
}
useWorkspace.subscribe((w, old) => {
  const t = current(w),
    prev = current(old)
  if (prev === t) return
  const session = t?.session !== prev?.session
  if (session || t?.doc !== prev?.doc) {
    const s = useMasks.getState()
    s.cancel?.()
    if (s.transfer) maskUI({ transfer: undefined })
    if (s.confirm) maskUI({ confirm: undefined })
  }
  if (prev && session && maskActive(prev)) sessions.set(prev.session, prev.doc.activeLayerId)
  else if (prev && session) sessions.delete(prev.session)
  if (w.tabs.length < old.tabs.length)
    for (const k of sessions.keys()) if (!w.tabs.some((v) => v.session === k)) sessions.delete(k)
  if (!t) {
    clearFeather()
    switchPalette('')
    maskView('normal')
    return
  }
  if (session) {
    focusMask(t, sessions.get(t.session) === t.doc.activeLayerId)
    return
  }
  if (!prev) return
  if (t.stateId !== prev.stateId) {
    const redo = t.past.at(-1),
      undo = t.future.at(-1)
    if (undo?.beforeId === t.stateId && undo.afterId === prev.stateId && modes.has(undo)) {
      focusMask(t, modes.get(undo)!.before)
      return
    }
    if (redo?.afterId === t.stateId && redo.beforeId === prev.stateId && modes.has(redo)) {
      focusMask(t, modes.get(redo)!.after)
      return
    }
  }
  if (state().mask && !maskActive(t)) focusMask(t, false)
})
