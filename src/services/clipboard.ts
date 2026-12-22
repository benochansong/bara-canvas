import { maskActive } from '../stores/brush'
import { painted } from '../engines/render/effects'
import { LayerTree } from '../core/layer/tree'
import { type RasterDocument } from '../core/document/model'
import { layerDefaults, type Layer } from '../core/layer/model'
import { plan } from '../core/layer/operations'
import { type Action } from '../core/commands/layers'
import { useWorkspace, type Tab } from '../stores/workspace'
import { resources, imageIds, ownedIds } from './resources'
import { assemble, duplicateDocument, fragment, type Fragment } from '../engines/clipboard/transfer'
import { midpoint, type Settings } from '../engines/clipboard/arrays'
import { coverage, maskBounds, splitAlpha, applyMask } from '../engines/clipboard/mask'
import { type Point } from '../core/types/geometry'
import { center, getVisibleDocumentBounds } from '../engines/render/coordinates'
import { extent, render } from '../engines/file/output'
import { framed } from '../engines/image/scan'
import { releaseDoc } from '../engines/file/importer'
import { openSource, prepare, snapshot } from '../engines/smart/resources'
import { baseline, dependencies, uniqueAssets } from '../engines/smart/model'
import { check, MAX_DECODED } from '../engines/file/project/limits'
import {
  identity,
  mul,
  scale,
  translate,
  matrix,
  inverse,
  project,
} from '../engines/transform/matrix'
import { applyMatrix, targets } from '../engines/transform/selection'
import { makePreview } from '../engines/file/project/preview'
import { live, publish, pathOf } from './smart'
import { rememberClip, writeSystem, type Incoming } from './clipHistory'
import { receipt, notice } from './lifecycle'
import { messages } from '../i18n'
export const cursor = new Map<string, Point>()
export const signal = () => new AbortController().signal
function validate(doc: RasterDocument) {
  check(
    resources.bytes(doc) <= MAX_DECODED &&
      imageIds(doc).size <= 64 &&
      uniqueAssets(doc.layers).length <= 64,
    'tooLarge',
  )
  new LayerTree(doc.layers)
}
function commit(tab: Tab, type: Action, out: { doc: RasterDocument; selected: string[] }) {
  validate(out.doc)
  const previous = ownedIds(tab),
    added = [...imageIds(out.doc)].filter((id) => !previous.has(id))
  for (const a of uniqueAssets(out.doc.layers))
    if (pathOf(tab).length) dependencies([a], pathOf(tab))
  for (const id of added) resources.retain(id)
  try {
    publish(tab, type, out.doc, out.selected)
  } catch (e) {
    for (const id of added) resources.release(id)
    throw e
  }
}
export function addDocument(doc: RasterDocument) {
  validate(doc)
  for (const id of imageIds(doc)) resources.retain(id)
  useWorkspace.getState().add(doc)
}
function img(doc: RasterDocument, resourceId: string, x = 0, y = 0, name = doc.name): Layer {
  const { width, height } = resources.get(resourceId)
  return { ...layerDefaults(name, width, height), type: 'image', resourceId, x, y }
}
function asPart(doc: RasterDocument, l: Layer, box = extent([l])): Fragment {
  return {
    doc: {
      ...doc,
      marquee: undefined,
      layers: [l],
      links: undefined,
      comps: undefined,
      activeComp: undefined,
      activeLayerId: l.id,
    },
    box,
    visual: box,
    broken: false,
    session: '',
  }
}
function finalAlpha(tab: Tab) {
  const m = tab.doc.marquee
  return (
    !!m?.active &&
    m.active === tab.selectionMask?.pixels &&
    m.alphaSource === tab.doc.activeLayerId &&
    tab.selected.length === 1
  )
}
async function single(tab: Tab, whole: boolean, ids: string[]) {
  const full = whole ? tab.doc : fragment(tab).doc
  const mask = tab.selectionMask
  const g = render(full)
  try {
    if (mask) applyMask(g, mask, !whole && finalAlpha(tab))
    const b = mask ? maskBounds(mask) : { ...full, x: 0, y: 0 }
    const x = Math.max(0, Math.floor(b.x)),
      y = Math.max(0, Math.floor(b.y))
    const width = Math.min(full.width, Math.ceil(b.x + b.width)) - x,
      height = Math.min(full.height, Math.ceil(b.y + b.height)) - y
    check(width > 0 && height > 0, 'noPixels')
    const rid = resources.add(await createImageBitmap(g.canvas, x, y, width, height))
    ids.push(rid)
    return asPart(full, img(full, rid, x, y, full.layers.at(-1)!.name))
  } finally {
    g.canvas.width = 0
  }
}
async function split(tab: Tab, ids: string[], via: boolean) {
  const tree = new LayerTree(tab.doc.layers),
    l = tree.get(tab.doc.activeLayerId),
    mask = tab.selectionMask
  check(
    mask &&
      tab.selected.length === 1 &&
      l.resourceId &&
      !l.smart &&
      tree.allowed(l, 'merge') &&
      !l.effects?.length &&
      !l.style &&
      !l.clip &&
      !tree.layers.some((v) => v.clip?.base === l.id) &&
      !l.blending &&
      l.blendMode === 'normal' &&
      l.opacity === 1 &&
      l.fillOpacity === 1,
    'clipUnsupported',
  )
  const absolute = finalAlpha(tab),
    val = coverage(mask),
    m = matrix(l)
  const canvas = document.createElement('canvas')
  canvas.width = l.width
  canvas.height = l.height
  const g = canvas.getContext('2d', { willReadFrequently: true })!
  try {
    g.drawImage(resources.get(l.resourceId), 0, 0)
    const left = g.getImageData(0, 0, l.width, l.height),
      part = g.getImageData(0, 0, l.width, l.height)
    for (let i = 3; i < left.data.length; i += 4) {
      const j = i >> 2,
        p = project(m, { x: (j % l.width) + 0.5, y: Math.floor(j / l.width) + 0.5 })
      const a = part.data[i]! / 255,
        portion = val(p.x, p.y),
        w = absolute && a ? Math.min(1, portion / a) : portion,
        v = splitAlpha(a, w)
      part.data[i] = 255 * v.part
      left.data[i] = 255 * (via ? v.left : a * (1 - w))
    }
    const make = async (data: ImageData) => {
      g.putImageData(data, 0, 0)
      const id = resources.add(await createImageBitmap(canvas))
      ids.push(id)
      return id
    }
    const rest = {
      ...l,
      type: 'image' as const,
      resourceId: await make(left),
      contentRevision: l.contentRevision + 1,
      thumbnailRevision: l.thumbnailRevision + 1,
    }
    const top = { ...rest, resourceId: await make(part), id: crypto.randomUUID(), parentId: null }
    return {
      part: asPart(tab.doc, top),
      doc: { ...tab.doc, layers: tab.doc.layers.map((v) => (v === l ? rest : v)) },
    }
  } finally {
    canvas.width = 0
  }
}
export type CopyMode = 'clipCopy' | 'clipCut' | 'clipMerged' | 'layerCut' | 'layerCopy'
export async function copy(tab: Tab, mode: CopyMode, system = true) {
  const cut = mode === 'clipCut' || mode === 'layerCut',
    via = mode === 'layerCut' || mode === 'layerCopy',
    merged = mode === 'clipMerged'
  check(!cut || !maskActive(tab), 'selProtect')
  const ids: string[] = [],
    free = resources.pin(tab.doc)
  try {
    let part: Fragment,
      doc = tab.doc,
      selected = tab.selected
    if (tab.selectionMask?.pixels && !tab.selectionMask.pixels.count) throw Error('noPixels')
    if (tab.selectionMask && cut) {
      const result = await split(tab, ids, via)
      part = !via && tab.selectionMask.pixels ? await single(tab, false, ids) : result.part
      doc = result.doc
    } else if (merged || tab.selectionMask) part = await single(tab, merged, ids)
    else {
      part = fragment(tab)
      if (cut) {
        const tree = new LayerTree(doc.layers)
        check(
          part.doc.layers.every((l) => tree.allowed(tree.get(l.id), 'merge')),
          'protectedLayer',
        )
        const after = plan(doc, selected, { kind: 'deleteLayer' })!.after
        selected = after.selected
        doc = {
          ...doc,
          layers: after.layers,
          links: after.links,
          activeLayerId: after.activeLayerId,
        }
      }
    }
    if (via) {
      check(!cut || !maskActive(tab), 'selProtect')
      check(tab.selectionMask, 'pasteNoSelection')
      const out = assemble({ ...tab, doc }, part)
      commit(tab, mode === 'layerCut' ? mode : 'duplicateLayer', out)
      return
    }
    const compact = framed(part.doc, part.visual)
    const preview = await makePreview(compact)
    live(tab)
    const entry = rememberClip(part, preview, merged || !!tab.selectionMask)

    if (part.broken) notice(messages().clipBroken)
    if (system) {
      const g = render(compact)
      try {
        const png = await new Promise<Blob | null>((r) => g.canvas.toBlob(r))
        const ok = png && (await writeSystem(entry, png))
        receipt(ok ? messages()[mode] : messages().clipInternal)
      } finally {
        g.canvas.width = 0
      }
    }
    if (cut) check(!maskActive(tab), 'selProtect')
    if (cut) commit(tab, 'clipCut', { doc, selected })
    return entry
  } finally {
    free()
    for (const id of ids) resources.release(id)
  }
}
export const pastes = [
  'clipPaste',
  'pasteAt',
  'pasteInto',
  'pasteOutside',
  'pasteLayer',
  'pasteObject',
  'pasteDocument',
  'pasteCenter',
  'pasteCursor',
  'pasteMatch',
  'pasteTransform',
] as const
export type Paste = (typeof pastes)[number]
export type Fit =
  | 'pasteOrigin'
  | 'pasteCenter'
  | 'pasteVisible'
  | 'pasteFit'
  | 'pastePhysical'
  | 'smartFit'
  | 'smartFill'
  | 'smartStretch'
export function offset(tab: Tab, part: Fragment, op: Paste, fit?: Fit) {
  if ((op === 'pasteAt' && !fit) || fit === 'pasteOrigin') return identity
  const b = part.box,
    p = midpoint(b)
  const area = useWorkspace.getState().area
  const visible = getVisibleDocumentBounds(tab.doc, area, tab.view)
  let target = visible.width && visible.height ? midpoint(visible) : center(tab.doc)
  if (tab.selectionMask) target = midpoint(maskBounds(tab.selectionMask))
  if (op === 'pasteCenter' || fit === 'pasteCenter' || fit === 'pasteFit') target = center(tab.doc)
  if (op === 'pasteCursor') target = cursor.get(tab.session) ?? target
  let k =
    fit === 'pastePhysical'
      ? tab.doc.resolution / part.doc.resolution
      : fit === 'pasteFit'
        ? Math.min(tab.doc.width / b.width, tab.doc.height / b.height)
        : 1
  let sy = k
  if (op === 'pasteMatch') {
    const to = targets(tab).area
    target = midpoint(to)
    const x = to.width / b.width,
      y = to.height / b.height
    k = fit === 'smartFill' ? Math.max(x, y) : fit === 'smartStretch' ? x : Math.min(x, y)
    sy = fit === 'smartStretch' ? y : k
  }
  return mul(translate(target.x, target.y), mul(scale(k, sy), translate(-p.x, -p.y)))
}
export function repeat(tab: Tab, duplicate: boolean) {
  const m = tab.repeatMatrix
  check(m, 'badTransform')
  if (duplicate) commit(tab, 'againCopy', assemble(tab, fragment(tab), { delta: m }))
  else commit(tab, 'againTransform', applyMatrix(tab, m))
}
async function regularLayers(doc: RasterDocument, keep: Set<string>, ids: string[]) {
  const baked = new Map<string, string>(),
    layers: Layer[] = []
  for (const l of doc.layers) {
    if (keep.has(l.id) || !l.smart || !l.resourceId) {
      layers.push(l)
      continue
    }
    let id = l.resourceId
    if (l.smart.filters.some((f) => f.enabled && f.opacity)) {
      const key =
        id +
        JSON.stringify(
          l.smart.filters.map((f) => [f.type, f.enabled, f.amount, f.opacity, f.blendMode]),
        )
      if (!baked.has(key)) {
        const bitmap = await createImageBitmap(
          painted(resources.get(id), { ...l, effects: undefined, filterStack: undefined }),
        )
        const rid = resources.add(bitmap)
        ids.push(rid)
        baked.set(key, rid)
      }
      id = baked.get(key)!
    }
    layers.push({ ...l, smart: undefined, type: 'image', resourceId: id })
  }
  return { ...doc, layers }
}
export async function finishArray(tab: Tab, out: ReturnType<typeof assemble>, s: Settings) {
  const ids: string[] = []
  try {
    const doc =
      s.mode === 'regular'
        ? await regularLayers(out.doc, new Set(tab.doc.layers.map((l) => l.id)), ids)
        : out.doc
    if (tab.session === 'new') addDocument(doc)
    else applyArray(tab, { ...out, doc }, s)
  } finally {
    for (const id of ids) resources.release(id)
  }
}
export function applyArray(
  tab: Tab,
  out: { doc: RasterDocument; selected: string[] },
  s: Settings,
) {
  live(tab)
  const previous = useWorkspace.getState().activeId
  useWorkspace.getState().activate(tab.doc.id)
  try {
    commit(tab, s.kind, out)
  } catch (err) {
    if (previous) useWorkspace.getState().activate(previous)
    throw err
  }
}
export function newFrom(part: Fragment, include = true) {
  const box = include ? part.visual : part.box
  const doc = duplicateDocument(framed(part.doc, box), part.doc.layers.at(-1)!.name)
  return { ...doc, background: 'transparent' as const, backgroundColor: null }
}
export async function paste(
  tab: Tab | undefined,
  input: Incoming,
  op: Paste,
  fit?: Fit,
  independent = false,
  include = true,
) {
  const ids: string[] = [],
    free = input.entry && resources.pin(input.entry.part.doc)
  let opened: RasterDocument | undefined
  try {
    let part: Fragment
    if (input.entry) {
      part = input.entry.part
      input.entry.used = Date.now()
    } else {
      opened = await openSource(input.file, signal())
      part = fragment({
        doc: opened,
        session: '',
        selected: opened.layers.slice(1).map((l) => l.id),
      } as Tab)
    }
    if (!tab || op === 'pasteDocument') {
      addDocument(newFrom(part, include))
      return
    }
    live(tab)
    if (op === 'pasteTransform') {
      const src = part.doc.layers.find((l) => l.resourceId),
        dest = targets(tab).leaves[0]
      check(src && dest, 'noPixels')
      const delta = mul(matrix(src), inverse(matrix(dest)))
      commit(tab, 'pasteTransform', applyMatrix(tab, delta))
      return
    }
    const delta = offset(tab, part, op, fit)
    const inside = op === 'pasteInto' || op === 'pasteOutside'
    check(
      !inside ||
        (tab.selectionMask && (!tab.selectionMask.pixels || tab.selectionMask.pixels.count)),
      'pasteNoSelection',
    )
    const mask = inside
      ? { ...tab.selectionMask!, id: crypto.randomUUID(), inverted: op === 'pasteOutside' }
      : undefined
    if (
      op === 'pasteLayer' ||
      (op === 'pasteObject' && !(part.doc.layers.length === 1 && part.doc.layers[0]!.smart))
    ) {
      const doc = {
          ...framed(part.doc, part.visual),
          background: 'transparent' as const,
          backgroundColor: null,
        },
        rid = resources.add(await snapshot(doc))
      ids.push(rid)
      const l = img(doc, rid, part.visual.x, part.visual.y)
      if (op === 'pasteObject') {
        const asset = await prepare(doc, signal(), pathOf(tab), { file: input.file })

        l.smart = { asset, baseline: baseline(l), filters: [], policy: 'fit' }
      }
      part = asPart(doc, l)
    }
    const action: Action =
      op === 'pasteAt' || op === 'pasteInto' || op === 'pasteOutside' || op === 'pasteObject'
        ? op
        : 'clipPaste'
    const out = assemble(tab, part, {
      delta,
      mask,
      mode: independent ? 'independent' : 'shared',
      name: messages()[op],
    })
    commit(tab, action, out)
    if (part.broken) notice(messages().clipBroken)
  } finally {
    if (opened) releaseDoc(opened)
    free?.()
    for (const id of ids) resources.release(id)
  }
}
export async function duplicate(
  tab: Tab,
  name: string,
  merged: boolean,
  smart: boolean,
  settings: boolean,
) {
  const ids: string[] = []
  try {
    const doc = merged
      ? (await single({ ...tab, selectionMask: undefined }, true, ids)).doc
      : tab.doc
    const next = duplicateDocument(
      smart ? doc : await regularLayers(doc, new Set(), ids),
      name,
      smart,
    )
    if (!settings) {
      next.resolution = 72
      next.metadata = {}
      next.globalLight = undefined
    }
    live(tab)
    addDocument(next)
  } finally {
    for (const id of ids) resources.release(id)
  }
}
