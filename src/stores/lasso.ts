import { create } from 'zustand'
import type { TextKey } from '../i18n'
import type { Point } from '../core/types/geometry'
import {
  restore,
  storageKey,
  schema,
  preset,
  type Options,
  type Preset,
} from '../engines/lasso/settings'
import type { Mode } from '../engines/selection/mask'
import { emptyPath, type Outline } from '../engines/lasso/path'
type State = {
  options: Options
  custom: Preset[]
  menu?: Point
  panel?: 'settings' | 'paths' | 'presets'
  path: Outline
  original?: Outline
  source?: string
  pick: number[]
  edge: number
  replace: boolean
  mode?: Mode
  revision: number
  busy: boolean
  preview: boolean
  compare: boolean
  error?: TextKey
  undo: boolean
  redo: boolean
}
export const idle = {
  path: emptyPath(),
  original: undefined,
  source: undefined,
  pick: [],
  edge: -1,
  replace: false,
  mode: undefined,
  preview: false,
  compare: false,
  busy: false,
  error: undefined,
  undo: false,
  redo: false,
}
export const useLasso = create<State>(() => ({ ...restore(), ...idle, revision: 0 }))
export const lp = useLasso.getState,
  update = useLasso.setState
export function configure(patch: Partial<Options>, custom = lp().custom) {
  const options = schema.parse({ ...lp().options, ...patch })
  if (custom.length > 64 || !custom.every((v) => preset.safeParse(v).success)) return
  update({ options, custom })
  try {
    localStorage.setItem(storageKey, JSON.stringify({ options, custom }))
  } catch {
    /* Keep the in-memory settings. */
  }
}
