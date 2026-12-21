import { create } from 'zustand'
import { z } from 'zod'
import type { TextKey } from '../i18n'
import type { Bounds, Point } from '../core/types/geometry'
import { modes, type Mask, type Mode } from '../engines/selection/mask'
import { shapes, options, units, type Options } from '../engines/selection/shapes'
import { identity, type Matrix } from '../engines/transform/matrix'
import type { Method } from '../engines/selection/filters'
export const views = [
  'selAnts',
  'selRed',
  'selBlue',
  'selBW',
  'selBlack',
  'selWhite',
  'selTrans',
  'selOriginal',
  'cwSelected',
  'cwMasked',
] as const
const preference = z.object({
  shape: z.enum(shapes),
  mode: z.enum(modes as [Mode, ...Mode[]]),
  style: z.enum(['normal', 'selSize', 'selRatio']),
  aa: z.boolean(),
  feather: z.number().min(0).max(1000),
  w: z.number().positive().max(1e5),
  h: z.number().positive().max(1e5),
  unit: z.enum(units),
  anchor: z.int().min(0).max(8),
})
const key = 'bara.marquee.1'
function load() {
  try {
    return z
      .object({ tool: preference, ratios: z.array(z.string().regex(/^[0-9.]+:[0-9.]+$/)).max(10) })
      .parse(JSON.parse(localStorage.getItem(key) ?? ''))
  } catch {
    return { tool: options, ratios: [] as string[] }
  }
}
export type Panel =
  'selManage' | 'selSave' | 'selLoad' | 'selMore' | 'selEdit' | 'selFill' | 'selCrop'
export type Draft = {
  session: string
  mask?: Mask
  box?: Bounds
  clipped?: boolean
  ellipse?: boolean
  matrix?: Matrix
  label?: string
  point?: Point
}
type UI = {
  tool: Options
  ratios: string[]
  panel?: Panel
  draft?: Draft
  transform?: Matrix
  method: Method
  anchor: number
  radius?: number
  quick: boolean
  hidden: boolean
  view: (typeof views)[number]
  boundary: boolean
  color: string
  opacity: number
  reverse: boolean
  speed: number
  error?: TextKey
  working?: string
  menu?: Point
}
export const useSelection = create<UI>(() => ({
  ...load(),
  method: 'bilinear',
  anchor: 4,
  quick: false,
  hidden: false,
  view: 'selAnts',
  boundary: true,
  color: '#ff3030',
  opacity: 50,
  reverse: false,
  speed: 1,
}))
export const ui = useSelection.setState,
  prefs = useSelection.getState
export function setTool(patch: Partial<Options>, remember = false) {
  const state = prefs(),
    tool = preference.parse({ ...state.tool, ...patch }),
    v = tool.w + ':' + tool.h
  const ratios = remember ? [v, ...state.ratios.filter((s) => s !== v)].slice(0, 10) : state.ratios
  ui({ tool, ratios })
  try {
    localStorage.setItem(key, JSON.stringify({ tool, ratios }))
  } catch {
    /* Session preferences remain available. */
  }
}
export const beginTransform = () => ui({ transform: identity, panel: undefined, hidden: false })
