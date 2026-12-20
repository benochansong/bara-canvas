import { z } from 'zod'
import type { Layer } from '../../core/layer/model'
import { modes } from '../../core/layer/blend'
import { effectTypes, minimum } from '../../core/layer/effects'
const id = z.uuid(),
  side = z.int().positive().max(8192),
  coord = z.number().min(-1e9).max(1e9)
export const filterTypes = [...effectTypes, 'gaussianBlur'] as const
export const filterSchema = z
  .strictObject({
    id,
    type: z.enum(filterTypes),
    enabled: z.boolean(),
    amount: z.int().min(-100).max(100),
    opacity: z.int().min(0).max(100),
    blendMode: z.enum(modes),
    revision: z.int().nonnegative(),
    version: z.literal(1),
  })
  .refine((f) => f.amount >= (f.type === 'gaussianBlur' ? 0 : minimum(f.type)))
export const filtersSchema = z
  .array(filterSchema)
  .max(32)
  .refine((fs) => new Set(fs.map((f) => f.id)).size === fs.length)
export type Filter = z.infer<typeof filterSchema>
export function newFilter(type: Filter['type']): Filter {
  return {
    id: crypto.randomUUID(),
    enabled: true,
    version: 1,
    revision: 0,
    type,
    opacity: 100,
    blendMode: 'normal',
    amount: type === 'gaussianBlur' ? 5 : type === 'grayscale' || type === 'invert' ? 100 : 20,
  }
}
const label = z.string().trim().min(1).max(255)
export const assetSchema = z.strictObject({
  id,
  version: z.literal(1),
  revision: z.int().positive(),
  kind: z.enum(['embedded', 'linked']),
  name: label,
  filename: label,
  format: z.string().min(1).max(60),
  width: side,
  height: side,
  updated: z.int().nonnegative(),
  modified: z.int().nonnegative(),
  bytes: z.int().nonnegative(),
  original: z.boolean(),
  edited: z.boolean(),
  children: z.array(id).max(1024),
  depth: z.int().min(1).max(16),
})
export const placementSchema = z.strictObject({
  x: coord,
  y: coord,
  width: side,
  height: side,
  transform: z.tuple([coord, coord, coord, coord, coord, coord]),
  projection: z.tuple([coord, coord]).optional(),
  pivot: z.strictObject({ x: coord, y: coord }).optional(),
})
export const policies = ['fit', 'fill', 'stretch', 'actual', 'preserve'] as const
export type Policy = (typeof policies)[number]
export const wireSmart = z.strictObject({
  asset: assetSchema,
  baseline: placementSchema,
  filters: filtersSchema,
  policy: z.enum(policies),
})
export type Asset = z.infer<typeof assetSchema> & { content: Blob; source?: Blob }
export type Smart = Omit<z.infer<typeof wireSmart>, 'asset'> & { asset: Asset }
export type SmartLayer = Layer & { type: 'image'; resourceId: string; smart: Smart }
export function smartLayer(l?: Layer): l is SmartLayer {
  return l?.type === 'image' && !!l.smart
}
export function uniqueAssets(layers: Layer[]) {
  return [
    ...new Map(layers.filter(smartLayer).map((l) => [l.smart.asset.id, l.smart.asset])).values(),
  ]
}
export function baseline({ x, y, width, height, transform, projection, pivot }: Layer) {
  return { x, y, width, height, transform, projection, pivot }
}
export function dependencies(
  assets: Pick<Asset, 'id' | 'children' | 'depth'>[],
  ancestors: string[],
) {
  const children = [...new Set(assets.flatMap((a) => [a.id, ...a.children]))],
    depth = 1 + Math.max(0, ...assets.map((a) => a.depth))
  if (children.some((id) => ancestors.includes(id)) || new Set(ancestors).size !== ancestors.length)
    throw Error('smartCycle')
  if (depth + Math.max(0, ancestors.length - 1) > 16 || children.length > 1024)
    throw Error('smartDepth')
  return { children, depth }
}
export function packInstance(s: Smart) {
  const { content, source, ...asset } = s.asset
  if (!content?.size || asset.original !== !!source?.size) throw Error('invalidProject')
  return wireSmart.parse({ ...s, asset })
}
export const entry = (key: string, original = false) =>
  'assets/smart/' + key + (original ? '.bin' : '.bcanvas')
export const linkStates = [
  'AVAILABLE',
  'MODIFIED',
  'MISSING',
  'PERMISSION_REQUIRED',
  'UNSUPPORTED',
  'ERROR',
  'CACHED',
] as const
export type LinkState = (typeof linkStates)[number]
