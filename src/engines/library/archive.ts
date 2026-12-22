import { z } from 'zod'
import { pack, unpack, type ZipPolicy } from '../file/project/compression'
import { check, MiB, type Entries } from '../file/project/limits'
import {
  definition,
  refs,
  group,
  id,
  metadata,
  slots,
  uid,
  validPixels,
  hasInk,
  type Brush,
  type Meta,
  type Asset,
} from './definition'
import { catalog, validGroups, orders, sizes, views, numbered, type Catalog } from './catalog'
const policy: ZipPolicy = {
  paths:
    /^(?:(?:manifest|categories|brush|library)\.json|brushes\/[\w-]{1,64}\.json|assets\/[\w-]{1,64}\.rgba|preview\.png)$/,
  min: 4,
  max: 4099,
  bytes: 192 * MiB,
}
const dim = z.number().int().min(1).max(4096)
const manifest = metadata.extend({
  format: z.enum(['BARA Brush', 'BARA Brush Pack']),
  schemaVersion: z.literal(1),
  application: z.literal('BARA CANVAS'),
  applicationVersion: z.string().max(48),
  requiredFeatures: z.array(z.literal('rgba8')).length(1),
  backup: z.boolean().optional(),
  brushes: z.array(id).min(1).max(2048),
  assets: z
    .array(
      z.strictObject({
        id,
        width: dim,
        height: dim,
        revision: z.number().int().positive(),
        byteLength: z.number().int().positive(),
      }),
    )
    .max(2048),
})
const prefs = z.strictObject({
  favorites: z.array(id).max(2048),
  recent: z.array(id).max(30),
  order: z.enum(orders),
  view: z.enum(views),
  size: z.literal(sizes),
  packs: z.array(metadata).max(512),
})
const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v))
const singleName = 'BARA Brush'
export const maxBytes = policy.bytes
export type Bundle = {
  manifest: z.infer<typeof manifest>
  items: Brush[]
  groups: Catalog['groups']
  assets: Asset[]
  prefs: z.infer<typeof prefs>
  size: number
}
export async function encode(
  s: Catalog,
  items: Brush[],
  info: Meta,
  one: boolean,
  read: (id: string) => Promise<Asset>,
  preview?: Uint8Array<ArrayBuffer>,
  signal?: AbortSignal,
) {
  check(items.length > 0 && (!one || items.length === 1))
  const files: Entries = {}
  const ids = items.map((b) => b.id)
  const assets = []
  let cost = 0
  for (const id of new Set(items.flatMap(refs))) {
    signal?.throwIfAborted()
    const a = await read(id),
      { width, height, revision } = a,
      byteLength = a.data.byteLength
    check(validPixels(a) && a.id === id)
    cost += byteLength
    check(cost <= policy.bytes, 'tooLarge')
    files['assets/' + id + '.rgba'] = new Uint8Array(a.data)
    assets.push({ id, width, height, revision, byteLength })
  }
  const header = manifest.parse({
    ...info,
    format: one ? singleName : 'BARA Brush Pack',
    schemaVersion: 1,
    application: 'BARA CANVAS',
    applicationVersion: '4.5.0-alpha',
    requiredFeatures: ['rgba8'],
    backup: !one && items.length === s.items.length,
    brushes: ids,
    assets,
  })
  files['manifest.json'] = bytes(header)
  const categories = new Set(items.map((b) => b.category))
  for (const k of categories) {
    const parent = s.groups.find((g) => g.id === k)?.parent
    if (parent) categories.add(parent)
  }
  files['categories.json'] = bytes(
    items.length === s.items.length ? s.groups : s.groups.filter((g) => categories.has(g.id)),
  )
  files['library.json'] = bytes({
    favorites: s.favorites.filter((k) => ids.includes(k)),
    recent: s.recent.filter((k) => ids.includes(k)),
    order: s.order,
    view: s.view,
    size: s.size,
    packs: s.packs.filter((p) => items.some((b) => b.pack === p.id)),
  })
  for (const b of items)
    files[one ? 'brush.json' : 'brushes/' + b.id + '.json'] = bytes(definition.parse(b))
  if (preview) files['preview.png'] = preview
  signal?.throwIfAborted()
  return pack(files, policy)
}
export async function decode(
  buffer: ArrayBuffer,
  one: boolean,
  signal?: AbortSignal,
): Promise<Bundle> {
  const files = await unpack(buffer, policy, signal),
    unused = new Set(Object.keys(files))
  const take = (name: string) => {
    check(unused.delete(name))
    return files[name]!
  }
  const json = (key: string) =>
    JSON.parse(new TextDecoder('utf8', { fatal: true }).decode(take(key)))
  const header = manifest.parse(json('manifest.json')),
    groups = z.array(group).max(512).parse(json('categories.json')),
    settings = prefs.parse(json('library.json'))
  check(
    (header.format === singleName) === one &&
      (!one || header.brushes.length === 1) &&
      validGroups(groups),
  )
  check(
    new Set(header.brushes).size === header.brushes.length &&
      new Set(header.assets.map((v) => v.id)).size === header.assets.length,
  )
  const items = header.brushes.map((k) => {
    const b = definition.parse(json(one ? 'brush.json' : 'brushes/' + k + '.json'))
    check(b.id === k && groups.some((g) => g.id === b.category))
    return b
  })
  const ids = new Set(items.flatMap(refs))
  check(ids.size === header.assets.length)
  let size = 0
  const assets = header.assets.map(({ id, width, height, byteLength, revision }) => {
    check(ids.has(id) && width * height * 4 === byteLength)
    const data = take('assets/' + id + '.rgba')
    check(data.byteLength === byteLength)
    size += byteLength
    const pixels = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength)
    check(hasInk(pixels))
    return { id, width, height, data: pixels, revision }
  })
  if (files['preview.png']) {
    const png = take('preview.png')
    check(png.length >= 24 && png[0] === 137 && png[1] === 80 && png[2] === 78 && png[3] === 71)
  }
  check(
    !unused.size &&
      new Set(settings.packs.map((v) => v.id)).size === settings.packs.length &&
      items.every((b) => !b.pack || settings.packs.some((p) => p.id === b.pack)) &&
      [settings.favorites, settings.recent].every((r) => r.length === new Set(r).size) &&
      [...settings.favorites, ...settings.recent].every((k) => header.brushes.includes(k)),
  )
  return {
    manifest: header,
    groups,
    items,
    assets,
    prefs: settings,
    size: size + buffer.byteLength,
  }
}
export const conflicts = ['both', 'skip', 'replace', 'copy'] as const
export function merge(
  s: Catalog,
  bundle: Bundle,
  mode: (typeof conflicts)[number],
  folder = false,
) {
  const { items, assets, manifest: m, prefs } = bundle
  const pack = metadata.parse({
    id: uid(),
    name: m.name,
    description: m.description,
    author: m.author,
    version: m.version,
    license: m.license,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
  })
  const groups = s.groups.slice(),
    list = s.items.slice(),
    folderId = uid()
  if (folder) groups.push({ id: folderId, name: m.name })
  for (const g of bundle.groups) if (!groups.some((v) => v.id === g.id)) groups.push(g)
  const newIds = new Map<string, string>(),
    added = assets.map((a) => {
      const id = uid()
      newIds.set(a.id, id)
      return { ...a, id }
    })
  const mapped = new Map<string, string>()
  const packs = s.packs.slice(),
    origins = new Map<string, string>()
  if (m.backup)
    for (const p of prefs.packs) {
      const conflict = packs.find((v) => v.id === p.id)
      const id = conflict && JSON.stringify(conflict) !== JSON.stringify(p) ? uid() : p.id
      if (!conflict || id !== p.id) packs.push({ ...p, id })
      origins.set(p.id, id)
    }
  for (const b of items) {
    const old =
      list.find((v) => v.id === b.id) ?? list.find((v) => v.name === b.name && s.items.includes(v))
    if (old && mode === 'skip') {
      mapped.set(b.id, old.id)
      continue
    }
    const replacing = old && mode === 'replace' && !old.builtIn
    const id = replacing
      ? old.id
      : mode === 'copy' || list.some((v) => v.id === b.id)
        ? uid()
        : b.id
    const next: Brush = {
      ...b,
      id,
      pack: m.backup ? (b.pack ? origins.get(b.pack) : undefined) : pack.id,
      builtIn: false,
      assets: {},
      name: replacing ? b.name : numbered(list, b.name),
      ko: undefined,
      category: folder ? folderId : b.category,
      revision: replacing ? old.revision + 1 : b.revision,
    }
    for (const k of slots) {
      const a = b.assets[k]
      if (a) next.assets[k] = newIds.get(a)!
    }
    mapped.set(b.id, id)
    if (replacing) list[list.indexOf(old)] = next
    else list.push(next)
  }
  const map = (ids: string[]) => ids.map((k) => mapped.get(k)!)
  const data = catalog.parse({
    ...s,
    items: list,
    groups,
    packs: list.some((b) => b.pack === pack.id) ? [...packs, pack] : packs,
    favorites: [...new Set([...s.favorites, ...map(prefs.favorites)])],
    recent: [...new Set([...map(prefs.recent), ...s.recent])].slice(0, 30),
    size: prefs.size,
    view: prefs.view,
    order: prefs.order,
  })
  return { data, added }
}
