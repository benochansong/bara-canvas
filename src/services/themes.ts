import { create } from 'zustand'
import type { Tab } from '../stores/workspace'
import type { RasterDocument } from '../core/document/model'
import { type Layer, layerDefaults, MAX_NODES } from '../core/layer/model'
import { LayerTree } from '../core/layer/tree'
import { Chains } from '../core/layer/clipping'
import { image } from '../core/chroma/gradient/worker'
import { type Book, ensure } from '../core/chroma/theme/model'
import { bookSchema } from '../core/chroma/theme/graph'
import { type Replacement } from '../core/chroma/theme/replace'
import { createMask, maskBytes } from '../engines/masks/raster'
import { sample } from '../engines/magnetic/source'
import { initial } from '../engines/magnetic/settings'
import { publish, live } from './smart'
import { getTab } from './selection'
import { resources } from './resources'
export const useTheme = create(() => ({ open: false, page: 0, token: '' }))
export function openTheme(page = 0, token = '') {
  useTheme.setState({ open: true, page, token })
}
export const closeTheme = () => useTheme.setState({ open: false })
export type Draft = { doc: RasterDocument; book: Book; count?: number }
export function insert(d: RasterDocument, a: Replacement) {
  const layers = d.layers.slice(),
    tree = new LayerTree(layers),
    l = tree.get(d.activeLayerId)
  ensure(tree.allowed(l) && layers.length < MAX_NODES, 'locked')
  const next: Layer = {
    ...layerDefaults('Color Replace', d.width, d.height),
    type: 'adjustment',
    parentId: l.parentId,
    resourceId: null,
    adjustment: a,
    parameterVersion: 1,
    processingVersion: 1,
  }
  if (d.marquee?.active) next.pasteMask = createMask(next, d, 'lmShowSelection', d.marquee.active)
  layers.splice(layers.indexOf(new Chains(tree).chain(l).at(-1)!) + 1, 0, next)
  ensure(maskBytes(layers, d.marquee) <= 192 * 1024 ** 2)
  return { ...d, layers, activeLayerId: next.id }
}
// Preview bitmaps have no owner in history. Transfer ownership only after a successful publish.
async function render(
  t: Tab,
  d: RasterDocument,
  signal: AbortSignal,
  created: string[],
  preview: boolean,
) {
  const before = new Map(t.doc.layers.map((l) => [l.id, l])),
    layers: Layer[] = []
  for (const l of d.layers) {
    const g = l.gradientFill
    if (!g || g === before.get(l.id)?.gradientFill) {
      layers.push(l)
      continue
    }
    const k = preview ? Math.max(1, l.width / 640, l.height / 480) : 1
    const canvas = await image(
      g,
      { width: Math.ceil(l.width / k), height: Math.ceil(l.height / k) },
      signal,
      !preview,
    )
    try {
      const asset = preview
        ? undefined
        : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      ensure(asset || preview)
      signal.throwIfAborted()
      const bitmap = await createImageBitmap(
        asset ?? canvas,
        k > 1 ? { resizeWidth: l.width, resizeHeight: l.height } : {},
      )
      const resourceId = resources.add(bitmap, asset ?? undefined)
      created.push(resourceId)
      layers.push({ ...l, resourceId } as Layer)
    } finally {
      canvas.width = 0
    }
  }
  signal.throwIfAborted()
  return { ...d, layers }
}
export async function preview(t: Tab, d: RasterDocument, signal: AbortSignal) {
  const created: string[] = []
  try {
    const doc = await render(t, d, signal, created, true),
      k = Math.max(1, d.width / 560, d.height / 384)
    const result = sample(
      doc,
      { ...initial, source: 'mgAll', effects: true },
      { x: 0, y: 0, width: Math.ceil(d.width / k), height: Math.ceil(d.height / k) },
      k,
    )
    return new ImageData(Uint8ClampedArray.from(result.data), result.width, result.height)
  } finally {
    created.forEach((id) => resources.release(id))
  }
}
export async function commit(t: Tab, d: RasterDocument, selected: string[], signal: AbortSignal) {
  const created: string[] = []
  try {
    ensure(bookSchema.safeParse(d.themeBook).success)
    const doc = await render(t, d, signal, created, false)
    ensure(
      getTab()?.session === t.session && live(t).doc === t.doc && !t.pending && !t.solo,
      'stale',
    )
    publish(
      t,
      'themeStudio',
      { ...doc, activeLayerId: selected.at(-1) ?? doc.activeLayerId },
      selected,
    )
    created.length = 0
  } finally {
    created.forEach((id) => resources.release(id))
  }
}
