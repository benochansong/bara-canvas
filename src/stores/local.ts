import { create } from 'zustand'
import { z } from 'zod'
import {
  defaults,
  profileSchema,
  tools,
  type Settings,
  type Profile,
  type Tool,
} from '../engines/local/model'
import { modify } from './drawing'
import { useWorkspace } from './workspace'

function preset(
  tool: Tool,
  size: number,
  strength: number,
  extra: Partial<Settings> = {},
  hardness = defaults(tool).tip.hardness,
) {
  const p = defaults(tool)
  return {
    ...p,
    tip: { ...p.tip, size, hardness },
    settings: { ...p.settings, strength, ...extra },
  }
}
export const presets = {
  fbSoft: preset('fbBlur', 150, 20, { blur: 'fbSoft' }),
  fbPortrait: preset('fbBlur', 100, 20, { blur: 'fbEdge' }),
  fbBackground: preset('fbBlur', 300, 70, { radius: 15 }),
  fbSmooth: preset('fbBlur', 120, 40, { blur: 'fbSurface' }),
  fbFinePreset: preset('fbSharpen', 30, 20, { radius: 1 }),
  fbEye: preset('fbSharpen', 20, 25, { details: true }),
  fbProduct: preset('fbSharpen', 100, 35, { halo: true }),
  fbTexturePreset: preset('fbSharpen', 150, 30, { sharpen: 'fbPass' }),
  fbGentle: preset('fbSmudge', 80, 20, { smudge: 'fbBlend' }),
  fbStrong: preset('fbSmudge', 60, 80),
  fbHair: preset('fbSmudge', 15, 65, { smudge: 'fbDrag' }),
  fbPaint: preset('fbSmudge', 100, 50, { finger: true, load: 70 }),
  fbBlender: preset('fbSmudge', 120, 35, { smudge: 'fbMix', mixing: 60 }),
  fbCloud: preset('fbSmudge', 250, 40, { wetness: 85 }, 0),
}
const key = 'bara.filter.1'
const prefs = z.object({ last: z.enum(tools), profiles: z.record(z.enum(tools), profileSchema) })
function initial(): z.infer<typeof prefs> {
  try {
    const value = prefs.parse(JSON.parse(localStorage.getItem(key) ?? 'null'))
    if (tools.every((t) => value.profiles[t].settings.tool === t)) return value
  } catch {
    /* fresh preferences */
  }
  return {
    last: 'fbBlur',
    profiles: {
      fbBlur: defaults('fbBlur'),
      fbSharpen: defaults('fbSharpen'),
      fbSmudge: defaults('fbSmudge'),
    },
  }
}
export const useFilter = create(() => ({ ...initial(), erase: false }))
export const fb = useFilter.getState,
  updateFB = useFilter.setState
export const currentFB = () => fb().profiles[fb().last]
export function setFB(p: Partial<Profile>) {
  const { last, profiles } = fb()
  const v = { ...profiles[last], ...p }
  if (last === 'fbSmudge' && (v.output === 'fbLocal' || v.output === 'fbRetouch'))
    v.output = 'fbCopy'
  if (v.output === 'fbLocal') v.settings = { ...v.settings, follow: false, scope: 'clBelow' }
  if (v.output === 'fbMask') v.settings = { ...v.settings, scope: 'clCurrent' }
  updateFB({
    profiles: { ...profiles, [last]: profileSchema.parse(v) },
    ...(p.output ? { erase: false } : {}),
  })
}
export function configureFB(s: Partial<Settings>) {
  const next = { ...currentFB().settings, ...s }
  if (next.blur === 'fbSurface' && next.tool === 'fbBlur')
    next.radius = Math.max(1, Math.min(100, next.radius))
  setFB({ settings: next })
}
export function activateFB(p: Profile) {
  useWorkspace.getState().selectTool(p.settings.tool)
  setFB(p)
  modify(p.tip, 'brush')
}
useFilter.subscribe((s) => {
  try {
    localStorage.setItem(key, JSON.stringify(prefs.parse(s)))
  } catch {
    /* preferences optional */
  }
})
