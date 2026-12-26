import { schema as gradientDefinition } from '../../core/chroma/gradient/model'
import { z } from 'zod'
import { modes } from '../../core/layer/blend'
const pct = z.number().min(0).max(100),
  scale = z.number().min(1).max(1000),
  angle = z.number().min(0).max(360),
  altitude = z.number().min(0).max(90)
const offset = z.number().min(-100000).max(100000),
  size = z.number().min(0).max(1000),
  distance = size.or(z.number().min(0).max(3000))
const color = z.string().regex(/^#[0-9a-f]{6}$/i),
  blendMode = z.enum(modes),
  flag = z.boolean()
const stop = { at: pct, mid: z.number().min(1).max(99) }
export const gradientSchema = z.strictObject({
  colors: z
    .array(z.strictObject({ ...stop, color }))
    .min(2)
    .max(64),
  alpha: z
    .array(z.strictObject({ ...stop, opacity: pct }))
    .min(2)
    .max(64),
})
export type Gradient = z.infer<typeof gradientSchema>
export const patternNames = [
  'Checkerboard',
  'Fine Grid',
  'Technical Grid',
  'Blueprint Grid',
  'Diagonal Lines',
  'Cross Hatch',
  'Halftone Dots',
  'Hexagon',
  'Carbon Fiber',
  'Fabric',
  'Paper Grain',
  'Noise Texture',
  'Brick',
  'Concrete',
  'Brushed Metal',
  'Geometric Lines',
  'Hammered Metal',
  'Fine Leather',
  'Rough Leather',
  'Sandstone',
  'Polished Stone',
  'Wood Grain',
  'Diamond Plate',
] as const
const side = z.int().min(1).max(256)
export const bitmapSchema = z
  .strictObject({
    width: side,
    height: side,
    rgba: z
      .string()
      .max(349528)
      .regex(/^[A-Za-z0-9+/]+={0,2}$/),
  })
  .refine((v) => {
    try {
      return atob(v.rgba).length === v.width * v.height * 4
    } catch {
      return false
    }
  })
export const patternSchema = z.union([
  z.enum(patternNames),
  z.strictObject({ name: z.string().trim().min(1).max(80), pixels: bitmapSchema }),
])
export type Pattern = z.infer<typeof patternSchema>
export const lightSchema = z.strictObject({ angle, altitude })
export type Light = z.infer<typeof lightSchema>
export const sunlight: Light = { angle: 120, altitude: 30 }
const common = {
  id: z.uuid(),
  version: z.literal(1),
  name: z.string().trim().min(1).max(80).optional(),
  enabled: flag,
  opacity: pct,
  blendMode,
}
const layout = { x: offset, y: offset, angle, scale, linked: flag }
const gradient = {
  ...layout,
  chromaGradient: gradientDefinition.optional(),
  gradientAxis: z.enum(['Object', 'Document', 'Across', 'Path']).optional(),
  gradientPath: z
    .array(z.strictObject({ x: z.number(), y: z.number() }))
    .min(2)
    .max(2048)
    .optional(),
  gradient: gradientSchema,
  kind: z.enum(['linear', 'radial', 'angular', 'reflected', 'diamond']),
  reverse: flag,
  dither: flag,
}
const pattern = { ...layout, pattern: patternSchema }
export const contour = z
  .array(z.strictObject({ x: pct, y: pct, smooth: flag.optional() }))
  .min(2)
  .max(32)
  .refine(
    (a) => a[0]?.x === 0 && a.at(-1)?.x === 100 && a.every((p, i) => i === 0 || p.x > a[i - 1]!.x),
  )
const shade = {
  ...common,
  size,
  color,
  contour,
  aa: flag,
  seed: z.int().min(0).max(4294967295).optional(),
}
const cast = { ...shade, angle, global: flag, distance, spread: pct, noise: pct }
const glow = {
  ...shade,
  spread: pct,
  noise: pct,
  gradient: gradientSchema,
  fill: z.enum(['solid', 'gradient']),
  technique: z.enum(['softer', 'precise']),
  range: z.number().min(1).max(100),
  jitter: pct,
}
export const effectSchema = z.discriminatedUnion('type', [
  z.strictObject({ ...common, type: z.literal('colorOverlay'), color }),
  z.strictObject({ ...common, type: z.literal('gradientOverlay'), ...gradient }),
  z.strictObject({ ...common, type: z.literal('patternOverlay'), ...pattern }),
  z.strictObject({
    ...common,
    type: z.literal('stroke'),
    size: scale,
    position: z.enum(['outside', 'inside', 'center']),
    aa: flag,
    fill: z.enum(['solid', 'gradient', 'pattern']),
    color,
    ...gradient,
    pattern: patternSchema,
  }),
  z.strictObject({ ...cast, type: z.literal('dropShadow'), knockout: flag }),
  z.strictObject({ ...cast, type: z.literal('innerShadow') }),
  z.strictObject({ ...glow, type: z.literal('outerGlow') }),
  z.strictObject({ ...glow, type: z.literal('innerGlow'), source: z.enum(['center', 'edge']) }),
  z.strictObject({ ...shade, type: z.literal('satin'), angle, distance, invert: flag }),
  z.strictObject({
    ...common,
    type: z.literal('bevel'),
    ...pattern,
    angle,
    altitude,
    global: flag,
    aa: flag,
    style: z.enum(['outerBevel', 'innerBevel', 'emboss', 'pillow', 'strokeEmboss']),
    technique: z.enum(['smooth', 'chiselHard', 'chiselSoft']),
    depth: scale,
    down: flag,
    size,
    soften: pct,
    contour,
    gloss: contour,
    highlightMode: blendMode,
    shadowMode: blendMode,
    highlight: color,
    shadow: color,
    high: pct,
    low: pct,
    texture: flag,
    textureDepth: z.number().min(-1000).max(1000),
    invert: flag,
  }),
])
export type Fx = z.infer<typeof effectSchema>
export type Kind = Fx['type']
export const kinds = effectSchema.options.map((s) => s.shape.type.value)
export const ready: Kind[] = kinds.slice()
export const unknownSchema = z
  .looseObject({
    type: z.string().min(1).max(80),
    id: z.uuid(),
    version: z.int().positive().optional(),
  })
  .refine((e) => !kinds.some((k) => k === e.type) || (e.version ?? 1) > 1)
export type Entry = Fx | z.infer<typeof unknownSchema>
export function known(e: Entry): e is Fx {
  return e.version === 1 && kinds.some((k) => k === e.type)
}
export function supported(e: Entry): e is Fx {
  return known(e) && ready.includes(e.type)
}
export const styleSchema = z
  .strictObject({
    id: z.uuid(),
    version: z.literal(1),
    enabled: flag,
    withGeometry: flag.optional(),
    scale,
    effects: z.array(z.union([effectSchema, unknownSchema])).max(32),
  })
  .refine((s) => new Set(s.effects.map((e) => e.id)).size === s.effects.length)
export type Style = z.infer<typeof styleSchema>
export const visibleStyle = (s?: Style) =>
  !!s?.enabled && s.effects.some((e) => supported(e) && e.enabled && e.opacity > 0)
export function stops(colors: string[], fade = false): Gradient {
  return {
    colors: colors.map((color, i) => ({ color, at: (i * 100) / (colors.length - 1), mid: 50 })),
    alpha: [
      { at: 0, mid: 50, opacity: 100 },
      { at: 100, mid: 50, opacity: fade ? 0 : 100 },
    ],
  }
}
export const diagonal = () => [
  { x: 0, y: 0 },
  { x: 100, y: 100 },
]
export function makeFx<K extends Kind>(
  type: K,
  values: Record<string, unknown> = {},
): Extract<Fx, { type: K }> {
  const common = {
    type,
    id: crypto.randomUUID(),
    version: 1,
    enabled: true,
    opacity: 100,
    blendMode: 'normal',
  }
  const layout = { x: 0, y: 0, angle: 0, scale: 100, linked: true }
  const gradient = {
    ...layout,
    gradient: stops(['#000000', '#ffffff']),
    kind: 'linear',
    reverse: false,
    dither: false,
  }
  const pattern = { ...layout, pattern: patternNames[0] }
  const shade = { size: 12, color: '#000000', contour: diagonal(), aa: true }
  const cast = {
    ...shade,
    blendMode: 'multiply',
    angle: 120,
    global: true,
    distance: 8,
    spread: 0,
    noise: 0,
    opacity: 50,
  }
  const glow = {
    ...shade,
    blendMode: 'screen',
    size: 25,
    color: '#45d9ff',
    spread: 5,
    noise: 0,
    gradient: gradient.gradient,
    fill: 'solid',
    technique: 'softer',
    range: 50,
    jitter: 0,
    opacity: 75,
  }
  const options = {
    colorOverlay: { color: '#ffffff' },
    gradientOverlay: gradient,
    patternOverlay: pattern,
    stroke: {
      ...gradient,
      ...pattern,
      color: shade.color,
      fill: 'solid',
      size: 3,
      aa: true,
      position: 'outside',
    },
    dropShadow: { ...cast, knockout: true },
    innerShadow: cast,
    outerGlow: glow,
    innerGlow: { ...glow, source: 'edge' },
    satin: {
      ...shade,
      blendMode: 'multiply',
      opacity: 50,
      angle: 19,
      distance: 11,
      size: 14,
      invert: false,
    },
    bevel: {
      ...pattern,
      ...sunlight,
      global: true,
      aa: true,
      style: 'innerBevel',
      technique: 'smooth',
      depth: 100,
      down: false,
      size: 6,
      soften: 1,
      contour: diagonal(),
      gloss: diagonal(),
      highlightMode: 'screen',
      shadowMode: 'multiply',
      highlight: '#ffffff',
      shadow: '#000000',
      high: 75,
      low: 75,
      texture: false,
      textureDepth: 25,
      invert: false,
    },
  }
  return effectSchema.parse({ ...common, ...options[type], ...values, type }) as Extract<
    Fx,
    { type: K }
  >
}
export function makeStyle(...effects: Entry[]): Style {
  return { id: crypto.randomUUID(), enabled: true, version: 1, scale: 100, effects }
}
export function copyStyle(s: Style): Style {
  return {
    ...structuredClone(s),
    id: crypto.randomUUID(),
    effects: s.effects.map((e) => ({ ...structuredClone(e), id: crypto.randomUUID() })),
  }
}
export function scaled(s: Style | undefined, ratio: number) {
  return s ? { ...s, scale: Math.max(1, Math.min(1000, s.scale * ratio)) } : undefined
}
export const vector = (a: number, d: number) => ({
  x: -Math.cos((a * Math.PI) / 180) * d,
  y: Math.sin((a * Math.PI) / 180) * d,
})
export function margin(e: Fx) {
  switch (e.type) {
    case 'stroke':
      return e.size * (e.position === 'outside' ? 1 : e.position === 'center' ? 0.5 : 0)
    case 'dropShadow':
      return e.distance + e.size * 2 + 2
    case 'outerGlow':
      return e.size * 2 + 2
    case 'bevel':
      return e.style === 'innerBevel' ? 0 : e.size + e.soften * 2 + 2
    default:
      return 0
  }
}
export function overflow(s?: Style) {
  if (!s?.enabled) return 0
  return Math.ceil(
    (Math.max(0, ...s.effects.map((e) => (supported(e) && e.enabled ? margin(e) : 0))) * s.scale) /
      100,
  )
}
