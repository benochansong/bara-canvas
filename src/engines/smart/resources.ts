import { mapStack } from '../filters/model'
import { createDocument, type RasterDocument } from '../../core/document/model'
import type { Layer } from '../../core/layer/model'
import {
  matrix,
  transformed,
  mul,
  translate,
  scale,
  reference,
  corners,
  around,
  decompose,
  rotate,
  type Matrix,
} from '../transform/matrix'
import { serialize, deserialize } from '../file/project/io'
import { releaseDoc, importImage } from '../file/importer'
import { render } from '../file/output'
import { centered } from '../render/coordinates'
import { check, MAX_ARCHIVE } from '../file/project/limits'
import {
  baseline,
  dependencies,
  uniqueAssets,
  type Asset,
  type Policy,
  type SmartLayer,
} from './model'
export async function openSource(file: File, signal: AbortSignal) {
  check(file.size && file.size <= MAX_ARCHIVE, 'tooLarge')
  if (/\.bcanvas$/i.test(file.name)) return (await deserialize(file, signal)).doc
  const { docs } = await importImage(file, signal)
  for (const d of docs.slice(1)) releaseDoc(d)
  return docs[0]!
}
export async function prepare(
  doc: RasterDocument,
  signal: AbortSignal,
  path: string[],
  options: { file?: File; linked?: boolean; previous?: Asset; name?: string; id?: string } = {},
) {
  const { file, linked, previous } = options
  const id = options.id ?? previous?.id ?? crypto.randomUUID()
  const graph = dependencies(uniqueAssets(doc.layers), [...path, id])
  const name = options.name ?? previous?.name ?? doc.name
  const original = file
    ? new Blob([await file.arrayBuffer()], { type: file.type })
    : previous?.source
  const content = (await serialize(doc, centered(1), signal)).file
  signal.throwIfAborted()
  check(content.size + (original?.size ?? 0) < MAX_ARCHIVE, 'tooLarge')
  const asset: Asset = {
    id,
    name,
    filename: file?.name ?? previous?.filename ?? name,
    version: 1,
    revision: (previous?.revision ?? 0) + 1,
    width: doc.width,
    height: doc.height,
    format: file
      ? (file.name.split('.').at(-1) ?? 'image').toUpperCase().slice(0, 60)
      : (previous?.format ?? 'BCANVAS'),
    kind: linked ? 'linked' : 'embedded',
    updated: Date.now(),
    modified: file?.lastModified ?? previous?.modified ?? 0,
    bytes: original?.size ?? content.size,
    original: !!original,
    edited: !!previous && !file,
    source: original,
    content,
    ...graph,
  }
  return asset
}
export async function snapshot(doc: RasterDocument, crop?: { width: number; height: number }) {
  const g = render(doc)
  try {
    if (crop) {
      const r = Math.min(doc.width / crop.width, doc.height / crop.height),
        w = Math.max(1, Math.round(crop.width * r)),
        h = Math.max(1, Math.round(crop.height * r))
      return await createImageBitmap(
        g.canvas,
        Math.floor((doc.width - w) / 2),
        Math.floor((doc.height - h) / 2),
        w,
        h,
      )
    }
    return await createImageBitmap(g.canvas)
  } finally {
    g.canvas.width = 0
  }
}
export function child(doc: RasterDocument, layers: Layer[], name: string) {
  const selected = new Set(layers.map((l) => l.id))
  const links = doc.links?.filter((group) => group.ids.every((id) => selected.has(id)))
  return {
    ...createDocument({
      name,
      width: doc.width,
      height: doc.height,
      background: 'transparent',
      color: '#000000',
      resolution: doc.resolution,
    }),
    layers: layers.map((l) =>
      l.parentId && !selected.has(l.parentId) ? { ...l, parentId: null } : l,
    ),
    activeLayerId: layers.at(-1)!.id,
    globalLight: doc.globalLight,
    metadata: doc.metadata,
    links: links?.length ? links : undefined,
  }
}
export function positioned(l: Layer, m: Matrix, width = l.width, height = l.height) {
  return transformed(
    {
      ...l,
      x: 0,
      y: 0,
      width,
      height,
      transform: [1, 0, 0, 1, 0, 0],
      projection: undefined,
      pivot: undefined,
    },
    m,
  )
}
export function replaceFrame(
  l: SmartLayer,
  id: string,
  asset: Asset,
  policy: Policy,
  w: number,
  h: number,
): Layer {
  const sx = l.width / w,
    sy = l.height / h,
    ratio = Math.min(sx, sy)
  const destination =
    policy === 'preserve'
      ? matrix(l)
      : policy === 'actual'
        ? translate(reference(corners(l)).x - w / 2, reference(corners(l)).y - h / 2)
        : mul(
            matrix(l),
            policy === 'fit'
              ? mul(translate((l.width - w * ratio) / 2, (l.height - h * ratio) / 2), scale(ratio))
              : scale(sx, sy),
          )
  const next = positioned(l, destination, w, h)
  return {
    ...next,
    ...(l.filterStack && (w !== l.width || h !== l.height)
      ? { filterStack: mapStack(l.filterStack, scale(w / l.width, h / l.height)) }
      : {}),
    resourceId: id,
    type: 'image',
    pivot: l.pivot,
    smart: { ...l.smart, asset, policy },
    contentRevision: l.contentRevision + 1,
  }
}
export type Reset = 'smartReset' | 'smartRotation' | 'smartScale' | 'smartPerspective' | 'smartSize'
export function resetFrame(l: SmartLayer, op: Reset) {
  const q = corners(l),
    p = reference(q),
    v = decompose(q)
  if (op === 'smartPerspective')
    return { ...l, projection: undefined, transformRevision: (l.transformRevision ?? 0) + 1 }
  if (op === 'smartRotation') return transformed(l, around(p, rotate(-v.rotation)))
  if (op === 'smartScale') {
    const k = mul(
      rotate(v.rotation),
      mul(scale(l.width / v.width, l.height / v.height), rotate(-v.rotation)),
    )
    return transformed(l, around(p, k))
  }
  if (op === 'smartSize') return positioned(l, translate(p.x - l.width / 2, p.y - l.height / 2))
  const base = { ...l, ...l.smart.baseline }
  return positioned(l, mul(matrix(base), scale(base.width / l.width, base.height / l.height)))
}
export function framedPlacement(l: Layer, doc: RasterDocument) {
  const k = Math.min(1, doc.width / l.width, doc.height / l.height)
  const next = positioned(
    l,
    mul(translate((doc.width - l.width * k) / 2, (doc.height - l.height * k) / 2), scale(k)),
  )
  return { ...next, smart: next.smart && { ...next.smart, baseline: baseline(next) } }
}
