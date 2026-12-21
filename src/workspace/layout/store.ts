import { filtering } from '../../engines/local/model'
import { isRetouch } from '../../engines/retouch/model'
import { create } from 'zustand'
import { baseline, recover, storageKey, switchLayout, type Collection } from './storage'
import { validate, type Layout, type PanelId, type Side } from './model'
import { reveal, relocate } from './docking'
import { useWorkspace } from '../../stores/workspace'
import { useHistoryUI } from '../../stores/history'

export type WorkspaceModal =
  | 'manageWorkspace'
  | 'toolbarEditor'
  | 'interfaceSettings'
  | 'shortcutEditor'
  | 'workspaceDiagnostics'
export type ScreenMode = 'standard' | 'focusMode' | 'fullUI' | 'fullCanvas'
interface Studio {
  data: Collection
  modal?: WorkspaceModal
  warning?: 'storageFailure' | 'recoveredLayout' | 'invalidWorkspace' | 'fullscreenError'
  mode: ScreenMode
  hidden: boolean
  sidesHidden: boolean
  save: 'idleStatus' | 'saved' | 'storageFailure'
}
export function initial() {
  try {
    return recover(localStorage)
  } catch {
    return { data: baseline(), warning: typeof window !== 'undefined' }
  }
}
const boot = initial()
export const useStudio = create<Studio>(() => ({
  data: boot.data,
  mode: 'standard',
  hidden: false,
  sidesHidden: false,
  save: 'idleStatus',
  warning: boot.warning ? 'recoveredLayout' : undefined,
}))
export const stats = { renders: 0, writes: 0, listeners: 0, drags: 0, resizes: 0, lastSolve: 0 }
export const studio = useStudio.getState
export const setStudio = useStudio.setState
export function dialog(modal?: WorkspaceModal) {
  setStudio({ modal })
}
export function commitLayout(data: Collection) {
  const l = data.active
  const state = useWorkspace.getState()
  if (
    state.tool !== 'measureTool' &&
    state.tool !== 'move' &&
    state.tool !== 'crop' &&
    !l.toolbar.some(
      (v) =>
        v.visible &&
        v.id ===
          (filtering(state.tool)
            ? 'blur'
            : isRetouch(state.tool)
              ? 'dodge'
              : state.tool === 'spotHealing' || state.tool === 'patchTool'
                ? 'healing'
                : state.tool),
    )
  )
    state.selectTool(state.tool === 'hand' ? 'zoom' : 'hand')
  setStudio({ data })
  try {
    const text = JSON.stringify(data)
    if (text.length > 2000000) throw Error('size')
    const old = localStorage.getItem(storageKey)
    if (old && studio().save !== 'storageFailure' && old !== text && !boot.warning)
      localStorage.setItem(storageKey + '.previous', old)
    localStorage.setItem(storageKey, text)
    stats.writes++
    setStudio({ save: 'saved' })
  } catch {
    setStudio({ warning: 'storageFailure', save: 'storageFailure' })
  }
}
export function updateLayout(fn: (l: Layout) => Layout | void) {
  try {
    const c = studio().data,
      l = structuredClone(c.active)
    const active = validate(fn(l) ?? l)
    active.modifiedAt = Date.now()
    commitLayout({ ...c, active })
  } catch {
    setStudio({ warning: 'invalidWorkspace' })
  }
}
export function chooseLayout(id: string, reset = false) {
  setStudio({ hidden: false, sidesHidden: false })
  useWorkspace.setState({ dock: true })
  commitLayout(switchLayout(studio().data, id, reset))
}
export function showPanel(p: PanelId) {
  setStudio({ hidden: false, sidesHidden: false })
  useWorkspace.setState({ dock: true })
  updateLayout((l) => reveal(l, p))
}
export function dockAt(p: PanelId, side: Side, whole = false) {
  updateLayout((l) => relocate(l, p, { kind: 'edge', side }, whole))
}
if (typeof window !== 'undefined')
  useHistoryUI.subscribe((s, old) => {
    if (s.active !== old.active || (s.active === 'history' && s.request === old.request)) {
      if (s.active !== 'channels') showPanel(s.active)
    }
  })
export async function screenMode(mode: ScreenMode) {
  try {
    if (mode === 'fullUI' || mode === 'fullCanvas') {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen()
    } else if (document.fullscreenElement) await document.exitFullscreen()
    setStudio({ mode })
  } catch {
    setStudio({ mode: 'focusMode', warning: 'fullscreenError' })
  }
}
export function cycleScreen() {
  const mode = studio().mode
  void screenMode(mode === 'standard' ? 'fullUI' : mode === 'fullUI' ? 'fullCanvas' : 'standard')
}
