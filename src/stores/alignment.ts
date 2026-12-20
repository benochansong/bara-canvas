import { create } from 'zustand'
import { standard, schema, type SnapConfig } from '../engines/alignment/config'
import type { Feedback } from '../engines/alignment/snap'
import type { Options, Task, solve } from '../engines/alignment/solver'
import type { Prefs } from '../engines/precision/snap'
import type { Point } from '../core/types/geometry'
import type { Tab } from './workspace'
const key = 'bara.snap.1'
export type Draft = ReturnType<typeof solve>
export type Sheet = Task | 'alSettings'
type State = {
  config: SnapConfig
  dialog?: Sheet
  options?: Options
  preview?: Draft
  feedback?: Feedback
  path?: Point[]
  session?: string
}
function load() {
  try {
    return schema.parse(JSON.parse(localStorage.getItem(key) ?? ''))
  } catch {
    return standard
  }
}
export const useAlign = create<State>(() => ({ config: load() }))
export const align = useAlign.getState,
  updateAlign = useAlign.setState
export function dialogFor(t: Tab | undefined, dialog?: Sheet, options?: Options) {
  updateAlign({ dialog, options, session: t?.session, preview: undefined, feedback: undefined })
}
export function saveConfig(config: SnapConfig) {
  schema.parse(config)
  updateAlign({ config })
  try {
    localStorage.setItem(key, JSON.stringify(config))
  } catch {
    /* In-memory only */
  }
}
type Legacy = {
  snapEnabled: boolean
  smartGuides: boolean
  snapPixels: boolean
  guideColor: string
  nudge: number
  bigNudge: number
  angleStep: number
  snapDistance: number
}
export function configFor(legacy: Legacy, f: Prefs) {
  const s = align().config
  const tolerance = Math.max(
    1,
    Math.min(30, f.tolerance !== s.tolerance ? f.tolerance : legacy.snapDistance),
  )
  return {
    ...s,
    tolerance,
    release: Math.max(s.release, tolerance),
    lineColor: legacy.guideColor,
    angleStep: legacy.angleStep,
    snap: legacy.snapEnabled && f.snap,
    smart: legacy.smartGuides,
    grid: f.grid && f.snapGrid && f.extras,
    guides: f.guides && f.snapGuide && f.extras,
    canvas: s.canvas && f.snapDocument,
    canvasCenter: s.canvasCenter && f.snapDocument,
    pixel: f.snapPixel || legacy.snapPixels,
    nudge: legacy.nudge,
    bigNudge: legacy.bigNudge,
  }
}
