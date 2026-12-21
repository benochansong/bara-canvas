import { create } from 'zustand'
import { defaults, type Settings, type Result, type Stage } from '../engines/healing/model'
import { useWorkspace } from './workspace'
import { switchTool, modify } from './drawing'
import { state, adjust } from './brush'
import { clearStyle } from './library'
import type { Bounds, Point } from '../core/types/geometry'
import type { TextKey } from '../i18n'
export type Tool = 'healing' | 'spotHealing'
export const healingTool = (tool: string): tool is Tool =>
  tool === 'healing' || tool === 'spotHealing'
export const views = [
  'hlAfter',
  'hlBefore',
  'hlSplit',
  'hlConfidence',
  'hlLow',
  'hlAffected',
] as const
type Preview = { box: Bounds; result: Result; source?: Point }
type State = {
  newLayer?: { session: string; id: string }
  settings: Settings
  view: (typeof views)[number]
  index: number
  retouch: Record<string, string>
  stage?: Stage
  preview?: Preview
  brush?: { box: Bounds; mask: Float32Array }
  message?: TextKey
  cancel?: () => void
  retry?: () => void
  apply?: () => boolean
}
export const useHealing = create<State>(() => ({
  settings: defaults(),
  retouch: {},
  index: 0,
  view: 'hlAfter',
}))
export const heal = useHealing.getState,
  updateHeal = useHealing.setState
export function configure(patch: Partial<Settings>) {
  const settings = { ...heal().settings, ...patch }
  if (patch.output && patch.output !== 'hlActive' && settings.scope === 'clCurrent')
    settings.scope = 'clBelow'
  updateHeal({ settings, ...(patch.output ? { newLayer: undefined } : {}) })
}
function initialize(tool: Tool) {
  switchTool('brush')
  modify({
    size: tool === 'healing' ? 30 : 25,
    hardness: tool === 'healing' ? 50 : 70,
    flow: 100,
    opacity: 100,
    spacing: 10,
    smoothing: 10,
    roundness: 100,
    angle: 0,
    mode: 'normal',
  })
}
const tips: Partial<Record<Tool, ReturnType<typeof state>['settings']>> = {}
export function resetHealing() {
  heal().cancel?.()
  updateHeal({ settings: defaults(), view: 'hlAfter', message: undefined, index: 0 })
  const tool = useWorkspace.getState().tool
  if (healingTool(tool)) {
    clearStyle()
    initialize(tool)
  }
}
useWorkspace.subscribe((w, old) => {
  if (w.tool !== old.tool) {
    if (healingTool(old.tool)) {
      tips[old.tool] = state().settings
      heal().cancel?.()
      updateHeal({ message: undefined, brush: undefined })
    }
    if (healingTool(w.tool)) {
      const saved = tips[w.tool]
      if (saved) {
        switchTool('brush')
        adjust(saved)
      } else initialize(w.tool)
      if (w.tool === 'spotHealing' && heal().settings.method === 'hlSampled')
        configure({ method: 'hlAuto' })
    }
  }
  if (w.tabs.length < old.tabs.length) {
    const open = new Set(w.tabs.map((t) => t.session))
    updateHeal({
      retouch: Object.fromEntries(Object.entries(heal().retouch).filter(([id]) => open.has(id))),
    })
  }
})
