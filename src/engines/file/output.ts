import { overflow } from '../styles/model'
import { active } from '../blend/settings'
import { clipSelection } from '../../core/layer/clipping'
import { layerDefaults } from '../../core/layer/model'
import { surface, snapshot } from './surface'
import type { RasterDocument } from '../../core/document/model'
import { LayerTree } from '../../core/layer/tree'
import type { Layer } from '../../core/layer/model'
import type { Size } from '../../core/types/geometry'
import { composite, context } from '../render/canvas'
import { layerBounds, expand, bounds } from '../render/regions'
import { trim, framed, trimDefaults } from '../image/scan'
import { resample, type Progress } from '../image/processing'
import { size } from '../image/units'
import { check, MiB } from './project/limits'
import { encoded, codec, verify } from './pipeline'
import { hasAlpha, header, registry, type Options, sideLimit } from './registry'

export const scopeDefaults = {
  backdrop: 'selectedResult' as
    'selectedResult' | 'layerContent' | 'withBackdrop' | 'visibleComposite',
  clipping: 'clippedResult' as 'originalContent' | 'clippedResult' | 'fullChain',
  bounds: 'documentBounds' as 'documentBounds' | 'layerBounds' | 'trimBounds',
  hidden: false,
  parent: true,
  padding: 0,
}
export type Scope = typeof scopeDefaults
export function extent(layers: Layer[]) {
  const boxes = layers
    .filter((l) => l.type !== 'group')
    .map((l) => expand(layerBounds(l), overflow(l.style)))
  const x = Math.floor(Math.min(...boxes.map((b) => b.x))),
    y = Math.floor(Math.min(...boxes.map((b) => b.y)))
  return {
    x,
    y,
    width: Math.ceil(Math.max(...boxes.map((b) => b.x + b.width))) - x,
    height: Math.ceil(Math.max(...boxes.map((b) => b.y + b.height))) - y,
  }
}
export async function isolate(
  doc: RasterDocument,
  ids: string[],
  scope: Scope,
  signal: AbortSignal,
) {
  const tree = new LayerTree(doc.layers)
  const source = scope.backdrop === 'layerContent',
    all = scope.backdrop === 'visibleComposite'
  const included = new Set(ids)
  if (all) for (const l of tree.list(null)) included.add(l.id)
  if (scope.backdrop === 'withBackdrop') {
    for (const root of tree.roots(ids)) {
      for (const member of [root, ...tree.ancestors(root)]) {
        const list = tree.list(member.parentId)
        for (const sibling of list.slice(0, list.indexOf(member))) included.add(sibling.id)
      }
    }
  }
  const { selected, layers: projected } = clipSelection(
    tree,
    [...included],
    source
      ? 'originalContent'
      : scope.backdrop === 'withBackdrop'
        ? 'withBase'
        : all
          ? 'fullChain'
          : (scope.clipping ?? 'clippedResult'),
  )
  const layers = projected.map((l): Layer => ({
    ...l,
    ...((source && ids.includes(l.id)) ||
    (!all && scope.backdrop !== 'withBackdrop' && !scope.parent && !selected.has(l))
      ? { blendMode: 'normal' as const, blending: undefined }
      : {}),
    visible: (!all && scope.hidden) || l.visible,
    fillOpacity:
      all || scope.backdrop === 'withBackdrop' || scope.parent || selected.has(l)
        ? l.fillOpacity
        : 1,
    effects:
      all || scope.backdrop === 'withBackdrop' || scope.parent || selected.has(l)
        ? l.effects
        : undefined,
    opacity:
      all || scope.backdrop === 'withBackdrop' || scope.parent || selected.has(l) ? l.opacity : 1,
  }))
  const sub = { ...doc, layers }
  const outputTree = new LayerTree(layers)
  const visible = layers.filter((l) => scope.hidden || outputTree.visible(l))
  check(
    visible.some((l) => l.type !== 'group'),
    'noPixels',
  )
  const rect = scope.bounds === 'documentBounds' ? bounds(doc) : extent(visible)
  header('png', rect.width, rect.height)
  const copy = framed(sub, rect)
  const area =
    scope.bounds === 'trimBounds' ? await trim(copy, trimDefaults, signal, () => {}) : bounds(copy)
  check(area, 'noPixels')
  check(Number.isInteger(scope.padding) && scope.padding >= 0, 'invalidSize')
  const out = expand(area, scope.padding)
  header('png', out.width, out.height)
  return framed(copy, out)
}
export function render(doc: RasterDocument, single?: Layer) {
  const c = document.createElement('canvas')
  c.width = doc.width
  c.height = doc.height
  const ctx = context(c, true)
  composite(ctx, doc, single)
  check(!ctx.isContextLost?.(), 'canvasError')
  return ctx
}
export function scaleSize(source: Size, scale: number) {
  return size(
    Math.max(1, Math.round((source.width * scale) / 100)),
    Math.max(1, Math.round((source.height * scale) / 100)),
  )
}
export async function rasterOutput(
  source: ImageBitmap,
  to: Size,
  o: Options,
  metadata: Record<string, string>,
  signal: AbortSignal,
  progress: Progress = () => {},
  square = false,
) {
  let current = source
  try {
    signal.throwIfAborted()
    const icon = o.format === 'ico'
    if (!icon) {
      header(o.format, to.width, to.height)
      if (current.width !== to.width || current.height !== to.height) {
        const sized = await resample(source, to, o.method, false, signal, progress)
        current.close()
        current = sized
      }
    }
    if (!icon && (!hasAlpha(o) || square)) {
      const w = square ? Math.max(to.width, to.height) : to.width,
        h = square ? w : to.height
      const c = surface(w, h),
        ctx = c.getContext('2d', { willReadFrequently: true })!
      if (!hasAlpha(o)) {
        ctx.fillStyle = o.matte
        ctx.fillRect(0, 0, w, h)
      }
      ctx.drawImage(
        current,
        Math.floor((w - current.width) / 2),
        Math.floor((h - current.height) / 2),
      )
      current.close()
      current = await snapshot(c)
    }
    return await encoded(current, o, metadata, signal)
  } finally {
    current.close()
  }
}
function capture(doc: RasterDocument, single?: Layer) {
  const ctx = render(doc, single)
  try {
    return ctx.getImageData(0, 0, doc.width, doc.height)
  } finally {
    ctx.canvas.width = 0
  }
}
async function writeLayers(
  doc: RasterDocument,
  o: Options,
  signal: AbortSignal,
  progress: Progress,
) {
  header('psd', doc.width, doc.height)
  check(
    doc.layers.length + doc.layers.filter((l) => l.type === 'group').length <= 256 &&
      o.ppi <= 65535,
    'tooLarge',
  )
  let bytes = doc.width * doc.height * 4
  const buffers: Record<string, ImageData> = {},
    layers: Layer[] = []
  const composite = capture(doc)
  if (
    doc.layers.some(
      (l) =>
        l.type === 'adjustment' ||
        !!l.filterStack ||
        !!l.pasteMask ||
        !!l.smart ||
        !!l.style ||
        active(l.blending) ||
        l.blendMode === 'dissolve' ||
        !!l.clip ||
        !!l.clipView ||
        (l.type === 'group' &&
          (l.effects?.length || l.fillOpacity !== 1 || l.composition === 'passThrough')),
    )
  ) {
    check(bytes * 2 <= 192 * MiB, 'tooLarge')
    const flat: Layer = {
      ...layerDefaults(doc.name, doc.width, doc.height),
      type: 'raster',
      resourceId: crypto.randomUUID(),
    }
    layers.push(flat)
    buffers[flat.id] = new ImageData(composite.data.slice(), doc.width, doc.height)
  } else
    for (const [i, l] of doc.layers.entries()) {
      signal.throwIfAborted()
      if (l.type === 'group' || (!l.resourceId && !(l.type === 'background' && l.color))) {
        layers.push(l)
        continue
      }
      const rect = extent([l])
      header('psd', rect.width, rect.height)
      bytes += rect.width * rect.height * 4
      check(bytes <= 192 * MiB && Object.keys(buffers).length < 64, 'tooLarge')
      const copy = framed(
        { ...doc, layers: [{ ...l, parentId: null, opacity: 1, visible: true }] },
        rect,
      )
      buffers[l.id] = capture(copy, copy.layers[0])
      layers.push({ ...l, ...rect })
      progress((i + 1) / doc.layers.length)
      if (i % 4 === 0) await new Promise((r) => setTimeout(r, 0))
    }
  const blob = await codec<Blob>(
    { op: 'write', psd: { layers, buffers, composite, ppi: o.ppi } },
    signal,
    [...Object.values(buffers), composite].map((d) => d.data.buffer),
  )
  return verify(blob, o, signal)
}
export async function output(
  doc: RasterDocument,
  o: Options,
  signal: AbortSignal,
  to = scaleSize(doc, o.scale),
  progress: Progress = () => {},
  square = false,
) {
  signal.throwIfAborted()
  if (registry[o.format].encoder === 'psd') return writeLayers(doc, o, signal, progress)
  check(doc.width <= sideLimit() && doc.height <= sideLimit(), 'invalidSize')
  const ctx = render(doc)
  try {
    const source = await createImageBitmap(ctx.canvas)
    ctx.canvas.width = 0
    return await rasterOutput(source, to, o, doc.metadata, signal, progress, square)
  } finally {
    ctx.canvas.width = 0
  }
}
