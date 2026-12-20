import { PixelHistory, type PixelTarget } from '../core/history/pixels'
import { create } from 'zustand'
import { z } from 'zod'
import { MiB } from '../core/history/memory'
import type { Cleanup } from '../core/history/timeline'
const key = 'bara.history.v1'
export const budgets = [64, 128, 256, 512, 1024] as const
export const sizes = [32, 48, 64] as const
const settings = z.object({
  steps: z.int().min(1).max(1000),
  budget: z.number().refine((v) => budgets.some((n) => v === n)),
  coalesce: z.boolean(),
  thumb: z.number().refine((v) => sizes.some((n) => v === n)),
  timestamps: z.boolean(),
  marker: z.boolean(),
  memory: z.boolean(),
  diagnostics: z.boolean(),
  confirm: z.boolean(),
  patches: z.boolean(),
})
export type HistoryPreferences = z.infer<typeof settings>
export const initial: HistoryPreferences = {
  steps: 100,
  budget: 256,
  coalesce: true,
  thumb: 32,
  timestamps: false,
  marker: true,
  memory: true,
  diagnostics: false,
  confirm: true,
  patches: true,
}
function load() {
  try {
    return settings.parse(JSON.parse(localStorage.getItem(key) ?? ''))
  } catch {
    return initial
  }
}
export const useHistoryPrefs = create<HistoryPreferences>(() => load())
export function configureHistory(input: HistoryPreferences) {
  const next = settings.parse(input)
  useHistoryPrefs.setState(next, true)
  try {
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    /* Session settings remain active. */
  }
}
export function historyLimits() {
  const p = useHistoryPrefs.getState()
  return { steps: p.steps, bytes: p.budget * MiB }
}
export type Request =
  | Cleanup
  | 'takeSnapshot'
  | 'restoreSnapshot'
  | 'renameSnapshot'
  | 'historySettings'
  | 'documentProperties'
  | 'historyDiagnostics'
type HistoryUI = { active: 'history' | 'channels' | 'layers'; request?: Request; target?: string }
export const useHistoryUI = create<HistoryUI>(() => ({ active: 'layers' }))
export function historyDialog(request?: Request, target?: string) {
  useHistoryUI.setState({ request, target })
}

export function pixelDraft(target: PixelTarget) {
  const prefs = useHistoryPrefs.getState()
  return new PixelHistory(target, prefs.budget * MiB, prefs.patches ? 512 : false)
}
