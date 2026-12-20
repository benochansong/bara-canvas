import { z } from 'zod'
import { create } from 'zustand'
import { modes, type BlendMode } from '../../core/layer/blend'
import { appearanceSchema, defaults, full, type Appearance } from './settings'
const builtins = [
  ['presetShadow', 'multiply', 0.72, 0, 0, 175, 245],
  ['presetLight', 'screen', 0.9, 4, 38, 255, 255],
  ['presetSoft', 'softLight', 0.65, 0, 0, 255, 255],
  ['presetTexture', 'overlay', 0.58, 8, 44, 211, 249],
  ['presetHighlights', 'screen', 1, 128, 224, 255, 255],
  ['presetDark', 'multiply', 0.85, 0, 0, 60, 160],
  ['presetMetal', 'colorDodge', 0.68, 100, 210, 255, 255],
  ['presetGlow', 'linearDodge', 0.95, 10, 52, 255, 255],
  ['presetWall', 'multiply', 0.8, 18, 62, 190, 238],
] as const
const preset = z.strictObject({
  id: z.uuid(),
  version: z.literal(1),
  name: z.string().trim().min(1).max(100),
  description: z.string().max(256),
  value: appearanceSchema,
})
export type BlendPreset = z.infer<typeof preset>
export function initialPresets(name: (key: (typeof builtins)[number][0]) => string): BlendPreset[] {
  return builtins.map(
    ([key, blendMode, opacity, blackOuter, blackInner, whiteInner, whiteOuter]) => {
      const blending = defaults(key)
      blending.enabled = true
      const side = key === 'presetWall' || key === 'presetTexture' ? 'underlying' : 'thisLayer'
      blending[side].gray = { ...full(), blackOuter, blackInner, whiteInner, whiteOuter }
      return {
        id: key,
        version: 1,
        name: name(key),
        description: '',
        value: { blendMode, opacity, fillOpacity: 1, blending },
      }
    },
  )
}
const schema = z.strictObject({
  favorites: z.array(z.enum(modes)).max(27),
  recent: z.array(z.enum(modes)).max(8),
  live: z.boolean(),
  presets: z.array(preset).max(80),
  overrides: z
    .record(z.string(), appearanceSchema)
    .refine((v) => Object.keys(v).every((id) => builtins.some(([key]) => key === id))),
})
type Prefs = z.infer<typeof schema>
const key = 'bara.blending.v1'
function read(): Prefs {
  try {
    return schema.parse(JSON.parse(localStorage.getItem(key) ?? 'null'))
  } catch {
    return { favorites: [], recent: [], live: true, presets: [], overrides: {} }
  }
}
export const useBlendPrefs = create<Prefs & { error: boolean }>(() => ({ ...read(), error: false }))
export function savePrefs(patch: Partial<Prefs>) {
  const { favorites, recent, live, presets, overrides } = useBlendPrefs.getState()
  const result = schema.safeParse({ favorites, recent, live, presets, overrides, ...patch })
  if (!result.success) {
    useBlendPrefs.setState({ error: true })
    return false
  }
  try {
    localStorage.setItem(key, JSON.stringify(result.data))
    useBlendPrefs.setState({ ...result.data, error: false })
    return true
  } catch {
    useBlendPrefs.setState({ error: true })
    return false
  }
}
export function rememberMode(mode: BlendMode) {
  const { recent } = useBlendPrefs.getState()
  if (recent[0] !== mode)
    savePrefs({ recent: [mode, ...recent.filter((m) => m !== mode)].slice(0, 8) })
}
export function customPreset(
  name: string,
  description: string,
  value: Appearance,
  id = crypto.randomUUID() as string,
): BlendPreset {
  return { name: name.trim(), description, value: structuredClone(value), version: 1, id }
}
