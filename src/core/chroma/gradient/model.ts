import { z } from 'zod'
import { type Color } from '../math'
import { fromHex } from '../text'
import { methods } from '../mix'
import { grid, validMesh } from './mesh'
export const types = [
  'Linear',
  'Radial',
  'Angular',
  'Conic',
  'Reflected',
  'Diamond',
  'Square',
  'Elliptical',
  'Polygon',
  'Spiral',
  'Star',
  'Wave',
  'Noise',
  'Freeform',
  'Mesh',
] as const
export const spaces = [...methods, 'display-p3'] as const
export const routes = ['shorter', 'longer', 'increasing', 'decreasing'] as const
export const curves = [
  'Linear',
  'Smoothstep',
  'Smootherstep',
  'Ease In',
  'Ease Out',
  'Ease In Out',
  'Cubic Bezier',
  'Step',
  'Custom Curve',
] as const
export const spreads = ['Pad', 'Repeat', 'Reflect', 'Transparent Outside', 'Custom Repeat'] as const
export const dithers = [
  'None',
  'Ordered',
  'Bayer',
  'Blue Noise',
  'Random',
  'Error Diffusion',
] as const
export const falloffs = ['IDW', 'Gaussian', 'RBF'] as const
export const modes = ['Smooth', 'Corner', 'Symmetric', 'Independent'] as const
export const anchors = ['Normalized', 'Document', 'Layer', 'Object'] as const
export const handles = ['left', 'right', 'up', 'down'] as const
export const criteria = ['Linear Y', 'Lab L', 'OKLab L', 'Red', 'Green', 'Blue'] as const
export const uid = () => crypto.randomUUID()
const length = (n: number) => z.string().max(n),
  id = z.string().regex(/^[\w-]{1,96}$/)
const title = length(128).min(1),
  unit = z.number().min(0).max(1),
  coord = z.number().min(-16).max(16)
const xy = z.strictObject({ x: coord, y: coord })
const ink = z.strictObject({ v: z.tuple([coord, coord, coord]), a: unit })
const stop = {
  id,
  position: unit,
  midpoint: z.number().min(0.01).max(0.99),
  order: z.int().min(0).max(65535),
  locked: z.boolean(),
  easing: z.enum(curves),
  curve: z.tuple([unit, unit, unit, unit]),
}
const free = {
  ...xy.shape,
  id,
  color: ink,
  locked: z.boolean(),
  radius: z.number().min(0.001).max(8),
  strength: z.number().min(0).max(100),
}
const node = z.strictObject({
  ...xy.shape,
  id,
  color: ink,
  locked: z.boolean(),
  mode: z.enum(modes),
  left: xy,
  right: xy,
  up: xy,
  down: xy,
})
const mesh = z.strictObject({
  rows: z.int().min(2).max(16),
  cols: z.int().min(2).max(16),
  nodes: z.array(node).max(256),
})
const angle = z.number().min(-3600).max(3600),
  positive = z.number().min(0.001).max(100)
const seed = z.int().min(0).max(4294967295)
const pair = z.tuple([unit, unit])
const shape = z.strictObject({
  id,
  schemaVersion: z.literal(1),
  name: title,
  description: length(2048),
  tags: z.array(title).max(64),
  folder: length(96),
  type: z.enum(types),
  colorStops: z
    .array(z.strictObject({ ...stop, color: ink, role: length(128) }))
    .min(2)
    .max(256),
  opacityStops: z
    .array(z.strictObject({ ...stop, opacity: unit }))
    .min(2)
    .max(256),
  space: z.enum(spaces),
  hue: z.enum(routes),
  alpha: z.enum(['Premultiplied', 'Straight']),
  transparency: z.boolean(),
  smoothness: unit,
  start: xy,
  end: xy,
  focal: xy,
  inner: unit,
  aspect: positive,
  sweep: z.number().min(1).max(360),
  clockwise: z.boolean(),
  seam: z.boolean(),
  sides: z.int().min(3).max(64),
  star: z.number().min(0.01).max(1),
  frequency: positive,
  amplitude: coord,
  phase: angle,
  transform: z.strictObject({
    offset: xy,
    x: positive,
    y: positive,
    rotation: angle,
    skew: coord,
    flipX: z.boolean(),
    flipY: z.boolean(),
  }),
  anchor: z.enum(anchors),
  reverse: z.boolean(),
  spread: z.enum(spreads),
  repeat: z.strictObject({ count: z.int().min(1).max(512), gap: unit, phase: coord, start: coord }),
  dither: z.strictObject({
    method: z.enum(dithers),
    size: z.int().min(1).max(64),
    strength: z.number().min(0).max(16),
    seed,
    color: z.boolean(),
  }),
  noise: z.strictObject({
    method: z.enum(['Value', 'Perlin', 'Fractal']),
    scale: positive,
    roughness: unit,
    seed,
    color: pair,
    brightness: pair,
    saturation: pair,
    opacity: pair,
  }),
  free: z
    .array(
      z.strictObject({
        ...free,
        path: z
          .strictObject({
            end: xy,
            c1: xy,
            c2: xy,
            closed: z.boolean(),
            straight: z.boolean(),
            endColor: ink,
          })
          .optional(),
      }),
    )
    .max(128),
  weight: z.enum(falloffs),
  mesh,
  map: z.strictObject({
    basis: z.enum(criteria),
    black: unit,
    white: unit,
    midtone: z.number().min(0.01).max(0.99),
    strength: unit,
  }),
  notes: length(2048),
  origin: length(128),
})
export type Definition = z.infer<typeof shape>
export type Mesh = Definition['mesh']
export type Node = Mesh['nodes'][number]
export type Field = Definition['free'][number]
export type Stop = Definition['colorStops'][number] | Definition['opacityStops'][number]
export const unique = (a: { id: string }[]) => new Set(a.map((p) => p.id)).size === a.length
export const schema = shape.refine(
  (g) =>
    g.map.black < g.map.white &&
    unique([...g.colorStops, ...g.opacityStops, ...g.free, ...g.mesh.nodes]) &&
    g.mesh.nodes.length === g.mesh.cols * g.mesh.rows &&
    validMesh(g.mesh) &&
    (g.type !== 'Freeform' || g.free.length > 0),
)
export const book = z
  .array(schema)
  .max(256)
  .refine((v) => unique(v) && new TextEncoder().encode(JSON.stringify(v)).length <= 8 * 1024 ** 2)
export const fresh = (position: number, order: number) => ({
  id: uid(),
  position,
  order,
  midpoint: 0.5,
  easing: 'Linear' as const,
  locked: false,
  curve: [0.25, 0.1, 0.25, 1] as [number, number, number, number],
})
export const field = (x: number, y: number, color: Color): Field => ({
  x,
  y,
  id: uid(),
  color,
  locked: false,
  radius: 0.45,
  strength: 1,
})
export const identity = {
  offset: { x: 0, y: 0 },
  x: 1,
  y: 1,
  rotation: 0,
  skew: 0,
  flipX: false,
  flipY: false,
}
export function create(
  name = 'Aurora',
  colors: Color[] = ['#171936', '#5553cc', '#3dc8dd', '#c5ffdc'].map((s) => fromHex(s)),
): Definition {
  if (colors.length < 2 || colors.length > 256) throw Error('stops')
  const first = colors[0]!,
    last = colors.at(-1)!
  return {
    id: uid(),
    schemaVersion: 1,
    name,
    description: '',
    tags: [],
    folder: '',
    type: 'Linear',
    colorStops: colors.map((color, i) => ({
      ...fresh(i / (colors.length - 1), i),
      color,
      role: '',
    })),
    opacityStops: [0, 1].map((i) => ({ ...fresh(i, i), opacity: 1 })),
    space: 'oklab',
    hue: 'shorter',
    alpha: 'Premultiplied',
    transparency: true,
    smoothness: 0,
    start: { x: 0, y: 0.5 },
    end: { x: 1, y: 0.5 },
    focal: { x: 0, y: 0 },
    inner: 0,
    aspect: 1,
    sweep: 360,
    clockwise: true,
    seam: false,
    sides: 5,
    star: 0.46,
    frequency: 3,
    amplitude: 0.12,
    phase: 0,
    transform: identity,
    anchor: 'Normalized',
    reverse: false,
    spread: 'Pad',
    repeat: { count: 3, gap: 0, phase: 0, start: 0 },
    dither: { method: 'None', size: 1, strength: 1, seed: 55, color: false },
    noise: {
      method: 'Fractal',
      scale: 5,
      roughness: 0.55,
      seed: 55,
      color: [0, 1],
      brightness: [1, 1],
      saturation: [1, 1],
      opacity: [1, 1],
    },
    free: [field(0.13, 0.2, first), field(0.84, 0.32, colors[1]!), field(0.52, 0.88, last)],
    weight: 'IDW',
    mesh: grid(3, 3, colors),
    map: { basis: 'Linear Y', black: 0, white: 1, midtone: 0.5, strength: 1 },
    notes: '',
    origin: 'Custom',
  }
}
export function kind(g: Definition, type: Definition['type']): Definition {
  const centered = !['Linear', 'Wave', 'Freeform', 'Mesh', 'Noise'].includes(type)
  return {
    ...g,
    type,
    free: g.free.length ? g.free : [field(0.5, 0.5, g.colorStops[0]!.color)],
    start: { x: centered ? 0.5 : 0, y: 0.5 },
    end: { x: 1, y: 0.5 },
    aspect: type === 'Elliptical' ? 0.56 : 1,
  }
}
