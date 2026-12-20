import { styleSchema } from '../../engines/styles/model'
import { active, blendingSchema } from '../../engines/blend/settings'
import { clipSchema, Chains, reconcileClips } from './clipping'
import { linksSchema, linkIndex, trimLinks } from './links'
import type { RasterDocument } from '../document/model'
import { z } from 'zod'
import { modes } from './blend'
import type { Layer } from './model'
import { stackSchema } from './effects'
import { LayerTree, requireLayer } from './tree'
import { assertTransition } from './registry'
import { normalized, matrix } from '../../engines/transform/matrix'
const num = z.number().min(-1e9).max(1e9),
  alpha = z.number().min(0).max(1)
const position = z.strictObject({
  x: num,
  y: num,
  transform: z.tuple([num, num, num, num, num, num]),
  projection: z.tuple([num, num]).optional(),
  pivot: z.strictObject({ x: num, y: num }).optional(),
  interpolation: z.enum(['automatic', 'nearest', 'bilinear', 'highQuality']).optional(),
})
const appearance = z.strictObject({
  opacity: alpha,
  fillOpacity: alpha,
  blendMode: z.enum(modes),
  blending: blendingSchema.optional(),
  composition: z.enum(['isolated', 'passThrough']).optional(),
})
const capture = z.strictObject({
  visibility: z.boolean(),
  links: z.boolean().optional(),
  clipping: z.boolean().optional(),
  position: z.boolean(),
  appearance: z.boolean(),
  effects: z.boolean(),
})
const entry = z.strictObject({
  type: z.enum(['image', 'background', 'group', 'raster']),
  visible: z.boolean().optional(),
  position: position.optional(),
  appearance: appearance.optional(),
  style: styleSchema.optional(),
  effects: stackSchema.optional(),
  clip: clipSchema.nullable().optional(),
})
export const compSchema = z.strictObject({
  id: z.uuid(),
  name: z.string().trim().min(1).max(128),
  description: z.string().max(512),
  createdAt: z.int().nonnegative(),
  modifiedAt: z.int().nonnegative(),
  revision: z.int().positive(),
  version: z.literal(1),
  capture,
  links: linksSchema.optional(),
  states: z.record(z.uuid(), entry),
})
export type LayerComp = z.infer<typeof compSchema>
export type Capture = LayerComp['capture']
export const captureAll: Capture = {
  visibility: true,
  links: true,
  clipping: true,
  position: true,
  appearance: true,
  effects: true,
}
function read(l: Layer, c: Capture): z.infer<typeof entry> {
  const {
    type,
    visible,
    x,
    y,
    transform,
    projection,
    pivot,
    interpolation,
    opacity,
    fillOpacity,
    blendMode,
    composition,
    effects,
  } = l
  return {
    type,
    ...(c.visibility ? { visible } : {}),
    ...(c.position && type !== 'group'
      ? { position: { x, y, transform, projection, pivot, interpolation } }
      : {}),
    ...(c.appearance
      ? { appearance: { opacity, fillOpacity, blendMode, blending: l.blending, composition } }
      : {}),
    ...(c.effects
      ? { effects: effects ?? [], ...(l.style ? { style: structuredClone(l.style) } : {}) }
      : {}),
    ...(c.clipping ? { clip: l.clip ?? null } : {}),
  }
}
export function captureComp(
  doc: RasterDocument,
  name: string,
  description = '',
  capture = captureAll,
  old?: LayerComp,
): LayerComp {
  name = name.trim()
  requireLayer(
    name && name.length <= 128 && description.length <= 512 && Object.values(capture).some(Boolean),
    'invalidName',
  )
  const now = Date.now()
  return {
    id: old?.id ?? crypto.randomUUID(),
    name,
    description,
    capture,
    createdAt: old?.createdAt ?? now,
    modifiedAt: now,
    revision: (old?.revision ?? 0) + 1,
    version: 1,
    ...(capture.links ? { links: doc.links ?? [] } : {}),
    states: Object.fromEntries(doc.layers.map((l) => [l.id, structuredClone(read(l, capture))])),
  }
}
export function compStatus(doc: RasterDocument, c: LayerComp) {
  const ids = new Set(doc.layers.map((l) => l.id))
  const missing = Object.keys(c.states).filter((id) => !ids.has(id)).length
  const bases = new Map<string | null, string>()
  let incompatible = 0
  for (const l of doc.layers) {
    const saved = c.states[l.id]
    const mismatch = saved && saved.type !== l.type
    const clip = !mismatch && saved?.clip !== undefined ? saved.clip : l.clip
    const gap = clip && clip.base !== bases.get(l.parentId)
    if (mismatch || gap) incompatible++
    if (!clip || gap) bases.set(l.parentId, l.id)
  }
  return {
    missing,
    incompatible,
    modified:
      !!missing ||
      !!incompatible ||
      (c.capture.links && JSON.stringify(c.links) !== JSON.stringify(doc.links ?? [])) ||
      doc.layers.some((l) => JSON.stringify(read(l, c.capture)) !== JSON.stringify(c.states[l.id])),
  }
}
export function materialize(doc: RasterDocument, c: LayerComp, commit = false): RasterDocument {
  const tree = new LayerTree(doc.layers)
  const layers = doc.layers.map((l) => {
    const s = c.states[l.id]
    if (!s || s.type !== l.type) return l
    const patch: Partial<Layer> = {}
    if (s.visible !== undefined) patch.visible = s.visible
    if (s.position && JSON.stringify(s.position) !== JSON.stringify(read(l, c.capture).position))
      Object.assign(
        patch,
        { projection: undefined, pivot: undefined, interpolation: undefined, transformVersion: 1 },
        s.position,
      )
    if (s.appearance)
      Object.assign(
        patch,
        { composition: undefined, blending: undefined },
        structuredClone(s.appearance),
      )
    if (s.clip !== undefined) patch.clip = s.clip ?? undefined
    if (s.effects) patch.style = structuredClone(s.style)
    if (s.effects) patch.effects = s.effects.length ? s.effects : undefined
    const next = { ...l, ...patch } as Layer
    if (JSON.stringify(read(l, c.capture)) === JSON.stringify(s)) return l
    normalized(matrix(next), next)
    requireLayer(
      next.composition !== 'passThrough' ||
        (!next.style &&
          !next.effects?.length &&
          next.opacity === 1 &&
          next.fillOpacity === 1 &&
          next.blendMode === 'normal' &&
          !active(next.blending)),
      'passLimit',
    )
    if (commit) {
      assertTransition(tree, l, next)
      if (next.clip?.base !== l.clip?.base) requireLayer(tree.allowed(l), 'protectedLayer')
    }
    return {
      ...next,
      modifiedAt: commit ? Date.now() : l.modifiedAt,
      thumbnailRevision: l.thumbnailRevision + 1,
      transformRevision: (l.transformRevision ?? 0) + Number(!!s.position),
    }
  })
  let links = doc.links
  if (c.capture.links) {
    const live = (id: string) => tree.byId.has(id) && c.states[id]?.type === tree.get(id).type
    const saved = trimLinks(c.links, live) ?? []
    const extra = trimLinks(doc.links, (id) => !live(id)) ?? []
    const ids = new Set(saved.map((g) => g.id))
    const all = [
      ...saved,
      ...extra.map((g) => (ids.has(g.id) ? { ...g, id: crypto.randomUUID() } : g)),
    ]
    links = all.length ? all : undefined
    if (commit) {
      const old = linkIndex(doc.links),
        next = linkIndex(links)
      for (const l of layers)
        if (JSON.stringify(old.get(l.id)) !== JSON.stringify(next.get(l.id)))
          requireLayer(tree.allowed(l), 'protectedLayer')
    }
  }
  const resolved = c.capture.clipping ? reconcileClips(layers) : layers
  new Chains(new LayerTree(resolved))
  return { ...doc, links, layers: resolved, activeComp: c.id }
}
export type CompEdit =
  | { op: 'createComp'; name: string; description: string; capture: Capture }
  | { op: 'renameComp'; id: string; name: string; description: string }
  | { op: 'duplicateComp' | 'deleteComp' | 'applyComp' | 'updateComp'; id: string }
export function changeComp(doc: RasterDocument, edit: CompEdit): RasterDocument {
  const comps = [...(doc.comps ?? [])]
  let activeComp = doc.activeComp
  if (edit.op === 'createComp') {
    const c = captureComp(doc, edit.name, edit.description, edit.capture)
    comps.push(c)
    activeComp = c.id
  } else {
    const i = comps.findIndex((c) => c.id === edit.id),
      c = comps[i]
    requireLayer(c)
    switch (edit.op) {
      case 'applyComp':
        return materialize(doc, c, true)
      case 'deleteComp':
        comps.splice(i, 1)
        if (activeComp === c.id) activeComp = undefined
        break
      case 'updateComp':
        comps[i] = captureComp(doc, c.name, c.description, c.capture, c)
        activeComp = c.id
        break
      case 'renameComp':
        requireLayer(
          edit.name.trim() && edit.name.trim().length <= 128 && edit.description.length <= 512,
          'invalidName',
        )
        comps[i] = {
          ...c,
          name: edit.name.trim(),
          description: edit.description,
          modifiedAt: Date.now(),
          revision: c.revision + 1,
        }
        break
      case 'duplicateComp': {
        const now = Date.now()
        comps.splice(i + 1, 0, {
          ...c,
          id: crypto.randomUUID(),
          name: c.name.slice(0, 120) + ' (2)',
          createdAt: now,
          modifiedAt: now,
          revision: 1,
        })
        break
      }
    }
  }
  requireLayer(
    comps.length <= 100 &&
      new TextEncoder().encode(JSON.stringify(comps)).length <= 14 * 1024 * 1024,
    'tooLarge',
  )
  return { ...doc, comps: comps.length ? comps : undefined, activeComp }
}
