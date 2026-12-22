import type { Tab } from '../stores/workspace'
import type { RasterDocument } from '../core/document/model'
import { LayerTree } from '../core/layer/tree'
import { layerDefaults, type Layer } from '../core/layer/model'
import { Chains } from '../core/layer/clipping'
import { type Mask, type Mode, at, build, tile } from '../engines/selection/mask'
import { attached, type AlphaMask } from '../engines/clipboard/mask'
import { add, solid, streams } from '../engines/channels/model'
import { gray, mask, resized } from '../engines/channels/pixels'
import type { Image } from '../engines/channels/png'
import { source } from '../engines/luma/live'
import { type Binding, type Settings, type Op } from '../engines/luma/model'
import { combine } from '../engines/luma/math'
import { safe } from '../engines/luma/dependencies'
import { check } from '../engines/file/project/limits'
import { maskBytes } from '../engines/masks/raster'
import { empty, create, usable, type Kind } from '../engines/filters/model'
import { defaults } from '../engines/retouch/model'
import { active, existing, commit, latest, resolve, layer, raw } from './channels'
import { publish } from './smart'
import { apply } from './selection'
import { resources } from './resources'
import type { Exposure } from '../engines/luma/exposure'
export function input(d: RasterDocument, ref: string, owner = layer(d)): Image {
  if (/^(merged|below|layer:|raw:|alpha:)/.test(ref)) return source(d, ref, owner)
  const a = resolve(d, ref)
  return 'tiles' in a ? gray(a) : a
}
export function restrict(d: RasterDocument, ref: string) {
  if (ref === 'none') return
  if (ref.startsWith('saved:')) {
    const a = d.marquee?.saved.find((x) => x.id === ref.slice(6))
    check(a, 'chMissing')
    return a.mask
  }
  const m = mask(resolve(d, ref))
  check(m.width === d.width && m.height === d.height, 'invalidSize')
  return m
}
export const toSize = (im: Image, d: RasterDocument) =>
  im.width === d.width && im.height === d.height
    ? im
    : resized(im, { width: d.width, height: d.height }, 'bilinear')
export function recipe(
  t: Tab,
  v: Settings,
  ref: string,
  dynamic: boolean,
  project = t.doc.projectId,
): Binding {
  return {
    id: crypto.randomUUID(),
    revision: 0,
    algorithmVersion: 1,
    mode: dynamic ? 'dynamic' : 'static',
    value: v,
    source: ref,
    document: project,
  }
}
export function joined(a: Mask, b: Mask, op: Op) {
  if (op === 'replace') return b
  check(a.width === b.width && a.height === b.height, 'invalidSize')
  return build(a, 0, (_, x, y, w, h) =>
    tile(x, y, w, h, (u, v) => Math.round(255 * combine(at(a, u, v) / 255, at(b, u, v) / 255, op))),
  )
}
export function select(t: Tab, m: Mask, op: Mode | 'multiply', spatial: string) {
  latest(t)
  const old = t.doc.marquee?.active
  if (op === 'multiply') apply(t, old && spatial !== 'selection' ? joined(old, m, op) : m)
  else apply(t, m, op)
}
export function save(t: Tab, items: { name: string; pixels: Mask; binding: Binding }[]) {
  let c = active(t.doc)
  for (const item of items) {
    c = add(c, item.pixels, item.name)
    c.items[c.items.length - 1] = { ...c.items.at(-1)!, luminosity: item.binding }
  }
  commit(t, c, 'luMask')
}
export function budget(d: RasterDocument, count: number) {
  const used = maskBytes(d.layers, {
    ...d.marquee,
    saved: [...(d.marquee?.saved ?? []), ...streams(d.channels).map((mask) => ({ mask }))],
  })
  const bytes = d.width * d.height * count
  return { bytes, ok: used + bytes <= 192 * 1024 ** 2 && active(d).items.length + count <= 64 }
}
export type Target = 'layer' | 'stack' | 'filter'
export function oldMask(row: Layer, target: Target, index: number) {
  return target === 'layer'
    ? row.pasteMask
    : target === 'stack'
      ? row.filterStack?.mask
      : row.filterStack?.filters[index]?.mask
}
function changeMask(
  t: Tab,
  target: Target,
  index: number,
  fn: (a?: AlphaMask) => AlphaMask,
  kind: Kind,
  freeze = false,
) {
  latest(t)
  const d = t.doc,
    l = layer(d)!
  check(
    l &&
      !l.localFilter &&
      !l.retouch &&
      new LayerTree(d.layers).allowed(l, target === 'layer' ? 'edit' : 'effects'),
    'protectedLayer',
  )
  const m = fn(oldMask(l, target, index))
  let next = {
    ...l,
    contentRevision: l.contentRevision + 1,
    thumbnailRevision: l.thumbnailRevision + 1,
    modifiedAt: Date.now(),
  }
  if (target === 'layer') next = { ...next, pasteMask: m }
  else {
    check(usable(l), 'protectedLayer')
    const s = l.filterStack ?? empty(),
      filters = s.filters.slice()
    if (!filters.length || (target === 'filter' && index === -1)) {
      check(filters.length < 64, 'tooLarge')
      filters.push(create(kind))
      index = filters.length - 1
    }
    if (target === 'filter') {
      const f = filters[index]
      check(f, 'chMissing')
      filters[index] = { ...f, mask: m, revision: f.revision + 1 }
    }
    next = {
      ...next,
      filterStack: {
        ...s,
        filters,
        mask: target === 'stack' ? m : s.mask,
        revision: s.revision + 1,
      },
    }
  }
  const layers = d.layers.map((x) => (x === l ? next : x))
  check(maskBytes(layers, d.marquee) <= 192 * 1024 ** 2, 'tooLarge')
  publish(t, freeze ? 'luFreeze' : 'luMask', { ...d, layers })
}
export function assign(
  t: Tab,
  pixels: Mask,
  b: Binding,
  target: Target,
  index: number,
  kind: Kind,
  op: Op,
) {
  const l = layer(t.doc)!
  check(safe(t.doc.layers, l, b), 'protectedLayer')
  changeMask(
    t,
    target,
    index,
    (old) => {
      if (old && op !== 'replace') {
        check(b.mode === 'static', 'protectedLayer')
        const name =
          target === 'layer'
            ? 'mask'
            : target === 'stack'
              ? 'filterRaster'
              : l.filterStack!.filters[index]!.id
        pixels = joined(existing(t.doc, l, name), pixels, op)
      }
      return { ...attached(l, pixels), luminosity: b }
    },
    kind,
  )
}
export function freeze(t: Tab, target: Target, index: number) {
  changeMask(
    t,
    target,
    index,
    (old) => {
      check(old?.luminosity?.mode === 'dynamic', 'chMissing')
      return {
        ...old,
        luminosity: { ...old.luminosity, mode: 'static', revision: old.luminosity.revision + 1 },
      }
    },
    'gaussianBlur',
    true,
  )
}
export function local(t: Tab, m: Mask, b: Binding, tool: 'rtDodge' | 'rtBurn', exposure: number) {
  latest(t)
  const d = t.doc,
    tree = new LayerTree(d.layers),
    l = tree.get(d.activeLayerId)
  check(!l.parentId || tree.allowed(tree.get(l.parentId)), 'protectedLayer')
  const settings = {
    ...defaults(tool).settings,
    range: 'rtAll' as const,
    protect: false,
    highlights: false,
    shadows: false,
    skin: false,
    exposure,
  }
  const row: Layer = {
    ...layerDefaults(
      (tool === 'rtDodge' ? 'Dodge' : 'Burn') + ' · ' + b.value.type,
      d.width,
      d.height,
    ),
    type: 'raster',
    parentId: l.parentId,
    resourceId: null,
    retouch: { target: l.id, gray: false, settings },
  }
  row.pasteMask = { ...attached(row, m), luminosity: b }
  const layers = d.layers.slice()
  layers.splice(layers.indexOf(new Chains(tree).chain(l).at(-1)!) + 1, 0, row)
  check(maskBytes(layers, d.marquee) <= 192 * 1024 ** 2, 'tooLarge')
  publish(t, 'luStudio', { ...d, layers, activeLayerId: row.id }, [row.id])
}
export function blendGroup(d: RasterDocument) {
  const l = layer(d),
    g = l?.exposureBlend ? l : layer(d, l?.parentId ?? '')
  if (!g?.exposureBlend) return
  const rows = d.layers.filter((r) => r.parentId === g.id)
  const parts = ['dark', 'normal', 'bright', 'output'].map((role) =>
    rows.find((r) => r.metadata.luRole === role),
  )
  if (parts.some((r) => !r?.resourceId)) return
  return { g, parts: parts as Layer[], value: g.exposureBlend.value }
}
export function readGroup(d: RasterDocument, group: NonNullable<ReturnType<typeof blendGroup>>) {
  const images = group.parts.slice(0, 3).map((r) => toSize(raw(d, r), d))
  const ref = group.parts[1]!
  return { images, protect: ref.pasteMask ? existing(d, ref, 'mask') : undefined }
}
export async function group(
  t: Tab,
  inputs: Image[],
  image: Image,
  value: Exposure,
  protect: Mask | undefined,
  edit: boolean,
  signal: AbortSignal,
) {
  latest(t)
  const d = t.doc,
    old = edit ? blendGroup(d) : undefined
  check(
    !edit ||
      (old && [...old.parts, old.g].every((r) => new LayerTree(d.layers).allowed(r, 'pixels'))),
    'protectedLayer',
  )
  const g: Layer = {
    ...(old?.g ?? {
      ...layerDefaults('Exposure Blend', d.width, d.height),
      type: 'group' as const,
      resourceId: null,
      composition: 'isolated' as const,
    }),
    exposureBlend: { version: 1, value },
    contentRevision: (old?.g.contentRevision ?? 0) + 1,
  }
  const ids: string[] = [],
    rows: Layer[] = []
  try {
    for (const [i, p] of [...inputs, image].entries()) {
      signal.throwIfAborted()
      const prev = old?.parts[i],
        role = ['dark', 'normal', 'bright', 'output'][i]!
      let id = prev?.resourceId
      if (!id || i === 3) {
        id = resources.add(
          await createImageBitmap(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height)),
        )
        ids.push(id)
      }
      const r: Layer = {
        ...(prev ?? {
          ...layerDefaults(
            ['Dark', 'Normal · protection', 'Bright', 'Composite'][i]!,
            p.width,
            p.height,
          ),
          type: 'raster' as const,
          resourceId: id,
          parentId: g.id,
          visible: i === 3,
          metadata: { luRole: role },
        }),
        resourceId: id,
        contentRevision: (prev?.contentRevision ?? 0) + 1,
        thumbnailRevision: (prev?.thumbnailRevision ?? 0) + 1,
      } as Layer
      if (i === 1) r.pasteMask = attached(r, protect ?? solid(d, 0))
      rows.push(r)
    }
    latest(t)
    signal.throwIfAborted()
    const map = new Map([...rows, g].map((x) => [x.id, x]))
    const layers = old ? d.layers.map((l) => map.get(l.id) ?? l) : [...d.layers, ...rows, g]
    check(maskBytes(layers, d.marquee) <= 192 * 1024 ** 2, 'tooLarge')
    publish(t, 'luExposure', { ...d, layers, activeLayerId: g.id }, [g.id])
  } catch (e) {
    ids.forEach((id) => resources.release(id))
    throw e
  }
}
