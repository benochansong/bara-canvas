import { duplicateVector, mapVector } from '../vector/model'
import { LayerTree, requireLayer } from '../../core/layer/tree'
import { Chains } from '../../core/layer/clipping'
import { trimLinks, type Link } from '../../core/layer/links'
import { type Layer, layerDefaults, MAX_NODES } from '../../core/layer/model'
import { cloneEffects } from '../../core/layer/effects'
import { copyStyle } from '../styles/model'
import { type Asset, uniqueAssets } from '../smart/model'
import { mapMask, type AlphaMask } from './mask'
import { extent } from '../file/output'
import type { RasterDocument } from '../../core/document/model'
import { identity, matrix, transformed, type Matrix } from '../transform/matrix'
import { positions, formatName, type Settings } from './arrays'
import type { Tab } from '../../stores/workspace'
import type { Bounds } from '../../core/types/geometry'
export type Fragment = {
  doc: RasterDocument
  box: Bounds
  visual: Bounds
  session: string
  broken: boolean
}
export function fragment(tab: Tab, whole = false): Fragment {
  const { doc } = tab,
    tree = new LayerTree(doc.layers)
  const roots = whole ? tree.list(null) : tree.roots(tab.selected)
  const block = roots.flatMap((l) => tree.branch(l)),
    ids = new Set(block.map((l) => l.id))
  requireLayer(
    block.some((l) => l.type !== 'group'),
    'noPixels',
  )
  const links = trimLinks(doc.links, (id) => ids.has(id))
  let broken = !!doc.links?.some(
    (g) => g.ids.some((id) => ids.has(id)) && !g.ids.every((id) => ids.has(id)),
  )
  const layers = block.map((l) => {
    let item = l
    if (l.parentId && !ids.has(l.parentId)) item = { ...item, parentId: null }
    if (l.clip && !ids.has(l.clip.base)) {
      item = { ...item, clip: undefined }
      broken = true
    }
    return item
  })
  return {
    doc: {
      ...doc,
      layers,
      links,
      marquee: whole ? doc.marquee : undefined,
      comps: whole ? doc.comps : undefined,
      activeComp: whole ? doc.activeComp : undefined,
      activeLayerId: ids.has(doc.activeLayerId) ? doc.activeLayerId : layers.at(-1)!.id,
    },
    session: tab.session,
    box: extent(layers.map((l) => ({ ...l, style: undefined }))),
    visual: extent(layers),
    broken,
  }
}
function linkCopies(
  links: Link[] | undefined,
  ids: Map<string, string>,
  linkIds = new Map<string, string>(),
) {
  return links?.map((g) => {
    if (!linkIds.has(g.id)) linkIds.set(g.id, crypto.randomUUID())
    return {
      ...g,
      id: linkIds.get(g.id)!,
      ids: g.ids.map((id) => ids.get(id)!),
      reference: ids.get(g.reference)!,
    }
  })
}
export function remap(
  layers: Layer[],
  mode: Settings['mode'],
  assets = new Map<string, Asset>(),
  clips = true,
) {
  const ids = new Map<string, string>(layers.map((l) => [l.id, crypto.randomUUID()])),
    aliases = new Map<string, Asset>()
  const next = layers.map((l): Layer => {
    const a = l.smart?.asset
    if (a && !aliases.has(a.id)) {
      const existing = assets.get(a.id)
      const fork = mode === 'independent' || (existing && existing.content !== a.content)
      aliases.set(a.id, fork ? { ...a, id: crypto.randomUUID(), revision: 1, kind: 'embedded' } : a)
    }
    const smart =
      l.smart && mode !== 'regular'
        ? {
            ...l.smart,
            asset: aliases.get(l.smart.asset.id)!,
            filters: l.smart.filters.map((f) => ({ ...f, id: crypto.randomUUID() })),
          }
        : undefined
    const clip =
      clips && l.clip && ids.has(l.clip.base)
        ? { ...l.clip, base: ids.get(l.clip.base)! }
        : undefined
    return {
      ...l,
      id: ids.get(l.id)!,
      parentId: l.parentId ? (ids.get(l.parentId) ?? null) : null,
      clip,
      smart,
      vectorMask: l.vectorMask && duplicateVector(l.vectorMask),
      pasteMask: l.pasteMask && { ...l.pasteMask, id: crypto.randomUUID() },
      effects: cloneEffects(l.effects),
      style: l.style && copyStyle(l.style),
      createdAt: Date.now(),
      modifiedAt: Date.now(),
    }
  })
  return { layers: next, ids }
}
export function duplicateDocument(doc: RasterDocument, name: string, keep = true) {
  const { layers, ids } = remap(doc.layers, keep ? 'independent' : 'regular'),
    groups = new Map<string, string>()
  const links = linkCopies(doc.links, ids, groups)
  const comps = doc.comps?.map((c) => {
    for (const id of Object.keys(c.states)) if (!ids.has(id)) ids.set(id, crypto.randomUUID())
    return {
      ...c,
      id: crypto.randomUUID(),
      links: linkCopies(c.links, ids, groups),
      states: Object.fromEntries(
        Object.entries(c.states).map(([id, v]) => [
          ids.get(id)!,
          { ...v, clip: v.clip ? { ...v.clip, base: ids.get(v.clip.base)! } : v.clip },
        ]),
      ),
    }
  })
  return {
    ...doc,
    id: crypto.randomUUID(),
    projectId: crypto.randomUUID(),
    name,
    layers,
    marquee: doc.marquee && {
      ...doc.marquee,
      alphaSource: ids.get(doc.marquee.alphaSource ?? ''),
      previousAlphaSource: ids.get(doc.marquee.previousAlphaSource ?? ''),
      saved: doc.marquee.saved.map((slot) => ({
        ...slot,
        alphaSource: ids.get(slot.alphaSource ?? ''),
      })),
    },
    links,
    comps,
    activeComp: comps?.find((_, i) => doc.comps![i]?.id === doc.activeComp)?.id,
    activeLayerId: ids.get(doc.activeLayerId)!,
    dirty: true,
    lastSavedAt: null,
    savedRevision: null,
    revision: 1,
    createdAt: Date.now(),
    modifiedAt: Date.now(),
  }
}
export function mapped(l: Layer, m: Matrix, doc: RasterDocument) {
  if (l.type === 'group')
    return {
      ...l,
      width: doc.width,
      height: doc.height,
      vectorMask: l.vectorMask && mapVector(l.vectorMask, m),
      pasteMask: l.pasteMask && mapMask(l.pasteMask, m),
    }
  if (m === identity && l.type !== 'background') return l
  const next = transformed(l, m)
  return l.vectorMask && !l.vectorMask.linked
    ? { ...next, vectorMask: mapVector(l.vectorMask, m) }
    : next
}
export function assemble(
  tab: Tab,
  part: Fragment,
  options: {
    delta?: Matrix
    settings?: Settings
    mask?: AlphaMask
    mode?: Settings['mode']
    name?: string
  } = {},
) {
  const { doc } = tab,
    source = part.doc,
    s = options.settings,
    tree = new LayerTree(doc.layers),
    single = source.layers.find((l) => l.resourceId)
  const slots = s
    ? positions(s, part.box, single ? matrix(single) : identity)
    : [{ m: options.delta ?? identity, index: 0, row: 0, col: 0, angle: 0, original: false }]
  const group =
    options.mask || s?.group
      ? {
          ...layerDefaults(options.name ?? 'Group', doc.width, doc.height),
          type: 'group' as const,
          resourceId: null,
          composition: 'isolated' as const,
          pasteMask: options.mask,
        }
      : undefined
  const original = slots.some((v) => v.original),
    same = part.session === tab.session
  const ids = new Set(source.layers.map((l) => l.id))
  const target = tree.get(doc.activeLayerId)
  const anchor = new Chains(tree)
    .chain(
      tree
        .ancestors(target)
        .reverse()
        .find((v) => ids.has(v.id) && same) ?? target,
    )
    .at(-1)!
  const parentId = anchor.parentId
  if (parentId) requireLayer(tree.allowed(tree.get(parentId)), 'protectedLayer')
  requireLayer(!original || same)
  if (original) {
    requireLayer(
      !part.broken && !tree.layers.some((l) => l.clip && ids.has(l.clip.base) !== ids.has(l.id)),
      'partialClip',
    )
    for (const row of source.layers) {
      const l = tree.get(row.id)
      requireLayer(tree.allowed(l, 'position') && tree.allowed(l, 'transform'), 'protectedLayer')
      requireLayer(row.parentId || l.parentId === parentId, 'sameParent')
    }
  }
  const total =
    doc.layers.length + source.layers.length * (slots.length - Number(original)) + Number(!!group)
  requireLayer(total <= MAX_NODES, 'tooLarge')
  const block: Layer[] = [],
    selected: string[] = [],
    links = [...(doc.links ?? [])]
  const assets = new Map(uniqueAssets(doc.layers).map((a) => [a.id, a]))
  const common = !same && s?.mode !== 'regular' ? remap(source.layers, 'independent') : undefined
  const imported = common ? common.layers : source.layers
  const sourceLinks = common ? linkCopies(source.links, common.ids) : source.links
  for (const slot of slots) {
    const copy = slot.original
      ? undefined
      : remap(imported, options.mode ?? s?.mode ?? 'shared', assets, s?.clipping ?? true)
    if (copy && s?.links !== false) links.push(...(linkCopies(sourceLinks, copy.ids) ?? []))
    for (const row of copy?.layers ?? source.layers) {
      const l = mapped(row, slot.m, doc)
      if (!l.parentId) {
        selected.push(l.id)
        block.push({
          ...l,
          parentId: group?.id ?? parentId,
          name: s && !slot.original ? formatName(s, slot, l.name) : l.name,
        })
      } else block.push(l)
    }
  }
  if (group) {
    block.push({ ...group, parentId })
    selected.splice(0, selected.length, group.id)
  }
  const keep = (l: Layer) => !original || !ids.has(l.id)
  const index = doc.layers.slice(0, doc.layers.indexOf(anchor) + 1).filter(keep).length
  const layers = doc.layers.filter(keep)
  layers.splice(index, 0, ...block)
  requireLayer(uniqueAssets(layers).length <= 64, 'tooLarge')
  new Chains(new LayerTree(layers))
  return {
    doc: {
      ...doc,
      layers,
      links: links.length ? links : undefined,
      activeLayerId: selected.at(-1)!,
    },
    selected,
  }
}
