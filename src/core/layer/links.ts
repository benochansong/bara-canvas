import { z } from 'zod'
import type { RasterDocument } from '../document/model'
import type { Layer } from './model'
import { LayerTree, requireLayer } from './tree'

export const linkSchema = z.strictObject({
  id: z.uuid(),
  name: z.string().trim().min(1).max(128),
  ids: z.array(z.uuid()).min(2).max(1024),
  reference: z.uuid(),
  enabled: z.boolean(),
  type: z.literal('motion'),
  policy: z.enum(['move', 'transform']),
  createdAt: z.int().nonnegative(),
  modifiedAt: z.int().nonnegative(),
  revision: z.int().positive(),
})
export const linksSchema = z.array(linkSchema).max(512)
export type Link = z.infer<typeof linkSchema>
export type LinkEdit =
  | { op: 'linkLayers' | 'unlinkLayers' | 'unlinkActive' | 'unlinkGroup' | 'clearLinks' }
  | { op: 'updateLink'; groupId?: string; name: string; policy: Link['policy']; enabled: boolean }

export function linkIndex(links?: Link[], tree?: LayerTree) {
  const map = new Map<string, Link>(),
    groups = new Set<string>()
  for (const g of links ?? []) {
    requireLayer(!groups.has(g.id) && g.ids.length >= 2 && g.ids.includes(g.reference), 'badLink')
    groups.add(g.id)
    for (const id of g.ids) {
      requireLayer(!map.has(id) && (!tree || tree.byId.has(id)), 'badLink')
      map.set(id, g)
    }
  }
  return map
}
function revise(g: Link, ids: string[]): Link {
  return {
    ...g,
    ids,
    reference: ids.includes(g.reference) ? g.reference : ids[0]!,
    modifiedAt: Date.now(),
    revision: g.revision + 1,
  }
}
export function trimLinks(links: Link[] | undefined, keep: (id: string) => boolean) {
  if (!links) return
  const next: Link[] = []
  for (const g of links) {
    const ids = g.ids.filter(keep)
    if (ids.length > 1) next.push(ids.length === g.ids.length ? g : revise(g, ids))
  }
  return next.length
    ? next.every((g, i) => g === links[i]) && next.length === links.length
      ? links
      : next
    : undefined
}
export function copyLinks(links: Link[] | undefined, ids: Map<string, string>) {
  if (!links) return
  const added: Link[] = []
  for (const g of links) {
    const members = g.ids.flatMap((id) => (ids.has(id) ? [ids.get(id)!] : []))
    if (members.length < 2) continue
    added.push({
      ...g,
      id: crypto.randomUUID(),
      name: g.name.slice(0, 120) + ' (2)',
      ids: members,
      reference: ids.get(g.reference) ?? members[0]!,
      createdAt: Date.now(),
      modifiedAt: Date.now(),
      revision: 1,
    })
  }
  return added.length ? [...links, ...added] : links
}
// Document ownership is implicit in the containing document. Remap comp snapshots with the same table.
export function forkLinks(d: RasterDocument) {
  const ids = new Map<string, string>()
  function fork(g: Link) {
    if (!ids.has(g.id)) ids.set(g.id, crypto.randomUUID())
    return { ...g, id: ids.get(g.id)! }
  }
  return {
    ...d,
    links: d.links?.map(fork),
    comps: d.comps?.map((c) => ({ ...c, links: c.links?.map(fork) })),
  }
}
export function editLinks(doc: RasterDocument, selected: string[], edit: LinkEdit) {
  const tree = new LayerTree(doc.layers),
    index = linkIndex(doc.links, tree)
  const ids = [
    ...new Set(
      edit.op === 'unlinkActive' || edit.op === 'unlinkGroup' || edit.op === 'updateLink'
        ? [doc.activeLayerId]
        : selected,
    ),
  ]
  const groups = new Set(ids.flatMap((id) => (index.has(id) ? [index.get(id)!] : [])))
  const group =
      edit.op === 'updateLink' && edit.groupId
        ? doc.links?.find((g) => g.id === edit.groupId)
        : [...groups][0],
    all = doc.links ?? []
  const guard = (id: string) => requireLayer(tree.allowed(tree.get(id)), 'protectedLayer')
  if (edit.op === 'linkLayers') {
    requireLayer(
      ids.length >= 2 &&
        ids.every((id) =>
          tree.branch(tree.get(id)).some((l) => l.resourceId || l.type === 'raster'),
        ),
      'badLink',
    )
    const members = [...new Set([...groups].flatMap((g) => g.ids).concat(ids))]
    if (groups.size === 1 && group?.ids.length === members.length) return doc
    members.forEach(guard)
    const now = Date.now()
    const fresh: Link = group
      ? revise(group, members)
      : {
          id: crypto.randomUUID(),
          name: 'Link ' + (all.length + 1),
          type: 'motion',
          reference: ids[0]!,
          ids: members,
          policy: 'transform',
          enabled: true,
          createdAt: now,
          modifiedAt: now,
          revision: 1,
        }
    return { ...doc, links: [...all.filter((g) => !groups.has(g)), fresh] }
  }
  if (edit.op === 'clearLinks') {
    if (!all.length) return doc
    index.forEach((_, id) => guard(id))
    return { ...doc, links: undefined }
  }
  requireLayer(group, 'badLink')
  if (edit.op === 'updateLink') {
    group.ids.forEach(guard)
    const name = edit.name.trim()
    requireLayer(name && name.length <= 128, 'invalidName')
    if (group.name === name && group.enabled === edit.enabled && group.policy === edit.policy)
      return doc
    const next = linkSchema.parse({
      ...revise(group, group.ids),
      name,
      policy: edit.policy,
      enabled: edit.enabled,
    })
    return { ...doc, links: all.map((g) => (g === group ? next : g)) }
  }
  const remove = new Set(edit.op === 'unlinkGroup' ? group.ids : ids)
  for (const g of groups) g.ids.forEach(guard)
  return { ...doc, links: trimLinks(doc.links, (id) => !remove.has(id)) }
}
export function resolveLinks(
  tree: LayerTree,
  selected: string[],
  links?: Link[],
  independent?: string[],
  transform = false,
) {
  const ids = new Set(selected)
  if (links?.length) {
    const map = linkIndex(links, tree)
    for (const id of ids) {
      const group = map.get(id)
      if (
        !group?.enabled ||
        independent?.includes(group.id) ||
        (transform && group.policy === 'move')
      )
        continue
      for (const other of group.ids) ids.add(other)
    }
  }
  return tree.roots([...ids])
}
export function motionSets(
  tree: LayerTree,
  roots: Layer[],
  links?: Link[],
  independent?: string[],
) {
  const groups = linkIndex(links),
    sets = new Map<string, Layer[]>()
  for (const r of roots) {
    const g = groups.get(r.id),
      key = g?.enabled && !independent?.includes(g.id) ? g.id : r.id
    const list = sets.get(key) ?? []
    list.push(...tree.branch(r).filter((l) => l.resourceId))
    sets.set(key, list)
  }
  return [...sets.values()]
}
