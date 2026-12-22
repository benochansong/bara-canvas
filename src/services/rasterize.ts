import { trimLinks } from '../core/layer/links'
import { Chains } from '../core/layer/clipping'
import { startWork, endWork } from './history'
import { Command } from '../core/commands/layers'
import { LayerTree, requireLayer } from '../core/layer/tree'
import { layerDefaults, type Layer } from '../core/layer/model'
import { painted } from '../engines/render/effects'
import { extent, render } from '../engines/file/output'
import { framed } from '../engines/image/scan'
import { header } from '../engines/file/registry'
import { MAX_DECODED } from '../engines/file/project/limits'
import { access } from './advanced'
import { resources, imageIds } from './resources'
import { current, useWorkspace, type Tab } from '../stores/workspace'
export const rasterActions = [
  'rasterizeNew',
  'rasterizeLayer',
  'rasterizeTransform',
  'rasterizeEffects',
] as const
export type RasterAction = (typeof rasterActions)[number]
export async function rasterize(tab: Tab, op: RasterAction, documentBounds = false) {
  const tree = new LayerTree(tab.doc.layers),
    l = tree.get(tab.doc.activeLayerId)
  requireLayer(new Chains(tree).chain(l).length === 1, 'partialClip')
  const fresh = op === 'rasterizeNew',
    fx = op === 'rasterizeEffects',
    transform = op === 'rasterizeTransform'
  requireLayer(
    tab.selected.length === 1 && tab.selected.includes(l.id) && access(tab, tree, l).rasterize,
    'protectedLayer',
  )
  requireLayer(!fx || (l.resourceId && l.effects?.length), 'unsupportedFeature')
  requireLayer(
    !transform || (l.resourceId && (l.smart || !l.effects?.length)),
    'unsupportedFeature',
  )
  const branch = new Set(tree.branch(l))
  const retained = tree.layers.filter((v) => fresh || !branch.has(v))
  const rect = fx
    ? l
    : documentBounds
      ? { x: 0, y: 0, width: tab.doc.width, height: tab.doc.height }
      : extent([...branch])
  const { x, y, width, height } = rect
  header('png', width, height)
  const doc = {
    ...tab.doc,
    links: trimLinks(tab.doc.links, (id) => id === l.id || retained.some((v) => v.id === id)),
    layers: retained,
  }
  requireLayer(
    imageIds(doc).size < 64 && resources.bytes(doc) + width * height * 4 <= MAX_DECODED,
    'tooLarge',
  )
  const token = crypto.randomUUID()
  startWork(tab, token)
  let id: string | undefined,
    canvas: HTMLCanvasElement | undefined,
    ok = false
  try {
    let bitmap: ImageBitmap
    if (fx) bitmap = await createImageBitmap(painted(resources.get(l.resourceId!), l))
    else {
      const root: Layer = {
        ...l,
        parentId: null,
        opacity: 1,
        blendMode: 'normal',
        blending: undefined,
        visible: true,
        style: transform ? undefined : l.style,
        fillOpacity: transform ? 1 : l.fillOpacity,
      }
      const sub = framed(
        { ...tab.doc, layers: [...branch].map((v) => (v === l ? root : v)) },
        { x, y, width, height },
      )
      canvas = render(sub).canvas
      bitmap = await createImageBitmap(canvas)
    }
    id = resources.add(bitmap)
    const result: Layer = {
      ...(fx ? l : layerDefaults(l.name, width, height)),
      id: fresh ? crypto.randomUUID() : l.id,
      name: fresh ? l.name.slice(0, 240) + ' · Raster' : l.name,
      type: 'raster',
      resourceId: id,
      parentId: l.parentId,
      opacity: l.opacity,
      fillOpacity: fx || transform ? l.fillOpacity : 1,
      blendMode: l.blendMode,
      blending: l.blending,
      visible: fresh || l.visible,
      label: l.label,
      metadata: { ...l.metadata },
      smart: undefined,
      filterStack: undefined,
      effects: undefined,
      style: fx || transform ? l.style : undefined,
      x,
      y,
      contentRevision: l.contentRevision + 1,
      thumbnailRevision: l.thumbnailRevision + 1,
      modifiedAt: Date.now(),
    }
    // Keep a new raster directly above the intact original branch.
    const index = tree.layers.indexOf(l) + 1 - (fresh ? 0 : branch.size)
    retained.splice(index, 0, result)
    const state = useWorkspace.getState()
    const command = new Command(op, tab, {
      doc: { ...doc, activeLayerId: result.id },
      selected: [result.id],
    })
    requireLayer(
      current(state)?.stateId === tab.stateId && state.record(tab.session, command, token),
      'historyError',
    )
    ok = true
  } finally {
    if (!ok && id) resources.release(id)
    if (canvas) canvas.width = canvas.height = 0
    endWork(tab, token, ok)
  }
}
