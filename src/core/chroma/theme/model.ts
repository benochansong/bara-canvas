import { z } from 'zod'
import { schema as definition, uid } from '../gradient/model'
import { spaces, type Color } from '../math'
export { uid }
export const id = z.string().regex(/^[a-zA-Z0-9_-]{1,96}$/)
const label = z.string().trim().min(1).max(128),
  note = z.string().max(2048),
  tags = z.array(z.string().trim().max(128)).max(48)
const channel = z.number().min(-16).max(16),
  unit = z.number().min(0).max(1)
export const ink = z.strictObject({ v: z.tuple([channel, channel, channel]), a: unit })
export const kinds = ['Global', 'Variable', 'Primitive', 'Semantic', 'Component'] as const
export const modes = [
  'Light',
  'Dark',
  'High Contrast',
  'Brand',
  'Game',
  'Cinematic',
  'Custom',
] as const
export const operations = [
  'Alias',
  'Lighten',
  'Darken',
  'Increase Chroma',
  'Decrease Chroma',
  'Hue Shift',
  'Alpha',
  'Mix',
  'Tint',
  'Shade',
  'Scale',
] as const
export const change = z.strictObject({
  op: z.enum(operations),
  amount: z.number().min(-360).max(360),
  other: id.optional(),
  ratio: unit.optional(),
})
export type Change = z.infer<typeof change>
const recipe = change.extend({ base: id })
const valueSchema = z.strictObject({ color: ink, derive: recipe.optional() })
const common = {
  id,
  schemaVersion: z.literal(1),
  name: label,
  description: note,
  category: z.string().max(96),
  tags,
  locked: z.boolean(),
  favorite: z.boolean(),
  source: z.string().max(128),
  createdAt: z.int().nonnegative(),
  updatedAt: z.int().nonnegative(),
  notes: note,
}
const brand = z.strictObject({ palette: id, swatch: id, snapshot: ink, previous: ink.optional() })
export const tokenSchema = valueSchema.extend({
  ...common,
  kind: z.enum(kinds),
  space: z.enum(spaces),
  role: label,
  brand: brand.optional(),
})
const stop = z.strictObject({ path: label, token: id, fallback: ink })
const gradient = z.strictObject({ g: definition, stops: z.array(stop).max(1024) })
const override = valueSchema.extend({ token: id })
export const themeSchema = z.strictObject({
  ...common,
  mode: z.enum(modes),
  parent: id.optional(),
  values: z.array(override).max(10000),
  gradients: z.array(gradient).max(128),
})
const ref = {
  id,
  layer: id,
  path: z.string().min(1).max(384),
  token: id,
  enabled: z.boolean(),
  sourceDocumentId: id,
}
export const reference = z.discriminatedUnion('type', [
  z.strictObject({
    ...ref,
    type: z.literal('color'),
    fallback: ink,
    local: ink.optional(),
    opacity: unit,
    transform: change.optional(),
  }),
  z.strictObject({ ...ref, type: z.literal('gradient'), keep: z.boolean(), fallback: definition }),
])
const scope = z.strictObject({ layer: id, theme: id, kind: z.enum(['Layer', 'Group', 'Artboard']) })
export const shape = z.strictObject({
  schemaVersion: z.literal(1),
  id,
  name: label,
  tokens: z.array(tokenSchema).min(1).max(10000),
  gradients: z.array(gradient).max(128),
  themes: z.array(themeSchema).max(128),
  active: id.optional(),
  defaultTheme: id.optional(),
  scopes: z.array(scope).max(1024),
  refs: z.array(reference).max(50000),
})
export type Token = z.infer<typeof tokenSchema>
export type Theme = z.infer<typeof themeSchema>
export type Value = z.infer<typeof valueSchema>
export type Gradient = z.infer<typeof gradient>
export type Ref = z.infer<typeof reference>
export type Book = z.infer<typeof shape>
export type Kind = Token['kind']
export type Recipe = NonNullable<Value['derive']>
export const key = (r: { layer: string; path: string }) => r.layer + ':' + r.path
export function ensure(ok: unknown, error = 'invalid'): asserts ok {
  if (!ok) throw Error(error)
}
const meta = (name: string) => ({
  id: uid(),
  schemaVersion: 1 as const,
  name,
  description: '',
  category: '',
  tags: [] as string[],
  locked: false,
  favorite: false,
  source: 'Project',
  createdAt: Date.now(),
  updatedAt: Date.now(),
  notes: '',
})
export const token = (
  name: string,
  color: Color,
  kind: Kind = 'Global',
  role = 'Primary',
): Token => ({ ...meta(name), kind, role, space: 'srgb', color: structuredClone(color) })
export const theme = (name: string, mode: Theme['mode'] = 'Custom'): Theme => ({
  ...meta(name),
  mode,
  values: [],
  gradients: [],
})
export const empty = (): Book => ({
  id: uid(),
  name: 'Document',
  schemaVersion: 1,
  tokens: [],
  themes: [],
  gradients: [],
  refs: [],
  scopes: [],
})
export function uniqueName(name: string, a: { name: string }[]) {
  const used = new Set(a.map((t) => t.name.toLowerCase()))
  let s = name.trim().slice(0, 128) || 'Color',
    i = 2
  while (used.has(s.toLowerCase())) s = name.trim().slice(0, 118) + ' ' + i++
  return s
}
export function put(b: Book, v: Token) {
  return {
    ...b,
    tokens: b.tokens.some((t) => t.id === v.id)
      ? b.tokens.map((t) => (t.id === v.id ? { ...v, updatedAt: Date.now() } : t))
      : [...b.tokens, v],
  }
}
export function putTheme(b: Book, v: Theme) {
  return {
    ...b,
    themes: b.themes.some((t) => t.id === v.id)
      ? b.themes.map((t) => (t.id === v.id ? { ...v, updatedAt: Date.now() } : t))
      : [...b.themes, v],
  }
}
export function overrideValue(b: Book, themeId: string, token: string, v?: Value) {
  const t = b.themes.find((t) => t.id === themeId)
  ensure(t && !t.locked, 'locked')
  const values = t.values.filter((x) => x.token !== token)
  if (v) values.push({ token, color: v.color, derive: v.derive })
  return putTheme(b, { ...t, values })
}
export function link(b: Book, refs: Ref[]) {
  const keys = new Set(refs.map(key))
  return { ...b, refs: [...b.refs.filter((r) => !keys.has(key(r))), ...refs] }
}
