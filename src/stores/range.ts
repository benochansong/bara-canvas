import { create } from 'zustand'
import { z } from 'zod'
import {
  defaults,
  settings,
  views,
  type Options,
  type Swatch,
  type View,
} from '../engines/range/settings'
import { preset, type Preset } from '../engines/range/presets'
import type { Result } from '../engines/range/engine'
import type { Tab } from './workspace'
import type { TextKey } from '../i18n'
const stored = z.object({
  options: settings,
  view: z.enum(views),
  presets: z.array(preset).max(64),
  palette: z.array(z.string().regex(/^#[0-9A-F]{6}$/)).max(128),
})
const key = 'bara.colorRange.1'
function load(): z.infer<typeof stored> {
  try {
    return stored.parse(JSON.parse(localStorage.getItem(key) ?? ''))
  } catch {
    return { options: defaults, view: 'crSelection', presets: [], palette: [] }
  }
}
export type Panel = 'crSettings' | 'crColors' | 'crAnalyze' | 'crPresets'
export type Tool = 'crPick' | 'crPlus' | 'crMinus'
type State = {
  tab?: Tab
  options: Options
  samples: Swatch[]
  view: View
  presets: Preset[]
  palette: string[]
  tool: Tool
  index: number
  panel: Panel
  result?: Result
  progress?: number
  committing: boolean
  marks: boolean
  radius: boolean
  main: boolean
  note?: TextKey
  error?: TextKey
  selected: string
}
export const useRange = create<State>(() => ({
  ...load(),
  samples: [],
  tool: 'crPick',
  index: 0,
  panel: 'crSettings',
  marks: true,
  radius: false,
  main: true,
  committing: false,
  selected: '',
}))
export const range = useRange.getState,
  update = useRange.setState
export function persist(commit = false) {
  const { options, view, presets, palette } = range()
  try {
    localStorage.setItem(
      key,
      JSON.stringify({ options: commit ? options : load().options, view, presets, palette }),
    )
    return true
  } catch {
    update({ error: 'crInvalid' })
    return false
  }
}
export function addPalette(hex: string[]) {
  update({ palette: [...new Set([...hex, ...range().palette])].slice(0, 128) })
  if (persist()) update({ note: 'crSaved' })
}
