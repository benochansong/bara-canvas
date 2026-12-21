import { filtering } from '../engines/local/model'
import { fb, updateFB, currentFB, setFB } from './local'
import { create } from 'zustand'
import { z } from 'zod'
import {
  tools,
  defaults,
  isRetouch,
  profileSchema,
  type Profile,
  type RetouchTool,
  type Adjustment,
} from '../engines/retouch/model'
import { state, useBrush } from './brush'
import { modify, switchTool } from './drawing'
import { useWorkspace } from './workspace'
import { resources } from '../services/resources'
import type { RasterDocument } from '../core/document/model'
import type { Point } from '../core/types/geometry'

export const views = [
  'rtAfter',
  'rtBefore',
  'rtVertical',
  'rtHorizontal',
  'rtPair',
  'rtDifference',
  'rtShowMask',
  'rtWarning',
  'rtSkinView',
  'fbDetailMap',
  'fbEdgeMap',
] as const
export const scopes = ['rtImage', 'rtLayer', 'rtSelection', 'rtLocalArea'] as const
export const channels = ['crRGB', 'crRed', 'crGreenChannel', 'crBlueChannel', 'crLum'] as const
export const presetKeys = [
  'rtSoftDodge',
  'rtHighDodge',
  'rtRecovery',
  'rtSoftBurn',
  'rtDeep',
  'rtContour',
  'rtEye',
  'rtNatural',
  'rtSelective',
  'rtProduct',
] as const
function preset(
  k: RetouchTool,
  size: number,
  hardness: number,
  exposure: number,
  extra: Partial<Adjustment> = {},
) {
  const p = defaults(k)
  return {
    ...p,
    brush: { ...p.brush, size, hardness },
    settings: { ...p.settings, exposure, ...extra },
  }
}
export const presets = [
  preset('rtDodge', 150, 0, 10),
  preset('rtDodge', 60, 20, 15, { range: 'rtHighlights' }),
  preset('rtDodge', 200, 0, 15, { range: 'rtShadows' }),
  preset('rtBurn', 150, 0, 10),
  preset('rtBurn', 100, 10, 15, { range: 'rtShadows' }),
  preset('rtBurn', 80, 0, 8),
  preset('rtDodge', 10, 35, 12, { range: 'rtHighlights' }),
  preset('rtSponge', 150, 0, 20, { strength: 25 }),
  preset('rtSponge', 100, 0, 20, { strength: 40, mode: 'rtDesaturate' }),
  preset('rtDodge', 80, 0, 15),
]
const key = 'bara.retouch.1'
const prefs = z.object({
  last: z.enum(tools),
  profiles: z.record(z.enum(tools), profileSchema),
  saved: z.array(z.object({ name: z.string().trim().min(1).max(48), p: profileSchema })).max(32),
})
function initial(): z.infer<typeof prefs> {
  try {
    return prefs.parse(JSON.parse(localStorage.getItem(key) ?? 'null'))
  } catch {
    return {
      last: 'rtDodge',
      profiles: {
        rtDodge: defaults('rtDodge'),
        rtBurn: defaults('rtBurn'),
        rtSponge: defaults('rtSponge'),
      },
      saved: [],
    }
  }
}
export const useRetouch = create(() => ({
  ...initial(),
  erase: false,
  pick: false,
  view: 'rtAfter' as (typeof views)[number],
  split: 50,
  session: undefined as RasterDocument | undefined,
  stroke: undefined as RasterDocument | undefined,
  reference: 'rtSession' as 'rtSession' | 'rtStroke',
  inside: false,
  hide: false,
  high: true,
  low: true,
  rgb: false,
  newOnly: false,
  threshold: 0,
  warningOpacity: 75,
  scope: 'rtImage' as (typeof scopes)[number],
  channel: 'crRGB' as (typeof channels)[number],
  cursor: undefined as Point | undefined,
}))
export const rt = useRetouch.getState,
  updateRT = useRetouch.setState
export const currentRT = () => rt().profiles[rt().last]
export function setProfile(p: Partial<Profile>) {
  const { last, profiles } = rt()
  updateRT({ profiles: { ...profiles, [last]: { ...profiles[last], ...p } } })
}
export const configureRT = (s: Partial<Adjustment>) =>
  setProfile({ settings: { ...currentRT().settings, ...s } })
export function activateRT(p: Profile) {
  useWorkspace.getState().selectTool(p.settings.tool)
  setProfile(p)
  modify(p.brush, 'brush')
  updateRT({ erase: false })
}
export function saveRT(name: string) {
  if (name.trim())
    updateRT({
      saved: [{ name: name.trim().slice(0, 48), p: currentRT() }, ...rt().saved].slice(0, 32),
    })
}
useRetouch.subscribe((s, old) => {
  if (s.last === old.last && s.profiles === old.profiles && s.saved === old.saved) return
  try {
    localStorage.setItem(key, JSON.stringify(prefs.parse(s)))
  } catch {
    /* optional preferences */
  }
})
let sessionRelease: (() => void) | undefined, strokeRelease: (() => void) | undefined
export function beforeStroke(doc: RasterDocument) {
  const release = resources.pin(doc)
  strokeRelease?.()
  strokeRelease = release
  updateRT({ stroke: doc })
}
let updating = false
useBrush.subscribe((s, old) => {
  if (!updating && s.settings !== old.settings && useWorkspace.getState().tool === rt().last) {
    const { size, hardness, spacing, smoothing, flow, opacity } = s.settings
    setProfile({ brush: { size, hardness, spacing, smoothing, flow, opacity } })
  } else if (
    !updating &&
    s.settings !== old.settings &&
    useWorkspace.getState().tool === fb().last
  ) {
    const { size, hardness, spacing, smoothing, flow, opacity } = s.settings
    setFB({ tip: { size, hardness, spacing, smoothing, flow, opacity } })
  }
})
let normal: ReturnType<typeof state>['settings'] | undefined
useWorkspace.subscribe((w, prev) => {
  const k = w.tool,
    active = isRetouch(k) || filtering(k),
    was = isRetouch(prev.tool) || filtering(prev.tool)
  if (
    (active || was) &&
    (active !== was || filtering(k) !== filtering(prev.tool) || w.activeId !== prev.activeId)
  ) {
    const doc = active ? w.tabs.find((t) => t.doc.id === w.activeId)?.doc : undefined
    sessionRelease?.()
    strokeRelease?.()
    strokeRelease = undefined
    sessionRelease = doc ? resources.pin(doc) : undefined
    updateRT({
      session: doc,
      stroke: undefined,
      view: 'rtAfter',
      cursor: undefined,
      pick: false,
      erase: false,
      hide: false,
    })
  }
  if (k === prev.tool) return
  updating = true
  try {
    if (active) {
      if (!was) normal = state().settings
      if (filtering(k)) {
        const output = currentFB().output
        updateFB({ last: k, erase: false })
        if (filtering(prev.tool)) setFB({ output })
        switchTool('brush')
        modify({ ...currentFB().tip, mode: 'normal', angle: 0, roundness: 100 }, 'brush')
        return
      }
      const output = currentRT().output
      updateRT({ last: k, erase: false, pick: false })
      if (isRetouch(prev.tool))
        setProfile({ output: output === 'rtGray' && k === 'rtSponge' ? 'rtMask' : output })
      switchTool('brush')
      modify({ ...currentRT().brush, mode: 'normal', angle: 0, roundness: 100 }, 'brush')
    } else if (was && normal && k !== 'stamp' && k !== 'healing' && k !== 'spotHealing')
      modify(normal, 'brush')
  } finally {
    updating = false
  }
})
