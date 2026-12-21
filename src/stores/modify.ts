import { create } from 'zustand'
import type { Tab } from './workspace'
import type {
  Plan,
  Command,
  Matte,
  MatteOptions,
  View,
  compare,
  Preset,
  Seed,
} from '../engines/modify/settings'
import type { Result } from '../engines/modify/job'
import type { TextKey } from '../i18n'
export type State = {
  tab?: Tab
  cmd: Command
  plan: Plan
  matte?: Matte
  options: MatteOptions
  index: number
  panel: 'moSteps' | 'moOptions' | 'crPresets' | 'moStats'
  view: View
  compare: (typeof compare)[number]
  original: boolean
  map: number
  preview: boolean
  seeds: Seed[]
  custom: Preset[]
  result?: Result
  busy: boolean
  progress: number
  error?: TextKey
  committing: boolean
}
export const useModify = create<State>(() => ({}) as State)
export const current = useModify.getState,
  update = useModify.setState
