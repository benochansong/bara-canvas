import { type Tab } from '../stores/workspace'
import { create as store } from 'zustand'
import { book, schema, type Definition } from '../core/chroma/gradient/model'
import { image } from '../core/chroma/gradient/worker'
import { type Layer, layerDefaults, MAX_NODES } from '../core/layer/model'
import type { BlendMode } from '../core/layer/blend'
import { LayerTree } from '../core/layer/tree'
import { Chains } from '../core/layer/clipping'
import { check } from '../engines/file/project/limits'
import { defaults } from '../engines/adjust/model'
import { makeStyle, makeFx, known, styleSchema } from '../engines/styles/model'
import { build, tile, at, walk, type Mask } from '../engines/selection/mask'
import { matrix, project } from '../engines/transform/matrix'
import { world } from '../engines/vector/model'
import { outline } from '../engines/vector/bezier'
import { createMask, projectedMask, maskBytes } from '../engines/masks/raster'
import { localMask } from '../engines/filters/masks'
import { compositePixels } from '../engines/blend/math'
import { getTab, apply } from './selection'
import { publish, live } from './smart'
import { resources } from './resources'
export const targets = [
  'Fill',
  'Edit fill',
  'Raster',
  'Map',
  'Overlay',
  'Stroke',
  'Layer mask',
  'Selection',
  'Filter mask',
  'Rasterize',
] as const
export const axes = ['Object', 'Document', 'Across', 'Path'] as const
export type Target = (typeof targets)[number]
export type Setup = {
  target: Target
  opacity: number
  blend: BlendMode
  protect: boolean
  axis: (typeof axes)[number]
  width: number
  strength: number
}
export const basic: Setup = {
  target: 'Fill',
  blend: 'normal',
  opacity: 1,
  protect: false,
  axis: 'Object',
  width: 8,
  strength: 1,
}
export const useGradient = store(() => ({
  open: false,
  id: '',
  seed: undefined as Definition | undefined,
}))
export function openGradient(id = '', seed?: Definition) {
  useGradient.setState({ open: true, id, seed })
}
export const closeGradient = () => useGradient.setState({ open: false, id: '', seed: undefined })
export function active(t: Tab) {
  return new LayerTree(t.doc.layers).get(t.doc.activeLayerId)
}
export function definition(l: Layer, target?: Target) {
  if ((!target || target === 'Edit fill') && l.gradientFill)
    return { target: 'Edit fill' as const, g: l.gradientFill }
  if (
    (!target || target === 'Map') &&
    l.type === 'adjustment' &&
    l.adjustment.kind === 'gradientMap' &&
    l.adjustment.chromaGradient
  )
    return { target: 'Map' as const, g: l.adjustment.chromaGradient }
  for (const e of l.style?.effects ?? [])
    if (
      known(e) &&
      (((!target || target === 'Overlay') && e.type === 'gradientOverlay') ||
        ((!target || target === 'Stroke') && e.type === 'stroke' && e.fill === 'gradient')) &&
      e.chromaGradient
    )
      return {
        target: e.type === 'stroke' ? ('Stroke' as const) : ('Overlay' as const),
        g: e.chromaGradient,
        e,
      }
}
export function allowed(tab: Tab, mode: Target) {
  const l = active(tab),
    tree = new LayerTree(tab.doc.layers)
  if (tab.pending || tab.solo) return false
  if (mode === 'Selection') return true
  if (!tree.allowed(l) || !tree.visible(l)) return false
  if (mode === 'Fill' || mode === 'Map') return tree.allowed(l, 'effects')
  if (tab.selected.length !== 1) return false
  if (mode === 'Layer mask')
    return l.type !== 'background' && !l.retouch && !l.localFilter && tree.allowed(l, 'pixels')
  if (mode === 'Filter mask')
    return !!l.filterStack && tree.allowed(l, 'effects') && tree.allowed(l, 'pixels')
  if (mode === 'Stroke' || mode === 'Overlay')
    return (
      l.type !== 'adjustment' &&
      l.type !== 'background' &&
      l.composition !== 'passThrough' &&
      tree.allowed(l, 'effects')
    )
  return (
    tree.allowed(l, 'pixels') &&
    (mode === 'Raster'
      ? !l.smart &&
        !l.gradientFill &&
        !l.localFilter &&
        !l.retouch &&
        (l.type === 'raster' || l.type === 'image')
      : !!l.gradientFill)
  )
}
function revise(l: Layer, g: Definition, o: Setup): Layer {
  const next = {
    ...l,
    modifiedAt: Date.now(),
    contentRevision: l.contentRevision + 1,
    thumbnailRevision: l.thumbnailRevision + 1,
  }
  if (o.target === 'Rasterize') return { ...next, gradientFill: undefined }
  if (o.target === 'Map' && next.type === 'adjustment')
    return {
      ...next,
      blendMode: o.blend,
      opacity: o.opacity,
      adjustment: { ...defaults('gradientMap'), chromaGradient: g },
    }
  if (o.target === 'Overlay' || o.target === 'Stroke') {
    const kind = o.target === 'Stroke' ? 'stroke' : 'gradientOverlay'
    let path
    if (o.axis === 'Path' && kind === 'stroke') {
      const v = l.vectorMask
      check(v?.path.parts[0], 'Vector mask required')
      path = outline(v.path.parts[0], world(l, v))
      if (v.path.parts[0].closed) path.push(path[0]!)
      check(path.length <= 2048, 'Path too complex')
    }
    const style = l.style ?? makeStyle(),
      old = style.effects.find((e) => known(e) && e.type === kind && e.chromaGradient)
    const values = {
      ...old,
      enabled: true,
      chromaGradient: g,
      gradientAxis: kind === 'stroke' ? o.axis : g.anchor === 'Document' ? 'Document' : 'Object',
      gradientPath: path,
      opacity: o.opacity * 100,
      blendMode: o.blend,
      linked: kind === 'stroke' ? o.axis !== 'Document' : g.anchor !== 'Document',
      ...(old ? { id: old.id } : {}),
    }
    const fx =
      kind === 'stroke'
        ? makeFx('stroke', { ...values, size: o.width, fill: 'gradient' })
        : makeFx('gradientOverlay', values)
    const effects = old ? style.effects.map((e) => (e === old ? fx : e)) : [...style.effects, fx]
    return { ...next, style: styleSchema.parse({ ...style, enabled: true, effects }) }
  }
  return next
}
export function styled(t: Tab, g: Definition, o: Setup) {
  const d = t.doc,
    l = active(t)
  return { ...d, layers: d.layers.map((v) => (v === l ? revise(l, g, o) : v)) }
}
export function projectBook(t: Tab, items: Definition[]) {
  publish(t, 'gradientEdit', { ...t.doc, gradients: book.parse(items) })
}
function maskInk(
  ctx: CanvasRenderingContext2D,
  s: { width: number; height: number },
  old: Mask | undefined,
  amount: number,
) {
  return build(s, 0, (_, x, y, w, h) => {
    const bytes = ctx.getImageData(x, y, w, h).data
    return tile(x, y, w, h, (u, v) => {
      const i = 4 * ((v - y) * w + u - x)
      const gray = 0.2126 * bytes[i]! + 0.7152 * bytes[i + 1]! + 0.0722 * bytes[i + 2]!
      const base = old ? at(old, u, v) : 0
      return Math.round(base + ((gray - base) * amount * bytes[i + 3]!) / 255)
    })
  })
}
function paint(t: Tab, l: Layer, ctx: CanvasRenderingContext2D, o: Setup) {
  const f = resources.fork(l.resourceId, l),
    m = t.doc.marquee?.active,
    world = matrix(l)
  const protect = o.protect || !new LayerTree(t.doc.layers).allowed(l, 'alpha')
  let changed = false
  try {
    walk(l, (key, x, y, w, h) => {
      const orig = f.read(key, x, y, w, h),
        dest = Uint8ClampedArray.from(orig),
        data = ctx.getImageData(x, y, w, h).data
      for (let i = 0; i < w * h; i++) {
        const p = project(world, { x: x + (i % w) + 0.5, y: y + Math.floor(i / w) + 0.5 })
        const alpha = 4 * i + 3
        if (m) data[alpha] = (data[alpha]! * at(m, Math.floor(p.x), Math.floor(p.y))) / 255
        if (protect) {
          if (!dest[alpha]) data[alpha] = 0
          else dest[alpha] = 255
        }
      }
      compositePixels(dest, data, w, { opacity: o.opacity, mode: o.blend, seed: 55 })
      if (protect) for (let j = 3; j < dest.length; j += 4) dest[j] = orig[j]!
      if (dest.some((v, i) => v !== orig[i])) {
        f.bitmap.write(key, { x, y, width: w, height: h, data: dest })
        changed = true
      }
    })
    check(changed, 'No editable pixels')
    return f.id
  } catch (e) {
    resources.release(f.id)
    throw e
  }
}
export async function commit(
  tab: Tab,
  value: Definition,
  o: Setup,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  const g = schema.parse(value),
    mode = o.target,
    d = tab.doc,
    l = active(tab)
  check(allowed(tab, mode), 'Protected layer')
  const tree = new LayerTree(d.layers),
    layers = d.layers.slice()
  const insert = mode === 'Fill' || (mode === 'Map' && definition(l)?.target !== 'Map')
  check(!insert || layers.length < MAX_NODES, 'Layer limit')
  let next = revise(l, g, o),
    resource = ''
  const size = ['Raster', 'Filter mask', 'Edit fill'].includes(mode) ? l : d
  const canvas = ['Stroke', 'Overlay', 'Map', 'Rasterize'].includes(mode)
    ? undefined
    : await image(g, size, signal, true, progress)
  try {
    const ctx = canvas?.getContext('2d', { willReadFrequently: true })
    if (mode === 'Fill' || mode === 'Edit fill') {
      // Use the same decode path as project opening. A canvas snapshot can
      // round translucent pixels differently when later encoded into an asset.
      signal.throwIfAborted()
      const asset = await new Promise<Blob | null>((resolve) =>
        canvas!.toBlob(resolve, 'image/png'),
      )
      check(asset && !ctx?.isContextLost?.(), 'canvasError')
      signal.throwIfAborted()
      const bitmap = await createImageBitmap(asset)
      resource = resources.add(bitmap, asset)
      next = {
        ...(insert ? { ...layerDefaults(g.name, d.width, d.height), parentId: l.parentId } : next),
        name: g.name,
        type: 'raster',
        resourceId: resource,
        gradientFill: g,
        blendMode: o.blend,
        opacity: o.opacity,
      }
    } else if (mode === 'Map' && insert) {
      next = {
        ...layerDefaults(g.name, d.width, d.height),
        type: 'adjustment',
        parentId: l.parentId,
        resourceId: null,
        adjustment: { ...defaults('gradientMap'), chromaGradient: g },
        parameterVersion: 1,
        processingVersion: 1,
        opacity: o.opacity,
        blendMode: o.blend,
      }
    } else if (mode === 'Raster') {
      resource = paint(tab, l, ctx!, o)
      next = { ...next, resourceId: resource } as Layer
    } else if (mode === 'Selection' || mode === 'Layer mask' || mode === 'Filter mask') {
      const base =
        mode === 'Selection'
          ? d.marquee?.active
          : mode === 'Filter mask'
            ? l.filterStack?.mask?.pixels
            : l.pasteMask
              ? projectedMask(d, l, l.pasteMask, true)
              : undefined
      const mask = maskInk(ctx!, size, base, o.strength)
      if (mode === 'Selection') {
        signal.throwIfAborted()
        check(live(tab).doc === d && getTab()?.session === tab.session)
        apply(tab, mask, 'replace', 'gradientEdit')
        return
      }
      if (mode === 'Filter mask')
        next = {
          ...next,
          filterStack: {
            ...l.filterStack!,
            mask: localMask(mask),
            revision: l.filterStack!.revision + 1,
          },
        }
      else next = { ...next, pasteMask: createMask(l, d, 'lmShowSelection', mask) }
    }
    if (insert) {
      if (d.marquee?.active)
        next.pasteMask = createMask(next, d, 'lmShowSelection', d.marquee.active)
      layers.splice(layers.indexOf(new Chains(tree).chain(l).at(-1)!) + 1, 0, next)
    } else layers[layers.indexOf(l)] = next
    signal.throwIfAborted()
    check(maskBytes(layers, d.marquee) <= 192 * 1024 ** 2, 'Memory')
    check(getTab()?.session === tab.session && live(tab).doc === d, 'Source changed')
    publish(tab, 'gradientEdit', { ...d, layers, activeLayerId: next.id }, [next.id])
    resource = ''
  } finally {
    if (resource) resources.release(resource)
    if (canvas) canvas.width = 0
  }
}
