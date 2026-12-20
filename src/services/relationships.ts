import { active } from '../engines/blend/settings'
import { current, useWorkspace, type Tab } from '../stores/workspace'
import { Command, type Action } from '../core/commands/layers'
import { LayerTree, requireLayer } from '../core/layer/tree'
import { Chains, editClips, type ClipEdit, type ClipMode } from '../core/layer/clipping'
import { editLinks, linkIndex, type LinkEdit } from '../core/layer/links'
import { layerDefaults, type Layer } from '../core/layer/model'
import { resources, imageIds } from './resources'
import { startWork, endWork } from './history'
import { extent, render } from '../engines/file/output'
import { trim, trimDefaults, framed } from '../engines/image/scan'
import { header } from '../engines/file/registry'
import { MAX_DECODED } from '../engines/file/project/limits'
import { bounds } from '../engines/render/regions'
function commit(tab: Tab, doc: Tab['doc'], op: Action) {
  if (doc === tab.doc) return
  requireLayer(
    !tab.pending &&
      useWorkspace
        .getState()
        .record(tab.session, new Command(op, tab, { doc, selected: tab.selected })),
    'historyError',
  )
}
export function link(tab: Tab, edit: LinkEdit) {
  const index = linkIndex(tab.doc.links)
  const count = new Set(tab.selected.flatMap((id) => (index.has(id) ? [index.get(id)] : []))).size
  const op = edit.op === 'linkLayers' && count ? (count > 1 ? 'mergeLinks' : 'extendLink') : edit.op
  commit(tab, editLinks(tab.doc, tab.selected, edit), op)
}
export function clip(tab: Tab, op: ClipEdit, ids = tab.selected) {
  const layers = editClips(new LayerTree(tab.doc.layers), ids, op)
  if (layers !== tab.doc.layers) commit(tab, { ...tab.doc, layers }, op)
}
export function toggleIndependent(tab: Tab, id: string) {
  requireLayer(
    tab.doc.links?.some((g) => g.id === id),
    'badLink',
  )
  useWorkspace.getState().patch(tab.session, (t) => {
    const next = new Set(t.independent)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return { ...t, independent: [...next] }
  })
}
export function previewChain(tab: Tab, mode?: ClipMode) {
  useWorkspace.getState().patch(tab.session, (t) => ({
    ...t,
    clipPreview: mode ? { mode, id: tab.doc.activeLayerId } : undefined,
  }))
}
export type ChainRange = 'baseBounds' | 'documentBounds' | 'trimBounds'
export async function bakeChain(tab: Tab, range: ChainRange) {
  const tree = new LayerTree(tab.doc.layers)
  const chain = new Chains(tree).chain(tree.get(tab.doc.activeLayerId))
  const base = chain[0]!,
    top = chain.at(-1)!
  requireLayer(
    chain.length > 1 && tree.visible(base) && base.blendMode === 'normal' && !active(base.blending),
    'partialClip',
  )
  requireLayer(
    chain.every((l) => tree.branch(l).every((v) => tree.allowed(v, 'merge'))),
    'protectedLayer',
  )
  const token = crypto.randomUUID(),
    release = resources.pin(tab.doc)
  let id: string | undefined,
    canvas: HTMLCanvasElement | undefined,
    ok = false
  try {
    startWork(tab, token)
    const layers = chain.flatMap((l) =>
      tree.branch(l).map((v) => (v === l ? { ...v, parentId: null } : v)),
    )
    const source = { ...tab.doc, layers }
    let area = range === 'baseBounds' ? extent(tree.branch(base)) : bounds(tab.doc)
    if (range === 'trimBounds') {
      const cropped = await trim(source, trimDefaults, new AbortController().signal, () => {})
      requireLayer(cropped, 'noPixels')
      area = cropped
    }
    header('png', area.width, area.height)
    requireLayer(
      imageIds(tab.doc).size < 64 &&
        resources.bytes(tab.doc) + area.width * area.height * 4 <= MAX_DECODED,
      'tooLarge',
    )
    const sub = framed(source, area)
    canvas = render(sub).canvas
    id = resources.add(await createImageBitmap(canvas))
    const result: Layer = {
      ...layerDefaults(base.name.slice(0, 230) + ' · Raster', area.width, area.height),
      x: area.x,
      y: area.y,
      type: 'raster',
      resourceId: id,
      parentId: base.parentId,
    }
    const updated = tab.doc.layers.slice()
    updated.splice(updated.indexOf(top) + 1, 0, result)
    const command = new Command('rasterChain', tab, {
      doc: { ...tab.doc, layers: updated, activeLayerId: result.id },
      selected: [result.id],
    })
    const state = useWorkspace.getState()
    requireLayer(
      current(state)?.stateId === tab.stateId && state.record(tab.session, command, token),
      'historyError',
    )
    ok = true
  } finally {
    if (!ok && id) resources.release(id)
    if (canvas) canvas.width = canvas.height = 0
    release()
    endWork(tab, token, ok)
  }
}
