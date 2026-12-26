import { remember } from './chroma'
import { fromHex } from '../core/chroma/text'
import type { Color } from '../core/chroma/math'
import { create } from 'zustand'
import { z } from 'zod'
import {
  schema,
  presets,
  preset,
  color,
  type Ink,
  type Preset,
  type Settings,
} from '../engines/brush/settings'
import type { Tab } from './workspace'
const id = 'bara.paint.1'
const defaultInk = { foreground: '#000000', background: '#ffffff' }
const alpha = z.number().min(0).max(100)
const prefs = z.object({
  settings: schema,
  colors: z.object({ foreground: color, background: color }),
  foreground: alpha,
  background: alpha,
  custom: schema.optional(),
  current: z.enum([...presets, 'brCustom']).optional(),
  recent: z.array(z.enum(presets)).max(4),
  palette: z.array(z.object({ hex: color, alpha })).max(12),
  sample: z.union([z.literal(1), z.literal(3), z.literal(5), z.literal(11)]),
  all: z.boolean(),
})
function restore(): z.infer<typeof prefs> {
  try {
    return prefs.parse(JSON.parse(localStorage.getItem(id) ?? 'null'))
  } catch {
    return {
      settings: preset('brHard'),
      colors: defaultInk,
      foreground: 100,
      background: 100,
      current: 'brHard',
      recent: [],
      palette: [],
      sample: 1,
      all: true,
    }
  }
}
const { colors, ...initial } = restore()
export const useInk = create(() => colors)
export type Slot = keyof typeof colors
export const useBrush = create(() => ({
  ...initial,
  mask: '',
  picker: undefined as Slot | undefined,
  precise: false,
}))
export const state = useBrush.getState,
  update = useBrush.setState
let savedInk: { colors: typeof colors; foreground: number; background: number } | undefined
let maskColors = { ...defaultInk }
export function switchPalette(key: string) {
  if (key === state().mask) return
  if (key && !savedInk) {
    savedInk = {
      colors: useInk.getState(),
      foreground: state().foreground,
      background: state().background,
    }
    useInk.setState(maskColors)
    update({ foreground: 100, background: 100 })
  } else if (!key && savedInk) {
    maskColors = useInk.getState()
    const previous = savedInk
    useInk.setState(previous.colors)
    update({ foreground: previous.foreground, background: previous.background })
    savedInk = undefined
  }
  update({ mask: key, picker: undefined })
}
export function gray(hex: string) {
  const rgb = parseInt(hex.slice(1), 16)
  return Math.round((rgb >> 16) * 0.2126 + ((rgb >> 8) & 255) * 0.7152 + (rgb & 255) * 0.0722)
}
export const grayHex = (value: number) =>
  '#' +
  Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0')
    .repeat(3)
function persist() {
  try {
    localStorage.setItem(
      id,
      JSON.stringify(prefs.parse({ ...state(), colors: useInk.getState(), ...savedInk })),
    )
  } catch {
    /* optional preferences */
  }
}
useBrush.subscribe(persist)
useInk.subscribe(persist)
export const ink = (slot: Slot = 'foreground'): Ink => ({
  hex: useInk.getState()[slot],
  alpha: state()[slot],
})
export function choose(slot: Slot, v: Ink, original?: Color) {
  if (!color.safeParse(v.hex).success || !alpha.safeParse(v.alpha).success) return
  if (savedInk) v = { hex: grayHex(gray(v.hex)), alpha: 100 }
  if (!savedInk) remember(original ?? fromHex(v.hex, v.alpha / 100))
  useInk.setState({ [slot]: v.hex })
  update({
    [slot]: v.alpha,
    palette: [v, ...state().palette.filter((c) => c.hex !== v.hex || c.alpha !== v.alpha)].slice(
      0,
      12,
    ),
  })
}
export function swap() {
  const a = ink(),
    b = ink('background')
  useInk.setState({ foreground: b.hex, background: a.hex })
  update({ foreground: b.alpha, background: a.alpha })
}
export function blackWhite() {
  useInk.setState(defaultInk)
  update({ foreground: 100, background: 100 })
}
export function adjust(v: Partial<Settings>) {
  update({ settings: schema.parse({ ...state().settings, ...v }), current: undefined })
}
export function selectPreset(k: Preset | 'brCustom') {
  if (k === 'brCustom') {
    if (state().custom) update({ settings: state().custom!, current: k })
    return
  }
  update({
    settings: preset(k),
    current: k,
    recent: [k, ...state().recent.filter((p) => p !== k)].slice(0, 4),
  })
}
export const targetId = (t: Tab) => t.session + '/' + t.doc.activeLayerId
export function maskActive(t: Tab, key = state().mask) {
  return key === targetId(t) && !!t.doc.layers.find((l) => l.id === t.doc.activeLayerId)?.pasteMask
}
