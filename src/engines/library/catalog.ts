import { z } from 'zod'
import { builtins, groups } from './collection'
import { definition, group, metadata, id, refs, uid, type Brush, type Group } from './definition'
export const orders = ['manual', 'name', 'recent', 'created', 'modified', 'category'] as const
export const sizes = [48, 64, 96, 128, 192] as const
export const views = ['both', 'stroke', 'tip', 'compact', 'grid'] as const
const unique = <T>(v: T[]) => v.length === new Set(v).size
export function validGroups(g: Group[]) {
  const parent = new Map(g.map((v) => [v.id, v.parent]))
  if (parent.size !== g.length) return false
  return g.every((v) => {
    let key = v.parent
    for (let i = 0; key; i++) {
      if (i > 15 || !parent.has(key) || v.id === key) return false
      key = parent.get(key)
    }
    return true
  })
}
export const catalog = z
  .strictObject({
    version: z.literal(1),
    items: z.array(definition).max(2048),
    groups: z.array(group).max(512),
    packs: z.array(metadata).max(512),
    favorites: z.array(id).max(2048),
    recent: z.array(id).max(30),
    order: z.enum(orders),
    view: z.enum(views),
    size: z.literal(sizes),
  })
  .refine((s) => {
    const ids = new Set(s.items.map((b) => b.id)),
      categories = new Set(s.groups.map((g) => g.id))
    return (
      ids.size === s.items.length &&
      validGroups(s.groups) &&
      categories.has('mine') &&
      unique(s.packs.map((p) => p.id)) &&
      s.items.every(
        (b) => categories.has(b.category) && (!b.builtIn || builtins.some((v) => v.id === b.id)),
      ) &&
      [s.recent, s.favorites].every((r) => unique(r) && r.every((k) => ids.has(k)))
    )
  })
export type Catalog = z.infer<typeof catalog>
export function initial(): Catalog {
  return {
    version: 1,
    items: builtins,
    groups,
    packs: [],
    favorites: [],
    recent: [],
    order: 'manual',
    view: 'both',
    size: 96,
  }
}
export const linked = (s: Catalog) => new Set(s.items.flatMap(refs))
export function remove(s: Catalog, ids: string[]) {
  const deleted = new Set(s.items.filter((b) => !b.builtIn && ids.includes(b.id)).map((b) => b.id))
  return {
    ...s,
    items: s.items.filter((b) => !deleted.has(b.id)),
    favorites: s.favorites.filter((k) => !deleted.has(k)),
    recent: s.recent.filter((k) => !deleted.has(k)),
  }
}
export const recent = (s: Catalog, k: string) =>
  [k, ...s.recent.filter((v) => v !== k)].slice(0, 30)
export function find(s: Catalog, query: string, filter: string) {
  const words = query
    .toLowerCase()
    .split(/[\s,#]+/)
    .filter(Boolean)
  const names = new Map(s.groups.map((g) => [g.id, g.name + ' ' + (g.ko ?? '')]))
  const rows = s.items.filter((b) => {
    if (!(
      filter === 'all' ||
      (filter === 'recent'
        ? s.recent.includes(b.id)
        : filter === 'favorites'
          ? s.favorites.includes(b.id)
          : filter === 'builtIn'
            ? b.builtIn
            : filter === 'user'
              ? !b.builtIn
              : filter === 'packs'
                ? !!b.pack
                : filter === b.category || filter === b.pack)
    ))
      return false
    const text = [b.name, b.ko, b.author, b.description, names.get(b.category), ...b.tags]
      .join(' ')
      .toLowerCase()
    return words.every((w) => text.includes(w))
  })
  const order = filter === 'recent' ? 'recent' : s.order
  const rank = new Map(s.recent.map((k, i) => [k, i]))
  if (order !== 'manual')
    rows.sort((a, b) => {
      switch (order) {
        case 'created':
          return b.createdAt - a.createdAt
        case 'modified':
          return b.updatedAt - a.updatedAt
        case 'name':
          return a.name.localeCompare(b.name)
        case 'category':
          return a.category.localeCompare(b.category)
        case 'recent':
          return (rank.get(a.id) ?? rank.size) - (rank.get(b.id) ?? rank.size)
      }
    })
  return rows
}
export function numbered(list: Brush[], title: string) {
  const names = new Set(list.map((b) => b.name.toLowerCase()))
  const base = title.trim().slice(0, 74)
  let name = base,
    i = 2
  while (names.has(name.toLowerCase())) name = base + ' ' + i++
  return name
}
export function duplicate(items: Brush[], b: Brush) {
  const now = Date.now()
  return {
    ...b,
    id: uid(),
    name: numbered(items, b.name),
    ko: undefined,
    builtIn: false,
    createdAt: now,
    updatedAt: now,
    revision: 1,
  }
}
export function shift<T>(arr: T[], i: number, n: number) {
  const out = arr.slice()
  if (i >= 0 && i + n >= 0 && i + n < arr.length) out.splice(i + n, 0, ...out.splice(i, 1))
  return out
}
