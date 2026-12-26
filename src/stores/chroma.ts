import { create } from 'zustand'
import { z } from 'zod'
import { config, defaults, type Config } from '../core/chroma/config'
import { mappings, models, spaces, type Color } from '../core/chroma/math'
import { methods } from '../core/chroma/mix'
import { fromHex, formats, hex } from '../core/chroma/text'
const key = 'bara.chroma.1'
const name = z.string().trim().min(1).max(64)
const coord = z.number().min(-10000).max(10000)
const value = z.object({ v: z.tuple([coord, coord, coord]), a: z.number().min(0).max(1) })
const saved = z.object({ id: name, name, color: value, group: name })
const recent = z.object({ color: value, pinned: z.boolean(), favorite: z.boolean() })
const prefs = z.object({
  model: z.enum(models),
  field: z.enum(['hsv', 'hsl', 'rgb', 'lab', 'oklch']),
  space: z.enum(spaces),
  mapping: z.enum(mappings),
  warning: z.boolean(),
  alpha: z.boolean(),
  digits: z.int().min(0).max(8),
  depth: z.literal([255, 65535, 1]),
  format: z.enum(formats),
  limit: z.int().min(1).max(500),
  sample: config,
  gradient: z.enum(methods),
  profile: z.enum(['ask', 'browser']),
  info: z.boolean(),
})
export type Prefs = z.infer<typeof prefs>
const settings = z.object({
  prefs,
  history: z.array(recent).max(500),
  groups: z.array(z.object({ id: name, name })).max(100),
  swatches: z.array(saved).max(2000),
})
export type Library = z.infer<typeof settings>
const seeds = [
  ['BARA Essentials', '00CCFF 7B42FF FFFFFF 151922 FE5961 FEC956'],
  ['Neutral Grays', '111111 333333 666666 999999 CCCCCC EEEEEE'],
  ['Primary Colors', 'FF0000 00FF00 0000FF'],
  ['Secondary Colors', '00FFFF FF00FF FFFF00'],
  ['Warm Colors', '9E2A2B FF673C FF9D36 FFDA80'],
  ['Cool Colors', '14213D 0077B6 00B4D8 90E0EF'],
  ['Architecture', '323839 747477 B6A79B E8DFD3 9CAB99'],
  ['Game UI', '181C2C 4575FF 27EDC5 F9DA49 E45292'],
  ['Metallic Tones', 'D4AF37 C0C0C0 B87333 E5E4E2 8E969E'],
  ['Cinematic Colors', '132B3A 116068 D79F72 FA7549 482245'],
] as const
export const initial: Prefs = {
  model: 'hsv',
  field: 'hsv',
  space: 'srgb',
  mapping: 'reduce',
  warning: true,
  alpha: false,
  digits: 4,
  depth: 255,
  format: 'HEX',
  limit: 50,
  sample: defaults,
  gradient: 'rgb',
  profile: 'browser',
  info: true,
}
export function restore(raw: string | null): Library {
  try {
    const data = settings.parse(JSON.parse(raw ?? ''))
    const ids = new Set(data.groups.map((g) => g.id))
    if (
      ids.size &&
      ids.size === data.groups.length &&
      data.swatches.every((s) => ids.has(s.group)) &&
      new Set(data.swatches.map((s) => s.id)).size === data.swatches.length
    )
      return data
  } catch {
    /* isolated defaults */
  }
  return {
    prefs: initial,
    history: [],
    groups: seeds.map(([name], i) => ({ id: 'g' + i, name })),
    swatches: seeds.flatMap(([, codes], i) =>
      codes.split(' ').map((s, j) => ({
        id: i + '-' + j,
        group: 'g' + i,
        name: '#' + s,
        color: fromHex('#' + s),
      })),
    ),
  }
}
function start() {
  try {
    return restore(localStorage.getItem(key))
  } catch {
    return restore(null)
  }
}
export const useLibrary = create<Library>(() => start())
export const library = useLibrary.getState
export const useChroma = create(() => ({
  analyzer: false,
  inspector: false,
  placing: false,
  preferences: false,
  studio: false,
  harmony: false,
  harmonySeed: undefined as import('../core/chroma/harmony/model').Harmony | undefined,
  palettes: undefined as
    | {
        color?: Color
        pick?: (c: Color) => void
        harmony?: import('../core/chroma/harmony/model').Harmony
        base?: (c: Color) => void
        items?: import('../core/chroma/palette/model').Palette[]
      }
    | undefined,
  storageError: false,
  target: undefined as HTMLInputElement | undefined,
}))
export const ui = useChroma.setState
export function save(p: Partial<Library>) {
  const data = settings.safeParse({ ...library(), ...p })
  if (!data.success) return false
  useLibrary.setState(p)
  try {
    localStorage.setItem(key, JSON.stringify(data.data))
    ui({ storageError: false })
  } catch {
    ui({ storageError: true })
  }
  return true
}
export function trim(list: Library['history'], limit: number) {
  const free = limit - list.filter((h) => h.pinned).length
  let count = 0
  return list.filter((h) => h.pinned || count++ < free).slice(0, 500)
}
export function configure(p: Partial<Prefs>) {
  const { prefs, history } = library()
  const next = prefsSchema({ ...prefs, ...p })
  if (next) save({ prefs: next, history: trim(history, next.limit) })
}
function prefsSchema(data: Prefs) {
  return prefs.safeParse(data).data
}
export const sampling = (c: Partial<Config>) =>
  configure({ sample: { ...library().prefs.sample, ...c } })
export const identity = (c: Color) => [...c.v, c.a].map((n) => n.toPrecision(14)).join('/')
export function remember(color: Color) {
  const { history, prefs } = library(),
    key = identity(color)
  const old = history.find((item) => identity(item.color) === key)
  save({
    history: trim(
      [old ?? { color, pinned: false, favorite: false }, ...history.filter((h) => h !== old)],
      prefs.limit,
    ),
  })
}
export function swatch(color: Color, group = library().groups[0]!.id, name = hex(color, true)) {
  const item = { color, group, name, id: crypto.randomUUID() }
  return save({ swatches: [...library().swatches, item] }) ? item.id : undefined
}
