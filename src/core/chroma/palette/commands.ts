import {
  ancestors,
  check,
  copyItems,
  copyPalette,
  folder,
  ordered,
  palette,
  protectedItem,
  revise,
  visible,
  type Palette,
  type Swatch,
  type Scope,
  type Group,
} from './model'
export const insert = (
  p: Palette,
  items: Swatch[],
  to: string | null = null,
  at = p.swatches.length,
) => {
  check(!ancestors(p, to).some((g) => g.locked || g.deleted), 'locked')
  const list = p.swatches.slice()
  list.splice(at, 0, ...items.map((s) => ({ ...s, groupId: to })))
  return revise(p, { swatches: list })
}
export function modify(p: Palette, ids: string[], patch: Partial<Swatch>, unlock = false) {
  const set = new Set(ids)
  if (patch.groupId)
    check(!ancestors(p, patch.groupId).some((g) => g.locked || g.deleted), 'locked')
  return revise(p, {
    swatches: p.swatches.map((s) => {
      if (!set.has(s.id)) return s
      check(!protectedItem(p, unlock ? { ...s, locked: false } : s), 'locked')
      return { ...s, ...patch, updatedAt: Date.now() }
    }),
  })
}
export function place(p: Palette, ids: string[], before?: string, to?: string | null) {
  const next = modify(p, ids, to === undefined ? {} : { groupId: to })
  const set = new Set(ids)
  if (before && set.has(before)) return p
  const keep = next.swatches.filter((s) => !set.has(s.id))
  keep.splice(
    before ? keep.findIndex((s) => s.id === before) : keep.length,
    0,
    ...next.swatches.filter((s) => set.has(s.id)),
  )
  return revise(p, { swatches: keep })
}
export function mergeSwatches(p: Palette, ids: string[]) {
  const set = new Set(ids),
    list = p.swatches.filter((s) => set.has(s.id)),
    first = list[0]
  check(first && list.length > 1 && !list.some((s) => protectedItem(p, s)), 'locked')
  const keep = modify(p, [first.id], {
    aliases: [...new Set(list.flatMap((s) => [s.id, ...s.aliases]))].filter(
      (id) => id !== first.id,
    ),
    tags: [...new Set(list.flatMap((s) => [...s.tags, s.role, s.name]))],
  })
  return modify(
    keep,
    list.slice(1).map((c) => c.id),
    { deleted: Date.now() },
  )
}
export function groupEdit(p: Palette, id: string, patch: Partial<Group>) {
  const g = p.groups.find((g) => g.id === id)
  check(g && !protectedItem(p, patch.locked === false ? { ...g, locked: false } : g), 'locked')
  if (patch.parent)
    check(!ancestors(p, patch.parent).some((a) => a.id === id || a.locked || a.deleted), 'cycle')
  const next = revise(p, { groups: p.groups.map((x) => (x === g ? { ...x, ...patch } : x)) })
  ancestors(next, id)
  return next
}
export function subtree(p: Palette, id: string) {
  const groups = p.groups.filter(
    (g) => g.id === id || ancestors(p, g.parent).some((a) => a.id === id),
  )
  const set = new Set(groups.map((g) => g.id))
  return { groups, swatches: p.swatches.filter((s) => s.groupId && set.has(s.groupId)) }
}
export function deleteGroup(p: Palette, id: string, to?: string | null) {
  const { groups, swatches } = subtree(p, id)
  check(!groups.some((g) => g.id === to || g.locked) && !swatches.some((s) => s.locked), 'locked')
  if (to !== undefined) {
    const ids = p.swatches.filter((s) => s.groupId === id).map((s) => s.id)
    p = modify(p, ids, { groupId: to })
    for (const g of groups) if (g.parent === id) p = groupEdit(p, g.id, { parent: to })
  }
  return groupEdit(p, id, { deleted: Date.now() })
}
export function cloneGroup(p: Palette, id: string) {
  const branch = subtree(p, id)
  const copy = copyPalette({ ...p, groups: branch.groups, swatches: branch.swatches }, 'user')
  const root = copy.groups[branch.groups.findIndex((g) => g.id === id)]!
  root.parent = branch.groups.find((g) => g.id === id)!.parent
  root.name = (root.name + ' Copy').slice(0, 128)
  return revise(p, {
    groups: [...p.groups, ...copy.groups],
    swatches: [...p.swatches, ...copy.swatches],
  })
}
export function mergePalettes(p: Palette, source: Palette) {
  const root = folder(source.name)
  const copy = copyPalette(source, 'user')
  return revise(p, {
    groups: [...p.groups, root, ...copy.groups.map((g) => ({ ...g, parent: g.parent ?? root.id }))],
    swatches: [
      ...p.swatches,
      ...copy.swatches.map((s) => ({ ...s, groupId: s.groupId ?? root.id })),
    ],
  })
}
export function split(p: Palette, ids: string[], name: string, scope: Scope) {
  const set = new Set(ids)
  const list = visible(p).filter((s) => set.has(s.id))
  check(list.length)
  return [modify(p, ids, { deleted: Date.now() }), palette(name, scope, copyItems(list))] as const
}
export function purge(p: Palette, ids?: string[]) {
  const match = (x: { deleted?: number; id: string }) => x.deleted && (!ids || ids.includes(x.id))
  const drop = new Set(
    p.groups.filter((g) => match(g) || ancestors(p, g.parent).some(match)).map((g) => g.id),
  )
  return revise(p, {
    groups: ordered(p.groups.filter((g) => !drop.has(g.id))),
    swatches: ordered(p.swatches.filter((c) => !match(c) && !drop.has(c.groupId ?? ''))),
  })
}
export function reorder<T>(list: T[], i: number, d: number) {
  const next = list.slice()
  if (i >= 0 && i + d >= 0 && i + d < list.length) next.splice(i + d, 0, next.splice(i, 1)[0]!)
  return next
}
