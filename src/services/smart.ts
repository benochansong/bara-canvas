import { Command, type Action } from '../core/commands/layers'
import { createDocument, type RasterDocument } from '../core/document/model'
import { execute, markSaved } from '../core/history/timeline'
import { layerDefaults, type Layer } from '../core/layer/model'
import { plan } from '../core/layer/operations'
import { LayerTree } from '../core/layer/tree'
import { trimLinks } from '../core/layer/links'
import { active } from '../engines/blend/settings'
import { releaseDoc } from '../engines/file/importer'
import { deserialize } from '../engines/file/project/io'
import { check, MAX_DECODED } from '../engines/file/project/limits'
import {
  baseline,
  dependencies,
  smartLayer,
  uniqueAssets,
  type Asset,
  type SmartLayer,
  type Policy,
} from '../engines/smart/model'
import { child, prepare, replaceFrame, snapshot, framedPlacement } from '../engines/smart/resources'
import { current, useWorkspace, reconcile, type Tab } from '../stores/workspace'
import { imageIds, resources } from './resources'
const workspace = useWorkspace.getState
export const pathOf = (tab: Tab) => tab.owner?.path ?? []
export function instances(tab: Tab, asset: Asset) {
  return tab.doc.layers.filter(smartLayer).filter((l) => l.smart.asset.id === asset.id)
}
export function live(tab: Tab) {
  const t = workspace().tabs.find((t) => t.session === tab.session)
  check(
    t && !t.pending && t.doc.layers === tab.doc.layers && t.stateId === tab.stateId,
    'smartStale',
  )
  return t
}
function stage(tab: Tab, type: Action, doc: RasterDocument, selected = tab.selected) {
  check(imageIds(doc).size <= 64 && resources.bytes(doc) <= MAX_DECODED, 'tooLarge')
  const cmd = new Command(type, tab, { doc, selected })
  cmd.validate(tab)
  return cmd
}
export function publish(tab: Tab, type: Action, doc: RasterDocument, selected = tab.selected) {
  live(tab)
  check(workspace().record(tab.session, stage(tab, type, doc, selected)), 'smartStale')
}
export function change(tab: Tab, l: SmartLayer, next: Layer, op: Action) {
  publish(tab, op, { ...tab.doc, layers: tab.doc.layers.map((x) => (x === l ? next : x)) })
}
export function metadata(tab: Tab, a: Asset, next: Asset, op: Action) {
  const tree = new LayerTree(tab.doc.layers)
  const layers = tab.doc.layers.map((l) => {
    if (!smartLayer(l) || l.smart.asset.id !== a.id) return l
    check(tree.allowed(l), 'protectedLayer')
    return { ...l, smart: { ...l.smart, asset: next } }
  })
  publish(tab, op, { ...tab.doc, layers })
}
function instance(asset: Asset, resourceId: string): SmartLayer {
  const base: Layer = {
    ...layerDefaults(asset.name, asset.width, asset.height),
    type: 'image',
    resourceId,
  }
  return { ...base, smart: { asset, policy: 'fit', baseline: baseline(base), filters: [] } }
}
export function placement(tab: Tab, a: Asset, id: string, adjust?: (l: Layer) => Layer) {
  const base = framedPlacement(instance(a, id), tab.doc)
  const item = adjust ? adjust(base) : base
  const layer = { ...item, smart: { ...item.smart!, baseline: baseline(item) } }
  const stack = plan(tab.doc, tab.selected, { kind: 'insert', layer })!.after
  const { selected, ...patch } = stack
  return { doc: { ...tab.doc, ...patch }, selected }
}
export function selection(tab: Tab) {
  const tree = new LayerTree(tab.doc.layers),
    roots = tree.roots(tab.selected)
  check(
    roots.length && roots.every((l) => tree.allowed(l) && l.type !== 'background'),
    'smartUnavailable',
  )
  const members = roots.flatMap((l) => tree.branch(l)),
    ids = new Set(members.map((l) => l.id))
  const first = roots[0]!,
    siblings = tree.list(first.parentId),
    start = siblings.indexOf(first)
  const independent = (l: Layer): boolean =>
    l.blendMode === 'normal' &&
    !active(l.blending) &&
    (l.composition !== 'passThrough' || tree.list(l.id).every(independent))
  check(
    roots.every((l, i) => siblings[start + i] === l && (start === 0 || independent(l))) &&
      !tree.layers.some((l) => l.clip && ids.has(l.id) !== ids.has(l.clip.base)) &&
      !tab.doc.links?.some(
        (g) => g.ids.some((id) => ids.has(id)) && !g.ids.every((id) => ids.has(id)),
      ),
    'smartBoundary',
  )
  return { doc: child(tab.doc, members, first.name), ids, first }
}
export async function convert(tab: Tab, signal: AbortSignal) {
  const { doc } = tab,
    tree = new LayerTree(doc.layers),
    roots = tree.roots(tab.selected),
    l = roots[0]
  if (roots.length === 1 && l?.resourceId && !l.smart) {
    check(tree.allowed(l), 'protectedLayer')
    const inside = createDocument(
      { ...l, background: 'transparent', color: '#000000', resolution: doc.resolution },
      l.resourceId,
    )
    inside.metadata = doc.metadata
    const asset = await prepare(inside, signal, pathOf(tab))
    publish(tab, 'smartConvert', {
      ...doc,
      layers: doc.layers.map((v) =>
        v !== l
          ? v
          : {
              ...v,
              type: 'image',
              resourceId: l.resourceId!,
              smart: { asset, policy: 'fit', baseline: baseline(l), filters: [] },
            },
      ),
    })
    return
  }
  const { doc: inside, ids, first } = selection(tab)
  const asset = await prepare(inside, signal, pathOf(tab))
  const rid = resources.add(await snapshot(inside))
  try {
    const layer = { ...instance(asset, rid), parentId: first.parentId }
    const layers = doc.layers.flatMap((l) => (l === first ? [layer] : ids.has(l.id) ? [] : [l]))
    const links = trimLinks(doc.links, (id) => !ids.has(id))
    publish(tab, 'smartConvert', { ...doc, layers, links, activeLayerId: layer.id }, [layer.id])
  } catch (err) {
    resources.release(rid)
    throw err
  }
}
export function independentCopy(tab: Tab) {
  const { selected, ...after } = plan(tab.doc, tab.selected, { kind: 'duplicateLayer' })!.after
  const layers = after.layers.map((l) => {
    if (!selected.includes(l.id) || !smartLayer(l)) return l
    const asset: Asset = {
      ...l.smart.asset,
      id: crypto.randomUUID(),
      name: l.name,
      kind: 'embedded',
      revision: 1,
    }
    return { ...l, smart: { ...l.smart, asset, filters: structuredClone(l.smart.filters) } }
  })
  publish(tab, 'smartCopy', { ...tab.doc, ...after, layers }, selected)
}
export async function openContents(tab: Tab, a: Asset, signal: AbortSignal) {
  live(tab)
  const existing = workspace().tabs.find(
    (t) => t.owner?.parent === tab.session && t.owner.asset === a.id,
  )
  if (existing) {
    workspace().activate(existing.doc.id)
    return
  }
  const { doc, view } = await deserialize(a.content, signal)
  try {
    live(tab)
    const path = [...pathOf(tab), a.id]
    dependencies(uniqueAssets(doc.layers), path)
    check(doc.width === a.width && doc.height === a.height)
    workspace().add(doc, { view })
    workspace().patch(current(workspace())!.session, (t) => ({
      ...t,
      owner: { parent: tab.session, asset: a.id, path, revision: a.revision, source: a.content },
    }))
  } catch (error) {
    releaseDoc(doc)
    throw error
  }
}
export async function replacement(
  tab: Tab,
  l: SmartLayer,
  asset: Asset,
  inside: RasterDocument,
  ids: string[],
  policy?: Policy,
  all = true,
) {
  const tree = new LayerTree(tab.doc.layers),
    layers = tab.doc.layers.slice(),
    bitmaps = new Map<number, string>()
  for (const row of all ? instances(tab, l.smart.asset) : [l]) {
    check(tree.allowed(row, 'pixels') && tree.allowed(row, 'alpha'), 'protectedLayer')
    const fit = policy ?? (row.smart.policy === 'actual' ? 'fit' : row.smart.policy)
    const key = fit === 'fill' ? row.width / row.height : 0
    let rid = bitmaps.get(key)
    if (!rid) {
      check(ids.length < 64, 'tooLarge')
      rid = resources.add(await snapshot(inside, key ? row : undefined))
      ids.push(rid)
      bitmaps.set(key, rid)
    }
    const bitmap = resources.get(rid)
    layers[layers.indexOf(row)] = replaceFrame(row, rid, asset, fit, bitmap.width, bitmap.height)
  }
  return { ...tab.doc, layers }
}
// Stage all ancestors before publishing. A stale tab or a failed encode leaves every revision intact.
export async function saveContents(tab: Tab, signal: AbortSignal) {
  const acquired: string[] = [],
    staged = new Map<string, Tab>(),
    before = new Map<string, Tab>()
  let inner = tab
  try {
    while (inner.owner) {
      const owner = inner.owner,
        parent = workspace().tabs.find((t) => t.session === owner.parent)
      const target = parent?.doc.layers.find((l) => l.smart?.asset.id === owner.asset)
      check(
        parent &&
          parent.session !== tab.session &&
          !before.has(parent.session) &&
          smartLayer(target) &&
          target.smart.asset.revision === owner.revision &&
          (!owner.source || owner.source === target.smart.asset.content),
        'smartStale',
      )
      live(parent)
      before.set(parent.session, parent)
      const asset = await prepare(inner.doc, signal, pathOf(parent), {
        previous: target.smart.asset,
      })
      const doc = await replacement(parent, target, asset, inner.doc, acquired)
      const next = execute(parent, stage(parent, 'smartSave', doc))
      staged.set(inner.session, {
        ...markSaved(inner, inner, Date.now()),
        failed: false,
        recovered: false,
        owner: { ...owner, revision: asset.revision, source: asset.content },
      })
      staged.set(parent.session, next)
      inner = next
    }
    signal.throwIfAborted()
    live(tab)
    for (const prev of before.values()) live(prev)
    useWorkspace.setState((s) => ({
      tabs: s.tabs.map((old) => {
        const next = staged.get(old.session)
        return next ? reconcile(old, { ...next, view: old.view, smartPreview: undefined }) : old
      }),
    }))
    acquired.length = 0
  } finally {
    for (const id of acquired) resources.release(id)
  }
}
