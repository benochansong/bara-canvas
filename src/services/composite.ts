import { createDocument, type RasterDocument } from '../core/document/model'
import { layerDefaults, type Layer } from '../core/layer/model'
import { LayerTree } from '../core/layer/tree'
import { useWorkspace, type Tab } from '../stores/workspace'
import { attached } from '../engines/clipboard/mask'
import { maskBytes } from '../engines/masks/raster'
import { type Image } from '../engines/channels/png'
import { gray, mask } from '../engines/channels/pixels'
import { check, MAX_DECODED } from '../engines/file/project/limits'
import { importImage, releaseDoc } from '../engines/file/importer'
import { deserialize } from '../engines/file/project/io'
import { prepare } from '../engines/smart/resources'
import { transformed, scale } from '../engines/transform/matrix'
import {
  defaults,
  item,
  memory,
  schema,
  type Session,
  type Draft,
  type Input,
} from '../engines/composite/model'
import type { Result } from '../engines/composite/render'
import { raw, layer, latest } from './channels'
import { input } from './luma'
import { resources } from './resources'
import { pathOf, placement, publish } from './smart'

export function capture(d: RasterDocument, ref: string) {
  const l = ref === 'merged' ? undefined : layer(d, ref.split(':')[1])
  const pixels = ref.startsWith('raw:') && l ? raw(d, l) : input(d, ref)
  return item(pixels, l?.name ?? d.name, d.projectId + '/' + ref)
}
export async function files(list: File[], signal: AbortSignal, limit: number) {
  const result: Input[] = []
  for (const f of list) {
    signal.throwIfAborted()
    check(f.size <= 320 * 1024 ** 2, 'tooLarge')
    const docs = /\.bcanvas$/i.test(f.name)
      ? [(await deserialize(f, signal)).doc]
      : (await importImage(f, signal)).docs
    try {
      const d = docs[0]!
      limit -= d.width * d.height * 4
      check(limit >= 0, 'tooLarge')
      result.push(item(input(d, 'merged'), f.name, 'file'))
    } finally {
      docs.forEach(releaseDoc)
    }
  }
  return result
}
export function session(d: RasterDocument) {
  const l = layer(d),
    group = l?.compositeSession ? l : layer(d, l?.parentId ?? '')
  if (!group?.compositeSession) return
  const v = group.compositeSession
  const ids = new Set([...v.sources.map((s) => s.id), 'output', ...(v.depth ? ['depth'] : [])])
  const rows = d.layers.filter(
    (l) => l.parentId === group.id && l.metadata.cpSession === v.id && ids.has(l.metadata.cpPart!),
  )
  return { group, v, rows }
}
export function read(d: RasterDocument, stored: NonNullable<ReturnType<typeof session>>): Draft {
  const { v, rows } = stored
  function part(id: string) {
    const list = rows.filter((l) => l.metadata.cpPart === id),
      a = list[0]
    check(list.length === 1 && a?.type === 'raster' && a.resourceId, 'cpMissing')
    return a
  }
  part('output')
  const items = v.sources.map((s) => {
    const r = part(s.id)
    check(
      r.width === s.width && r.height === s.height && (!s.mask || r.pasteMask?.pixels),
      'cpMissing',
    )
    return { s, image: raw(d, r), mask: r.pasteMask?.pixels }
  })
  return {
    items,
    reference: v.reference,
    options: v.options,
    depth: v.depth ? mask(raw(d, part('depth')), 'r') : undefined,
  }
}
export function initial(t: Tab, align: boolean): Draft {
  const d = t.doc
  const rows = d.layers.filter((a) => a.type !== 'adjustment' && !a.retouch && !a.localFilter)
  const chosen = rows.filter((a) => t.selected.includes(a.id))
  const selected =
    chosen.length >= 2
      ? chosen
      : rows.filter((a) => a.visible && !a.parentId && a.type !== 'background').slice(-5)
  const items: Input[] = []
  for (const l of selected.slice(0, 20)) {
    if (memory(items) + d.width * d.height * 4 > MAX_DECODED) break
    items.push(capture(d, 'layer:' + l.id))
  }
  if (!items.length) items.push(capture(d, 'merged'))
  return {
    items,
    reference: items[0]!.s.id,
    options: { ...defaults(), mode: align ? 'manual' : 'autoBlend' },
  }
}
const bitmap = (image: Image) =>
  createImageBitmap(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height))
export async function pin(t: Tab, a: Input, signal: AbortSignal) {
  latest(t)
  const src = a.image,
    id = resources.add(await bitmap(src))
  try {
    const inner = createDocument(
      {
        name: a.s.name,
        width: src.width,
        height: src.height,
        background: 'transparent',
        color: '',
      },
      id,
    )
    const asset = await prepare(inner, signal, pathOf(t))
    const proposed = placement(t, asset, id, (l) =>
      transformed(
        {
          ...l,
          width: src.width,
          height: src.height,
          x: 0,
          y: 0,
          projection: undefined,
          transform: [1, 0, 0, 1, 0, 0],
        },
        a.s.matrix,
      ),
    )
    signal.throwIfAborted()
    publish(t, 'cpAlign', proposed.doc, proposed.selected)
  } catch (e) {
    resources.release(id)
    throw e
  }
}
export type Output = 'group' | 'layer' | 'document' | 'update'
export async function commitComposite(
  t: Tab,
  d: Draft,
  r: Result,
  target: Output,
  signal: AbortSignal,
  action: 'cpBlend' | 'cpStudio' | 'cpAlign' = 'cpStudio',
) {
  latest(t)
  check(r.residual <= 0.1, 'cpConvergence')
  const fresh = target === 'document',
    image = r.image
  const doc = fresh
    ? createDocument({
        name: 'Composite',
        width: image.width,
        height: image.height,
        background: 'transparent',
        color: '',
      })
    : t.doc
  const old = target === 'update' ? session(doc) : undefined,
    tree = new LayerTree(doc.layers)
  check(
    target !== 'update' ||
      (old && [old.group, ...old.rows].every((l) => tree.allowed(l, 'pixels'))),
    'protectedLayer',
  )
  if (old) check(old.rows.length === old.v.sources.length + 1 + Number(old.v.depth), 'cpMissing')
  const id = old?.v.id ?? crypto.randomUUID()
  const v: Session = schema.parse({
    id,
    algorithmVersion: 1,
    revision: (old?.v.revision ?? 0) + 1,
    sources: d.items.map((a) => ({ ...a.s, mask: !!a.mask })),
    reference: d.reference,
    options: d.options,
    depth: !!d.depth,
    bounds: {
      x: r.box.x + (r.cut.x * r.box.width) / r.width,
      y: r.box.y + (r.cut.y * r.box.height) / r.height,
      width: image.width,
      height: image.height,
    },
  })
  const group: Layer = {
    ...(old?.group ?? {
      ...layerDefaults('Composite Studio', doc.width, doc.height),
      resourceId: null,
      type: 'group' as const,
      composition: 'isolated' as const,
    }),
    compositeSession: v,
    contentRevision: v.revision,
    thumbnailRevision: v.revision,
    modifiedAt: Date.now(),
  }
  const flat = target === 'layer',
    ids: string[] = [],
    rows: Layer[] = []
  const others = doc.layers.filter((l) => !old?.rows.includes(l))
  const bytes =
    resources.bytes({ ...doc, layers: others }) +
    image.data.length +
    (flat ? 0 : memory(d.items) + (d.depth ? d.depth.width * d.depth.height * 4 : 0))
  check(bytes <= MAX_DECODED, 'tooLarge')
  async function add(p: Image, name: string, role: string, a?: Input) {
    signal.throwIfAborted()
    const prev = old?.rows.find((l) => l.metadata.cpPart === role),
      output = role === 'output'
    const keep = prev && a && old?.v.sources.find((s) => s.id === role)?.revision === a.s.revision
    let resourceId = prev?.resourceId
    if (!keep || !resourceId) {
      resourceId = resources.add(await bitmap(p))
      ids.push(resourceId)
    }
    let l: Layer = {
      ...layerDefaults(name, p.width, p.height),
      id: prev?.id ?? crypto.randomUUID(),
      type: 'raster',
      resourceId,
      parentId: flat ? null : group.id,
      visible: output,
      metadata: flat ? {} : { cpSession: id, cpPart: role },
      contentRevision: v.revision,
      thumbnailRevision: v.revision,
    }
    const sameSize = prev?.type === 'raster' && prev.width === p.width && prev.height === p.height
    if (sameSize)
      l = {
        ...prev,
        resourceId,
        contentRevision: prev.contentRevision + 1,
        thumbnailRevision: prev.thumbnailRevision + 1,
        modifiedAt: Date.now(),
      }
    if (a) l.pasteMask = a.mask ? attached(l, a.mask) : undefined
    if (output && !sameSize) {
      const ratio = Math.min(1, doc.width / p.width, doc.height / p.height)
      if (ratio < 1) l = transformed(l, scale(ratio))
    }
    rows.push(l)
  }
  try {
    if (!flat) {
      for (const a of d.items) await add(a.image, a.s.name, a.s.id, a)
      if (d.depth) await add(gray(d.depth), 'Depth', 'depth')
    }
    await add(image, 'Composite', 'output')
    const owner = flat ? rows[0]! : group
    const layers = old
      ? others.flatMap((l) => (l === old.group ? [...rows, group] : l))
      : [...others, ...rows, ...(flat ? [] : [group])]
    const next = { ...doc, layers, activeLayerId: owner.id }
    latest(t)
    signal.throwIfAborted()
    check(maskBytes(layers, doc.marquee) <= 192 * 1024 ** 2, 'tooLarge')
    if (fresh) {
      new LayerTree(layers)
      useWorkspace.getState().add(next)
    } else publish(t, action, next, [owner.id])
  } catch (e) {
    ids.forEach((id) => resources.release(id))
    throw e
  }
}
