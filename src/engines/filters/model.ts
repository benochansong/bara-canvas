import { z } from 'zod'
import { modes } from '../../core/layer/blend'
import type { Matrix } from '../transform/matrix'
import { maskSchema, mapMask } from '../clipboard/mask'
import { vectorSchema, duplicateVector, mapVector } from '../vector/model'
const num = (min: number, max: number, step = 1) =>
  (step === 1 ? z.int() : z.number()).min(min).max(max)
const hex = z.string().regex(/^#[0-9a-f]{6}$/i)
export const parameters = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('gaussianBlur'),
    radius: num(0, 1000, 0.1).default(5),
    spread: z.boolean().default(false),
  }),
  z.strictObject({
    type: z.literal('boxBlur'),
    radiusX: num(0, 500, 1).default(5),
    radiusY: num(0, 500, 1).default(5),
    spread: z.boolean().default(false),
  }),
  z.strictObject({
    type: z.literal('motionBlur'),
    angle: num(-180, 180, 1).default(0),
    distance: num(0, 2000, 1).default(24),
    quality: num(3, 96, 1).default(24),
    centered: z.boolean().default(true),
    spread: z.boolean().default(false),
  }),
  z.strictObject({
    type: z.literal('radialBlur'),
    mode: z.enum(['spin', 'zoom']).default('spin'),
    amount: num(0, 100, 1).default(12),
    centerX: num(0, 100, 0.1).default(50),
    centerY: num(0, 100, 0.1).default(50),
    quality: num(3, 96, 1).default(24),
    reverse: z.boolean().default(false),
    spread: z.boolean().default(false),
  }),
  z.strictObject({
    type: z.literal('surfaceBlur'),
    radius: num(0, 100, 1).default(6),
    threshold: num(0, 255, 1).default(26),
    edges: z.boolean().default(true),
    quality: num(2, 10, 1).default(5),
  }),
  z.strictObject({
    type: z.literal('lensBlur'),
    radius: num(0, 160, 1).default(9),
    focus: num(0, 255, 1).default(0),
    depth: z.enum(['uniform', 'mask', 'alpha', 'depthMap']).default('uniform'),
    shape: z
      .enum(['circle', 'triangle', 'square', 'pentagon', 'hexagon', 'octagon', 'polygon'])
      .default('circle'),
    blades: num(3, 12, 1).default(7),
    angle: num(-180, 180, 1).default(0),
    threshold: num(0, 255, 1).default(220),
    brightness: num(0, 100, 1).default(0),
    grain: num(0, 40, 1).default(0),
    seed: num(0, 2147483647, 1).default(517),
    quality: num(8, 128, 1).default(40),
  }),
  z.strictObject({ type: z.literal('sharpen'), strength: num(0, 200, 1).default(100) }),
  z.strictObject({
    type: z.literal('sharpenMore'),
    strength: num(0, 300, 1).default(125),
    threshold: num(0, 255, 1).default(3),
    shadows: num(0, 100, 1).default(20),
    highlights: num(0, 100, 1).default(20),
  }),
  z.strictObject({
    type: z.literal('unsharpMask'),
    amount: num(0, 500, 1).default(100),
    radius: num(0, 250, 0.1).default(3),
    threshold: num(0, 255, 1).default(2),
    luminosity: z.boolean().default(false),
    shadows: num(0, 100, 1).default(0),
    highlights: num(0, 100, 1).default(0),
  }),
  z.strictObject({
    type: z.literal('smartSharpen'),
    amount: num(0, 500, 1).default(130),
    radius: num(0, 80, 0.1).default(4),
    reduce: num(0, 100, 1).default(25),
    remove: z.enum(['gaussianBlur', 'lensBlur', 'motionBlur']).default('gaussianBlur'),
    angle: num(-180, 180, 1).default(0),
    shadows: num(0, 100, 1).default(15),
    highlights: num(0, 100, 1).default(15),
  }),
  z.strictObject({ type: z.literal('highPass'), radius: num(0.1, 250, 0.1).default(5) }),
  z.strictObject({
    type: z.literal('noiseReduction'),
    strength: num(0, 100, 1).default(65),
    preserve: num(0, 100, 1).default(45),
    colorNoise: num(0, 100, 1).default(60),
    sharpen: num(0, 100, 1).default(10),
    jpeg: z.boolean().default(false),
  }),
  z.strictObject({
    type: z.literal('addNoise'),
    amount: num(0, 400, 0.1).default(8),
    distribution: z.enum(['uniform', 'gaussian']).default('uniform'),
    mono: z.boolean().default(true),
    seed: num(0, 2147483647, 1).default(1234),
  }),
  z.strictObject({
    type: z.literal('median'),
    radius: num(0, 100, 1).default(2),
    mode: z.enum(['rgb', 'luminance']).default('rgb'),
  }),
  z.strictObject({
    type: z.literal('dustScratches'),
    radius: num(0, 100, 1).default(2),
    threshold: num(0, 255, 1).default(25),
  }),
  z.strictObject({
    type: z.literal('emboss'),
    angle: num(-180, 180, 1).default(135),
    height: num(1, 100, 1).default(2),
    amount: num(0, 500, 1).default(120),
    mono: z.boolean().default(true),
    reverse: z.boolean().default(false),
  }),
  z.strictObject({
    type: z.literal('findEdges'),
    strength: num(0, 300, 1).default(105),
    threshold: num(0, 255, 1).default(8),
    width: num(1, 10, 1).default(1),
    invert: z.boolean().default(true),
    mono: z.boolean().default(true),
  }),
  z.strictObject({
    type: z.literal('mosaic'),
    size: num(1, 500, 1).default(12),
    offsetX: num(-500, 500, 1).default(0),
    offsetY: num(-500, 500, 1).default(0),
    preserveAlpha: z.boolean().default(true),
  }),
  z.strictObject({
    type: z.literal('pixelate'),
    size: num(1, 500, 1).default(10),
    sample: z.enum(['center', 'corner']).default('center'),
    alignment: z.enum(['origin', 'center']).default('origin'),
  }),
  z.strictObject({
    type: z.literal('diffuse'),
    mode: z.enum(['normal', 'darken', 'lighten', 'anisotropic']).default('normal'),
    amount: num(0, 100, 1).default(75),
    radius: num(1, 25, 1).default(2),
    iterations: num(1, 8, 1).default(1),
    seed: num(0, 2147483647, 1).default(568),
  }),
  z.strictObject({
    type: z.literal('oilPaint'),
    stylize: num(0, 100, 1).default(85),
    clean: num(0, 100, 1).default(50),
    brush: num(1, 40, 1).default(5),
    detail: num(0, 100, 1).default(30),
    lighting: z.boolean().default(true),
    shine: num(0, 100, 1).default(30),
    angle: num(-180, 180, 1).default(35),
  }),
  z.strictObject({
    type: z.literal('glowingEdges'),
    width: num(1, 10, 1).default(2),
    brightness: num(0, 400, 1).default(175),
    smoothness: num(0, 20, 1).default(3),
    glowRadius: num(0, 120, 1).default(12),
    intensity: num(0, 400, 1).default(120),
    color: hex.default('#24dfff'),
    preserveColor: z.boolean().default(false),
  }),
])
export type Parameters = z.infer<typeof parameters>
export type Kind = Parameters['type']
export type Params<K extends Kind> = Extract<Parameters, { type: K }>
export const kinds = parameters.options.map((o) => o.shape.type.value)
export type Field = {
  name: string
  min?: number
  max?: number
  step?: number
  options?: readonly string[]
}
export const descriptions = Object.fromEntries(
  parameters.options.map((o) => [
    o.shape.type.value,
    Object.entries(o.shape).flatMap(([name, definition]): Field[] => {
      if (name === 'type' || !(definition instanceof z.ZodDefault)) return []
      const v = definition.unwrap()
      if (v instanceof z.ZodNumber)
        return [{ name, min: v.minValue ?? 0, max: v.maxValue ?? 100, step: v.isInt ? 1 : 0.1 }]
      if (v instanceof z.ZodEnum) return [{ name, options: v.options as string[] }]
      return [{ name }]
    }),
  ]),
) as Record<Kind, Field[]>
export const category = {
  gaussianBlur: 'Blur',
  boxBlur: 'Blur',
  motionBlur: 'Blur',
  radialBlur: 'Blur',
  surfaceBlur: 'Blur',
  lensBlur: 'Blur',
  sharpen: 'Sharpen',
  sharpenMore: 'Sharpen',
  unsharpMask: 'Sharpen',
  smartSharpen: 'Sharpen',
  highPass: 'Sharpen',
  noiseReduction: 'Noise',
  addNoise: 'Noise',
  median: 'Noise',
  dustScratches: 'Noise',
  emboss: 'Stylize',
  findEdges: 'Stylize',
  mosaic: 'Pixelate',
  pixelate: 'Pixelate',
  diffuse: 'Stylize',
  oilPaint: 'Artistic',
  glowingEdges: 'Creative',
} as const
const common = {
  id: z.uuid(),
  revision: z.int().nonnegative(),
  enabled: z.boolean(),
  mask: maskSchema.optional(),
}
export const nodeSchema = z.strictObject({
  ...common,
  algorithmVersion: z.literal(1),
  parameterVersion: z.literal(1),
  opacity: z.number().min(0).max(100),
  blendMode: z.enum(modes),
  parameters,
  depthMap: maskSchema.optional(),
})
export const stackSchema = z
  .strictObject({
    ...common,
    version: z.literal(1),
    space: z.literal('srgb8'),
    vector: vectorSchema.optional(),
    filters: z.array(nodeSchema).max(64),
    unavailable: z.array(z.string().max(1048576)).max(64).optional(),
  })
  .refine((s) => new Set(s.filters.map((f) => f.id)).size === s.filters.length)
export type Filter = z.infer<typeof nodeSchema>
export type Stack = z.infer<typeof stackSchema>
export function create(type: Kind): Filter {
  return {
    id: crypto.randomUUID(),
    enabled: true,
    revision: 0,
    opacity: 100,
    blendMode: 'normal',
    algorithmVersion: 1,
    parameterVersion: 1,
    parameters: parameters.parse({ type }),
  }
}
export const empty = (): Stack => ({
  id: crypto.randomUUID(),
  enabled: true,
  revision: 0,
  version: 1,
  space: 'srgb8',
  filters: [],
})
const copyMask = (m?: Filter['mask']) => m && { ...m, id: crypto.randomUUID() }
export const duplicate = (f: Filter): Filter => ({
  ...f,
  id: crypto.randomUUID(),
  parameters: { ...f.parameters },
  mask: copyMask(f.mask),
  depthMap: copyMask(f.depthMap),
})
export const copyStack = (s: Stack): Stack => ({
  ...s,
  id: crypto.randomUUID(),
  filters: s.filters.map(duplicate),
  mask: copyMask(s.mask),
  vector: s.vector && duplicateVector(s.vector),
})
export function order(s: Stack, index: number, to: number, copy = false) {
  const filters = s.filters.slice()
  const source = filters[index]
  if (!source || (copy && filters.length >= 64)) return s
  if (!copy) filters.splice(index, 1)
  filters.splice(Math.max(0, to), 0, copy ? duplicate(source) : source)
  return { ...s, filters, revision: s.revision + 1 }
}
export function change(s: Stack, i: number, update: Partial<Filter>) {
  return {
    ...s,
    revision: s.revision + 1,
    filters: s.filters.map((f, j) => (j === i ? { ...f, ...update, revision: f.revision + 1 } : f)),
  }
}
export function usable(l: import('../../core/layer/model').Layer) {
  return (
    !l.retouch &&
    !l.localFilter &&
    ((l.type === 'group' && l.composition !== 'passThrough') || !!l.resourceId)
  )
}
export function recover(raw: unknown): Stack {
  const valid = stackSchema.safeParse(raw)
  if (valid.success) return valid.data
  const record = raw as Partial<Stack>,
    base = empty(),
    bad: string[] = [],
    ids = new Set<string>()
  const filters: Filter[] = []
  if (Array.isArray(record?.filters) && record.filters.length <= 64) {
    for (const item of record.filters) {
      const one = nodeSchema.safeParse(item)
      if (one.success && !ids.has(one.data.id)) {
        filters.push(one.data)
        ids.add(one.data.id)
      } else bad.push(JSON.stringify(item).slice(0, 1048576))
    }
    const clean = stackSchema.safeParse({ ...record, filters, unavailable: bad })
    if (clean.success) return clean.data
  }
  return { ...base, enabled: false, unavailable: [JSON.stringify(raw).slice(0, 1048576)] }
}
export function mapStack(s: Stack, m: Matrix): Stack {
  const move = (a?: Filter['mask']) => a && mapMask(a, m)
  return {
    ...s,
    revision: s.revision + 1,
    mask: move(s.mask),
    vector: s.vector && mapVector(s.vector, m),
    filters: s.filters.map((f) =>
      f.mask || f.depthMap
        ? { ...f, mask: move(f.mask), depthMap: move(f.depthMap), revision: f.revision + 1 }
        : f,
    ),
  }
}
