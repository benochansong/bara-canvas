import { binding } from '../luma/model'
import { z } from 'zod'
import { build, type Mask } from '../selection/mask'
import { resample } from '../selection/filters'
import type { Matrix } from '../transform/matrix'
import type { Size } from '../../core/types/geometry'
import { check } from '../file/project/limits'

export const colors = ['r', 'g', 'b', 'a'] as const
export type Color = (typeof colors)[number]
export const semantics = [
  'ambientOcclusion',
  'roughness',
  'metallic',
  'smoothness',
  'glossiness',
  'height',
  'displacement',
  'opacity',
  'emissive',
  'detail',
  'damage',
  'wetness',
  'dirt',
  'normalX',
  'normalY',
  'normalZ',
  'custom',
] as const
export type Semantic = (typeof semantics)[number]
export const modes = [
  'normal',
  'add',
  'subtract',
  'multiply',
  'screen',
  'overlay',
  'softLight',
  'hardLight',
  'difference',
  'exclusion',
  'darken',
  'lighten',
  'divide',
  'minimum',
  'maximum',
] as const
export const methods = ['nearest', 'bilinear', 'bicubic', 'area'] as const
export const policies = ['customSize', 'first', 'largest', 'smallest', 'reject'] as const
export const layouts = ['ORM', 'ARM', 'RMA', 'MRA', 'Mask Map', 'RGBA', 'RGB', 'Normal'] as const
export type Layout = (typeof layouts)[number]
export const unit = z.number().min(0).max(1)
const side = z.int().min(1).max(8192)
const title = z.string().trim().min(1).max(100)
const ref = z
  .string()
  .max(100)
  .regex(
    /^(?:constant|merged|selection|(?:layer|raw|mask|vector|dual|filters|alpha|asset):[a-zA-Z0-9_-]+)$/,
  )
export const parts = [...colors, 'gray', 'delta'] as const
export type Part = (typeof parts)[number]
export const slot = z
  .strictObject({
    source: ref,
    part: z.enum(parts),
    semantic: z.enum(semantics),
    constant: unit,
    invert: z.boolean(),
    gain: z.number().min(0).max(16),
    offset: z.number().min(-2).max(2),
    min: unit,
    max: unit,
    gamma: z.number().min(0.05).max(10),
    contrast: z.number().min(0).max(16),
    method: z.enum(methods),
  })
  .refine((x) => x.min <= x.max)
export type Slot = z.infer<typeof slot>
export const materialKeys = ['baseColor', 'normal', 'emissive', 'opacity'] as const
export const packing = z.strictObject({
  version: z.literal(1),
  layout: z.enum(layouts),
  width: side,
  height: side,
  policy: z.enum(policies),
  slots: z.array(slot).length(4),
  rgb: z.boolean(),
  blue: z.boolean(),
  normalize: z.boolean(),
  convention: z.enum(['opengl', 'directx']),
  name: title,
  baseColor: ref,
  normal: ref,
  emissive: ref,
  opacity: ref,
  flipNormalY: z.boolean(),
})
export type Packing = z.infer<typeof packing>
export const pixelSchema = z.custom<Mask>(
  (v) => !!v && typeof v === 'object' && 'tiles' in v && 'box' in v && 'width' in v,
)
export const alphaSchema = z.strictObject({
  luminosity: binding.optional(),
  id: z.uuid(),
  name: title,
  kind: z.enum(['alpha', 'textureData']),
  precision: z.literal('uint8'),
  revision: z.int().nonnegative(),
  locked: z.boolean(),
  color: z.string().regex(/^#[a-f0-9]{6}$/i),
  opacity: unit,
  masked: z.boolean(),
  semantic: z.enum(semantics),
  pixels: pixelSchema,
})
export type Alpha = z.infer<typeof alphaSchema>
const assetSchema = z
  .strictObject({ id: z.uuid(), name: title, planes: z.array(pixelSchema).length(4) })
  .refine((a) =>
    a.planes.every((p) => p.width === a.planes[0]!.width && p.height === a.planes[0]!.height),
  )
export type Asset = z.infer<typeof assetSchema>
export const channelSchema = z
  .strictObject({
    version: z.literal(1),
    items: z.array(alphaSchema).max(64),
    assets: z.array(assetSchema).max(24),
    lab: packing.optional(),
  })
  .refine(
    (s) =>
      new Set(s.items.map((c) => c.name)).size === s.items.length &&
      new Set([...s.items, ...s.assets].map((c) => c.id)).size === s.items.length + s.assets.length,
  )
export type Channels = z.infer<typeof channelSchema>
export const empty = (): Channels => ({ version: 1, items: [], assets: [] })
export function streams(c?: Channels) {
  return c ? [...c.items.map((a) => a.pixels), ...c.assets.flatMap((a) => a.planes)] : []
}
export function extraBytes(before?: Channels, after?: Channels) {
  if (before === after) return 0
  const previous = new Set(streams(before)),
    seen = new Set([...previous].flatMap((p) => Object.values(p.tiles)))
  let bytes = 512
  for (const m of streams(after)) {
    if (previous.has(m)) continue
    bytes += 256 + Object.keys(m.tiles).length * 32
    for (const t of Object.values(m.tiles))
      if (typeof t !== 'number' && !seen.has(t)) {
        bytes += t.length
        seen.add(t)
      }
  }
  return bytes
}
export function reframeChannels(c: Channels, s: Size, m: Matrix): Channels {
  return {
    ...c,
    items: c.items.map((a) => ({
      ...a,
      pixels: resample(a.pixels, s, m),
      revision: a.revision + 1,
    })),
  }
}
export function unique(items: Alpha[], name = '') {
  const root = name.trim().slice(0, 90)
  if (root && !items.some((a) => a.name === root)) return root
  let i = 1
  while (items.some((a) => a.name === (root || 'Alpha') + ' ' + i)) i++
  return (root || 'Alpha') + ' ' + i
}
export function add(
  c: Channels,
  pixels: Mask,
  name = '',
  opts: Partial<Pick<Alpha, 'color' | 'opacity' | 'masked' | 'kind' | 'semantic'>> = {},
): Channels {
  check(c.items.length < 64, 'tooLarge')
  const a: Alpha = {
    name: unique(c.items, name),
    id: crypto.randomUUID(),
    kind: 'alpha',
    precision: 'uint8',
    locked: false,
    revision: 0,
    color: '#ff0000',
    opacity: 0.5,
    masked: true,
    semantic: 'custom',
    ...opts,
    pixels,
  }
  return { ...c, items: [...c.items, a] }
}
export function referenced(lab: Packing | undefined, id: string) {
  return (
    lab?.slots.some((s) => s.source === 'alpha:' + id) ||
    materialKeys.some((k) => lab?.[k] === 'alpha:' + id)
  )
}
export function change(
  c: Channels,
  id: string,
  patch: Partial<Omit<Alpha, 'id' | 'revision'>> | 'delete' | 'up' | 'down',
  detach = false,
): Channels {
  const index = c.items.findIndex((a) => a.id === id),
    a = c.items[index]
  check(
    a &&
      (!a.locked ||
        (typeof patch === 'object' && patch.locked === false && Object.keys(patch).length === 1)),
    'protectedLayer',
  )
  const items = c.items.slice()
  if (patch === 'delete') {
    items.splice(index, 1)
    if (c.lab && referenced(c.lab, id)) {
      check(detach, 'unsupportedFeature')
      const lab = structuredClone(c.lab)
      for (const slot of lab.slots) if (slot.source === 'alpha:' + id) slot.source = 'constant'
      for (const k of materialKeys) if (lab[k] === 'alpha:' + id) lab[k] = 'constant'
      return { ...c, items, lab }
    }
  } else if (typeof patch === 'string') {
    items.splice(index, 1)
    items.splice(Math.max(0, index + (patch === 'up' ? -1 : 1)), 0, a)
  } else {
    if (patch.name !== undefined)
      check(
        patch.name.trim() && !items.some((b) => b !== a && b.name === patch.name!.trim()),
        'invalidName',
      )
    items[index] = alphaSchema.parse({ ...a, ...patch, id, revision: a.revision + 1 })
  }
  return { ...c, items }
}
export const solid = (size: Size, v: number) => build(size, z.int().min(0).max(255).parse(v))
