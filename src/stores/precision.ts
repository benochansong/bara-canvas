import { create } from 'zustand'
import { z } from 'zod'
import { initial, type Prefs } from '../engines/precision/snap'
import type { Mark, Precision } from '../engines/precision/model'
const key = 'bara.precision.prefs.1'
function restore(): Prefs {
  try {
    const schema = z.object({
      ...Object.fromEntries(
        Object.keys(initial)
          .filter((k) => typeof initial[k as keyof Prefs] === 'boolean')
          .map((k) => [k, z.boolean()]),
      ),
      pixelColor: z.string().regex(/^#[a-f0-9]{6}$/i),
      pixelOpacity: z.number().min(0).max(1),
      guideAlpha: z.number().min(0).max(1),
      tolerance: z.number().min(0).max(100),
      pixelZoom: z.number().min(100).max(6400),
    })
    return { ...initial, ...schema.parse(JSON.parse(localStorage.getItem(key) ?? '')) }
  } catch {
    return { ...initial }
  }
}
export type SheetName =
  | 'precNew'
  | 'guideEdit'
  | 'precLayoutNew'
  | 'rulerSettings'
  | 'gridSettings'
  | 'scaleSettings'
  | 'calibrateScale'
  | 'printSettings'
  | 'measureEdit'
  | 'dimensionCreate'
interface State {
  prefs: Prefs
  selected: string[]
  mark?: string
  mode: Mark['kind']
  sheet?: SheetName
  draft?: Precision
  draftPpi?: number
  draftPrefs?: Prefs
}
export const usePrecision = create<State>(() => ({
  prefs: restore(),
  selected: [],
  mode: 'distance',
}))
export const ui = usePrecision.setState,
  settings = usePrecision.getState
export const open = (sheet?: SheetName) => ui({ sheet, draft: undefined })
export function configure(patch: Partial<Prefs>) {
  const prefs = { ...settings().prefs, ...patch }
  ui({ prefs })
  try {
    localStorage.setItem(key, JSON.stringify(prefs))
  } catch {
    /* session only */
  }
}
