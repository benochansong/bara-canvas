import { createDocument, type RasterDocument } from '../core/document/model'
import { layerDefaults, type Layer } from '../core/layer/model'
import { LayerTree } from '../core/layer/tree'
import { type Action } from '../core/commands/layers'
import { projectedMask, maskBytes } from '../engines/masks/raster'
import { attached } from '../engines/clipboard/mask'
import { selection } from '../engines/vector/raster'
import { world } from '../engines/vector/model'
import { combine, type Mode, type Mask, at, build, tile } from '../engines/selection/mask'
import { matrix, project } from '../engines/transform/matrix'
import { check } from '../engines/file/project/limits'
import { render } from '../engines/file/output'
import { surface } from '../engines/blend/renderer'
import { fit, mask, gray, type Input } from '../engines/channels/pixels'
import {
  colors,
  add,
  channelSchema,
  empty,
  streams,
  materialKeys,
  type Channels,
  type Packing,
  type Asset,
  type Color,
} from '../engines/channels/model'
import { size, type Image } from '../engines/channels/png'
import type { Sources } from '../engines/channels/packing'
import { current, useWorkspace, type Tab } from '../stores/workspace'
import { publish, live } from './smart'
import { resources } from './resources'

export const layer = (d: RasterDocument, id = d.activeLayerId) => d.layers.find((l) => l.id === id)
export const active = (d: RasterDocument) => d.channels ?? empty()
export function key(t: Tab, id = '') {
  return [
    t.doc.id,
    t.session,
    t.stateId,
    id,
    t.doc.channels?.items.find((a) => a.id === id)?.revision,
  ].join('/')
}
export function latest(t: Tab) {
  const now = current(useWorkspace.getState())
  check(
    now &&
      now.session === t.session &&
      now.doc.activeLayerId === t.doc.activeLayerId &&
      now.doc.channels === t.doc.channels &&
      !now.solo,
    'smartStale',
  )
  return live(t)
}
export function commit(t: Tab, c: Channels, action: Action = 'chEdit') {
  latest(t)
  check(
    channelSchema.safeParse(c).success &&
      c.items.every((a) => a.pixels.width === t.doc.width && a.pixels.height === t.doc.height),
  )
  const bytes = maskBytes(t.doc.layers, {
    ...t.doc.marquee,
    saved: [...(t.doc.marquee?.saved ?? []), ...streams(c).map((mask) => ({ mask }))],
  })
  check(bytes <= 192 * 1024 ** 2, 'tooLarge')
  publish(t, action, { ...t.doc, channels: c })
}
export function raw(_d: RasterDocument, l: Layer) {
  check(l.resourceId, 'chMissing')
  const g = surface(l.width, l.height)
  try {
    g.drawImage(resources.get(l.resourceId, true), 0, 0, l.width, l.height)
    const data = new Uint8Array(g.getImageData(0, 0, l.width, l.height).data.buffer)
    check(!g.isContextLost?.(), 'canvasError')
    return { width: l.width, height: l.height, data }
  } finally {
    g.canvas.width = 0
  }
}
export function rendered(d: RasterDocument, l?: Layer): Image {
  const ctx = render(d, l)
  try {
    return {
      width: d.width,
      height: d.height,
      data: new Uint8Array(ctx.getImageData(0, 0, d.width, d.height).data.buffer),
    }
  } finally {
    ctx.canvas.width = 0
  }
}
export function multiply(a: Mask, b: Mask) {
  return build(a, 0, (_, x, y, w, h) =>
    tile(x, y, w, h, (u, v) => Math.round((at(a, u, v) * at(b, u, v)) / 255)),
  )
}
export function existing(d: RasterDocument, l: Layer, kind: string, effective = true): Mask {
  const stack = l.filterStack
  if (kind === 'vector' && l.vectorMask)
    return selection(l.vectorMask, world(l, l.vectorMask), d, effective)
  if (kind === 'dual')
    return multiply(existing(d, l, 'mask', effective), existing(d, l, 'vector', effective))
  if (kind === 'filters' && stack?.vector) {
    const v = stack.vector,
      r = selection(v, world(l, v), d, effective)
    return stack.mask ? multiply(r, existing(d, l, 'filterRaster', effective)) : r
  }
  const a =
    kind === 'mask'
      ? l.pasteMask
      : kind === 'filters' || kind === 'filterRaster'
        ? stack?.mask
        : stack?.filters.find((f) => f.id === kind)?.mask
  check(a, 'chMissing')
  return projectedMask(d, l, !effective ? { ...a, inverted: false } : a, effective)
}
export function assetImage(a: Asset) {
  const { width, height } = a.planes[0]!,
    data = new Uint8Array(4 * width * height)
  for (const [k, p] of a.planes.entries())
    for (let y = 0, i = k; y < height; y++)
      for (let x = 0; x < width; x++, i += 4) data[i] = at(p, x, y)
  return { width, height, data }
}
export function resolve(
  d: RasterDocument,
  ref: string,
  assets: Asset[] = d.channels?.assets ?? [],
): Input {
  const [kind, id] = ref.split(':')
  if (kind === 'alpha') {
    const c = d.channels?.items.find((a) => a.id === id)
    check(c, 'chMissing')
    return c.pixels
  }
  if (kind === 'asset') {
    const a = assets.find((a) => a.id === id)
    check(a, 'chMissing')
    return assetImage(a)
  }
  if (kind === 'selection') {
    check(d.marquee?.active, 'chMissing')
    return d.marquee.active
  }
  if (kind === 'merged') return rendered(d)
  const l = layer(d, id)
  check(l && id, 'chMissing')
  if (kind === 'raw') return raw(d, l)
  if (kind === 'layer') return rendered(d, l)
  return existing(d, l, kind!)
}
export function inputs(d: RasterDocument, p: Packing, assets: Asset[], cache: Sources = {}) {
  const result: Sources = {}
  let bytes = 0
  const refs = new Set([
    ...p.slots.slice(0, p.rgb ? 3 : 4).map((s) => s.source),
    ...materialKeys.map((k) => p[k]),
  ])
  for (const id of refs) {
    if (id === 'constant') continue
    const src = (cache[id] ??= resolve(d, id, assets))
    bytes += 'tiles' in src ? src.bytes : src.data.length
    check(bytes <= 512 * 1024 ** 2, 'tooLarge')
    result[id] = src
  }
  for (const k of Object.keys(cache)) if (!refs.has(k)) delete cache[k]
  return result
}
export function asset(name: string, image: Image): Asset {
  return {
    name: name.trim().slice(0, 100) || 'Map',
    id: crypto.randomUUID(),
    planes: colors.map((k) => mask(image, k)),
  }
}
export function setMask(
  t: Tab,
  l: Layer,
  p: Mask,
  filter = false,
  mode: Mode | 'multiply' = 'replace',
) {
  latest(t)
  check(
    t.doc.layers.includes(l) &&
      new LayerTree(t.doc.layers).allowed(l, filter ? 'effects' : 'edit') &&
      (!filter || l.filterStack),
    'protectedLayer',
  )
  check(p.width === t.doc.width && p.height === t.doc.height, 'invalidSize')
  const old = filter ? l.filterStack?.mask : l.pasteMask
  if (old && mode !== 'replace') {
    const prev = existing(t.doc, l, filter ? 'filterRaster' : 'mask', true)
    p = mode === 'multiply' ? multiply(prev, p) : combine(prev, p, mode)
  }
  const m = attached(l, p)
  const update = filter
    ? {
        filterStack: {
          ...l.filterStack!,
          mask: { ...m, linked: true },
          revision: l.filterStack!.revision + 1,
        },
      }
    : { pasteMask: m }
  const layers = t.doc.layers.map((v) =>
    v !== l
      ? v
      : {
          ...v,
          ...update,
          contentRevision: v.contentRevision + 1,
          thumbnailRevision: v.thumbnailRevision + 1,
          modifiedAt: Date.now(),
        },
  )
  check(maskBytes(layers, t.doc.marquee) <= 192 * 1024 ** 2, 'tooLarge')
  publish(t, 'chMask', { ...t.doc, layers })
}
export function writable(d: RasterDocument, l?: Layer, alpha = false) {
  return (
    !!l &&
    !!l.resourceId &&
    (l.type === 'raster' || l.type === 'image') &&
    !l.smart &&
    !l.localFilter &&
    !l.retouch &&
    new LayerTree(d.layers).allowed(l, alpha ? 'alpha' : 'pixels')
  )
}
const bitmap = (m: Image) =>
  createImageBitmap(
    new ImageData(
      new Uint8ClampedArray(m.data.buffer as ArrayBuffer, m.data.byteOffset, m.data.byteLength),
      m.width,
      m.height,
    ),
  )
export async function write(
  t: Tab,
  l: Layer,
  image: Image,
  action: Action = 'chPaint',
  alpha = false,
  signal?: AbortSignal,
) {
  latest(t)
  check(
    (l.type === 'image' || l.type === 'raster') &&
      t.doc.layers.includes(l) &&
      writable(t.doc, l, alpha) &&
      l.width === image.width &&
      l.height === image.height,
    'protectedLayer',
  )
  const resourceId = resources.add(await bitmap(image))
  try {
    signal?.throwIfAborted()
    latest(t)
    const next = {
      ...l,
      resourceId,
      contentRevision: l.contentRevision + 1,
      thumbnailRevision: l.thumbnailRevision + 1,
      modifiedAt: Date.now(),
    }
    publish(t, action, { ...t.doc, layers: t.doc.layers.map((a) => (a === l ? next : a)) })
  } catch (e) {
    resources.release(resourceId)
    throw e
  }
}
export function localSelection(t: Tab, l: Layer) {
  const m = t.doc.marquee?.active
  if (!m) return
  const transform = matrix(l)
  return build(l, 0, (_, x, y, w, h) =>
    tile(x, y, w, h, (u, v) => {
      const p = project(transform, { x: u + 0.5, y: v + 0.5 })
      return at(m, Math.floor(p.x), Math.floor(p.y))
    }),
  )
}
export type Result = { name: string; pixels: Input }
export async function output(
  t: Tab,
  rows: Result[],
  target: 'document' | 'layer' | 'alpha',
  action: Action = 'chSplit',
  signal?: AbortSignal,
) {
  latest(t)
  check(rows.length > 0, 'chMissing')
  if (target === 'alpha') {
    let c = active(t.doc)
    for (const r of rows) {
      check(r.pixels.width === t.doc.width && r.pixels.height === t.doc.height, 'invalidSize')
      c = add(c, mask(r.pixels), r.name, { kind: 'textureData' })
    }
    commit(t, c, action)
    return
  }
  const ids: string[] = [],
    layers: Layer[] = []
  try {
    for (const r of rows) {
      const p = r.pixels,
        resourceId = resources.add(await bitmap('tiles' in p ? gray(p) : p))
      ids.push(resourceId)
      layers.push({ ...layerDefaults(r.name, p.width, p.height), type: 'raster', resourceId })
    }
    signal?.throwIfAborted()
    latest(t)
    if (target === 'document') {
      for (const l of layers)
        useWorkspace.getState().add(
          createDocument(
            {
              width: l.width,
              height: l.height,
              background: 'transparent',
              color: '#000000',
              name: l.name,
            },
            l.resourceId!,
          ),
        )
    } else {
      const id = layers.at(-1)!.id
      publish(t, action, { ...t.doc, activeLayerId: id, layers: [...t.doc.layers, ...layers] }, [
        id,
      ])
    }
  } catch (e) {
    for (const id of ids) resources.release(id)
    throw e
  }
}
export function preview(d: RasterDocument, ref: string) {
  const p = resolve(d, ref)
  return 'tiles' in p ? gray(p) : p
}
export function thumb(p: Input, c: Color | 'rgb' | 'gray', width = 44) {
  const s = fit(p, width),
    data = new Uint8Array(size(s) * 4)
  for (let y = 0, i = 0; y < s.height; y++)
    for (let x = 0; x < s.width; x++, i += 4) {
      const u = Math.floor(((x + 0.5) * p.width) / s.width),
        v = Math.floor(((y + 0.5) * p.height) / s.height),
        j = (v * p.width + u) * 4
      if ('tiles' in p) data[i] = data[i + 1] = data[i + 2] = at(p, u, v)
      else if (c === 'rgb') data.set(p.data.subarray(j, j + 3), i)
      else data[i] = data[i + 1] = data[i + 2] = p.data[j + (c === 'gray' ? 0 : colors.indexOf(c))]!
      data[i + 3] = 255
    }
  return { ...s, data }
}
