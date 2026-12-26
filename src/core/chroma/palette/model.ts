import { z } from 'zod'
import { spaces, type Color } from '../math'
import { hex } from '../text'
import { harmonySchema, key } from '../harmony/model'
const id = z.string().regex(/^[\w-]{1,96}$/),
  title = z.string().trim().min(1).max(128),
  note = z.string().max(2048),
  tags = z.array(title).max(128),
  time = z.int().nonnegative()
const common = {
  id,
  name: title,
  locked: z.boolean(),
  favorite: z.boolean(),
  deleted: time.optional(),
  order: time,
  createdAt: time,
  updatedAt: time,
}
const coord = z.number().min(-128).max(128)
const color = z.strictObject({ v: z.tuple([coord, coord, coord]), a: z.number().min(0).max(1) })
export const swatchSchema = z.strictObject({
  ...common,
  color,
  colorSpace: z.enum(spaces),
  role: title,
  tags,
  description: note,
  groupId: id.nullable(),
  family: title.optional(),
  weight: z.number().min(0).max(10000),
  locks: z.array(title).max(6),
  origin: id.optional(),
  aliases: z.array(id).max(50000),
  theme: z.enum(['light', 'dark', 'both']),
})
const group = z.strictObject({ ...common, parent: id.nullable(), folded: z.boolean() })
const properties = {
  tags,
  description: note,
  category: title,
  space: z.enum(spaces),
  brand: z.boolean(),
  guide: note,
  example: note,
}
export const paletteSchema = z
  .strictObject({
    ...common,
    ...properties,
    schemaVersion: z.literal(1),
    scope: z.enum(['builtin', 'user', 'project']),
    source: title,
    metadata: z.record(title, note),
    thumbnail: z.array(color).max(12),
    swatches: z.array(swatchSchema).max(50000),
    groups: z.array(group).max(1000),
    harmony: harmonySchema.optional(),
  })
  .refine((p) => {
    const byId = new Map(p.groups.map((g) => [g.id, g]))
    if (
      byId.size !== p.groups.length ||
      new Set(p.swatches.map((s) => s.id)).size !== p.swatches.length
    )
      return false
    for (const g of p.groups) {
      let v = g.parent,
        depth = 0
      while (v) {
        if (++depth > 32 || !byId.has(v)) return false
        v = byId.get(v)!.parent
      }
    }
    return p.swatches.every((s) => !s.groupId || byId.has(s.groupId))
  })
export const bookSchema = z
  .array(paletteSchema)
  .max(1000)
  .refine(
    (a) =>
      new Set(a.map((p) => p.id)).size === a.length &&
      a.reduce((n, p) => n + p.swatches.length, 0) <= 100000,
  )
export const projectSchema = bookSchema.refine(
  (a) =>
    a.every((p) => p.scope === 'project') &&
    new TextEncoder().encode(JSON.stringify(a)).length <= 6 * 1024 ** 2,
)
export type Palette = z.infer<typeof paletteSchema>
export type Swatch = z.infer<typeof swatchSchema>
export type Group = z.infer<typeof group>
export type Scope = 'user' | 'project'
export const base = (name: string, order = 0) => ({
  id: key(),
  name: name.trim().slice(0, 128),
  createdAt: Date.now(),
  updatedAt: Date.now(),
  order,
  locked: false,
  favorite: false,
})
export const folder = (name: string, parent: string | null = null): Group => ({
  ...base(name),
  parent,
  folded: false,
})
export const swatch = (
  color: Color,
  name = hex(color, color.a !== 1),
  role = 'Custom',
): Swatch => ({
  ...base(name),
  color,
  role,
  colorSpace: 'srgb',
  groupId: null,
  tags: [],
  description: '',
  weight: 1,
  locks: [],
  aliases: [],
  theme: 'both',
})
export const palette = (name: string, scope: Scope = 'user', swatches: Swatch[] = []): Palette => ({
  ...base(name),
  schemaVersion: 1,
  scope,
  source: 'Chroma',
  description: '',
  tags: [],
  category: 'Custom',
  space: 'srgb',
  swatches: swatches.map((s, order) => ({ ...s, order })),
  groups: [],
  thumbnail: swatches.slice(0, 8).map((s) => s.color),
  metadata: {},
  brand: false,
  guide: '',
  example: '',
})
export function check(ok: unknown, error = 'invalid'): asserts ok {
  if (!ok) throw Error(error)
}
export const strings = (text: string) => [
  ...new Set(
    text
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean),
  ),
]
export function ancestors(p: Palette, id: string | null) {
  const list: Group[] = []
  while (id) {
    const g = p.groups.find((g) => g.id === id)
    check(g && !list.includes(g) && list.length < 32)
    list.push(g)
    id = g.parent
  }
  return list
}
export const protectedItem = (p: Palette, s?: Swatch | Group) =>
  p.scope === 'builtin' ||
  p.locked ||
  (!!s && (s.locked || ancestors(p, 'parent' in s ? s.parent : s.groupId).some((g) => g.locked)))
export const visible = (p: Palette) =>
  p.swatches.filter((s) => !s.deleted && !ancestors(p, s.groupId).some((g) => g.deleted))
export const ordered = <T extends { order: number }>(a: T[]) =>
  a.map((s, order) => (s.order === order ? s : { ...s, order }))
export function revise(p: Palette, part: Partial<Palette>, unlock = false) {
  check(p.scope !== 'builtin' && (!p.locked || unlock), 'locked')
  const n = { ...p, ...part, updatedAt: Date.now() }
  if (part.swatches) n.swatches = ordered(n.swatches)
  if (part.groups) n.groups = ordered(n.groups)
  n.thumbnail = visible(n)
    .slice(0, 8)
    .map((c) => c.color)
  return n
}
export function copyItems(items: Swatch[], groupId: string | null = null) {
  return items.map((s) => ({
    ...s,
    id: key(),
    origin: s.id,
    aliases: [],
    groupId,
    deleted: undefined,
  }))
}
export function copyPalette(p: Palette, scope: Scope, name = p.name): Palette {
  const map = new Map(p.groups.map((g) => [g.id, key()])),
    remap = (id: string | null) => (id ? map.get(id)! : null)
  return {
    ...p,
    ...base(name),
    scope,
    groups: p.groups.map((g) => ({ ...g, id: remap(g.id)!, parent: remap(g.parent) })),
    swatches: p.swatches.map((s) => ({ ...s, origin: s.id, id: key(), groupId: remap(s.groupId) })),
  }
}
