import { z } from 'zod'
import { drawing, base, tools } from '../brush/drawing'
import { configSchema, defaults } from '../brush/profile'
import { pressureSchema, standard } from '../brush/pressure'
export const id = z
  .string()
  .regex(/^[a-zA-Z0-9_-]{1,64}$/)
  .refine((v) => !Object.hasOwn(Object.prototype, v) && v !== 'prototype')
export const name = z.string().trim().min(1).max(80)
export const uid = () => crypto.randomUUID()
export const modes = ['alpha', 'gray', 'inverse', 'color', 'threshold'] as const
export const maps = ['document', 'brush', 'each', 'stroke'] as const
export const textures = [
  'finePaper',
  'roughPaper',
  'canvasFabric',
  'charcoal',
  'pencilGrain',
  'watercolor',
  'sand',
  'noise',
  'crosshatch',
  'wood',
  'custom',
] as const
export const patterns = [
  'dots',
  'lines',
  'diagonal',
  'crosshatch',
  'checker',
  'brick',
  'tile',
  'fabric',
  'geometric',
  'custom',
] as const
export const shapes = [
  'round',
  'blade',
  'thin',
  'leaf',
  'foliage',
  'cloud',
  'petal',
  'star',
  'spark',
  'snow',
  'dust',
  'smoke',
  'light',
  'dry',
  'strands',
  'custom',
] as const
export const blends = ['multiply', 'darken', 'lighten', 'overlay', 'subtract'] as const
export const dualModes = ['multiply', 'intersect', 'darken', 'subtract'] as const
export const mixModes = ['fixed', 'random', 'pressure', 'tilt', 'velocity', 'fade'] as const
export const sources = ['layer', 'selection', 'merged', 'image', 'shape'] as const
const pct = z.number().min(0).max(100),
  signed = z.number().min(-100).max(100),
  bool = z.boolean(),
  count = z.number().int().min(1).max(16),
  angle = z.number().min(-360).max(360),
  spread = z.number().min(0).max(1000)
const placement = {
  on: bool,
  scale: z.number().min(1).max(2000),
  rotation: angle,
  x: z.number().min(-4096).max(4096),
  y: z.number().min(-4096).max(4096),
}
export const materialSchema = z.strictObject({
  shape: z.enum(shapes),
  preserve: bool,
  nearest: bool,
  single: bool,
  flip: bool,
  scale: pct,
  rotation: pct,
  texture: z.strictObject({
    ...placement,
    kind: z.enum(textures),
    depth: pct,
    contrast: signed,
    brightness: signed,
    invert: bool,
    blend: z.enum(blends),
    mapping: z.enum(maps),
    pressure: bool,
  }),
  pattern: z.strictObject({
    ...placement,
    kind: z.enum(patterns),
    opacity: pct,
    repeatX: bool,
    repeatY: bool,
    mirror: bool,
    aligned: bool,
    preserve: bool,
  }),
  dual: z.strictObject({
    on: bool,
    shape: z.enum(shapes),
    ratio: z.number().min(1).max(500),
    angle,
    spacing: spread,
    scatter: spread,
    count,
    flip: bool,
    blend: z.enum(dualModes),
    strength: pct,
  }),
  scatter: z.strictObject({
    on: bool,
    amount: spread,
    both: bool,
    count,
    jitter: pct,
    position: pct,
    pressure: bool,
  }),
  colors: z.strictObject({
    on: bool,
    mix: pct,
    source: z.enum(mixModes),
    hue: pct,
    saturation: pct,
    brightness: pct,
    purity: signed,
    opacity: pct,
    perTip: bool,
  }),
})
export type Material = z.infer<typeof materialSchema>
export function plain(): Material {
  const m = { on: false, scale: 100, rotation: 0, x: 0, y: 0 }
  return {
    shape: 'round',
    preserve: false,
    nearest: false,
    single: false,
    flip: false,
    rotation: 0,
    scale: 0,
    texture: {
      ...m,
      kind: 'finePaper',
      depth: 80,
      contrast: 0,
      brightness: 0,
      invert: false,
      blend: 'multiply',
      mapping: 'document',
      pressure: false,
    },
    pattern: {
      ...m,
      kind: 'dots',
      opacity: 100,
      repeatX: true,
      repeatY: true,
      mirror: false,
      aligned: true,
      preserve: true,
    },
    dual: {
      on: false,
      shape: 'leaf',
      ratio: 75,
      angle: 0,
      spacing: 28,
      scatter: 0,
      count: 1,
      flip: false,
      blend: 'multiply',
      strength: 100,
    },
    scatter: {
      on: false,
      amount: 100,
      both: true,
      count: 2,
      jitter: 0,
      position: 0,
      pressure: false,
    },
    colors: {
      on: false,
      mix: 0,
      source: 'random',
      hue: 0,
      saturation: 0,
      brightness: 0,
      purity: 0,
      opacity: 0,
      perTip: true,
    },
  }
}
export const slots = ['tip', 'texture', 'secondary', 'pattern'] as const
export type Slot = (typeof slots)[number]
const stamp = z.number().int().nonnegative()
export const definition = z
  .strictObject({
    id,
    schemaVersion: z.literal(1),
    name,
    ko: name.optional(),
    description: z.string().max(512),
    author: z.string().max(80),
    category: id,
    tags: z.array(name).max(32),
    createdAt: stamp,
    updatedAt: stamp,
    source: z.enum(sources),
    type: z.enum(modes),
    tool: z.enum(tools),
    assets: z.strictObject({
      tip: id.optional(),
      texture: id.optional(),
      secondary: id.optional(),
      pattern: id.optional(),
    }),
    settings: drawing,
    dynamics: configSchema,
    pressure: pressureSchema,
    material: materialSchema,
    useCurve: bool,
    previewSeed: stamp.max(2147483647),
    builtIn: bool,
    revision: stamp,
    pack: id.optional(),
  })
  .refine(
    (b) =>
      b.tool !== 'magicEraser' &&
      b.tool !== 'backgroundEraser' &&
      (b.material.shape !== 'custom' || !!b.assets.tip) &&
      (b.material.texture.kind !== 'custom' || !!b.assets.texture) &&
      (b.material.pattern.kind !== 'custom' || !!b.assets.pattern) &&
      (b.material.dual.shape !== 'custom' || !!b.assets.secondary),
  )
export type Brush = z.infer<typeof definition>
export function blank(title = 'Brush'): Brush {
  const now = Date.now()
  return {
    id: uid(),
    schemaVersion: 1,
    name: title,
    description: '',
    author: '',
    category: 'mine',
    tags: [],
    createdAt: now,
    updatedAt: now,
    source: 'shape',
    type: 'alpha',
    tool: 'brush',
    assets: {},
    settings: base('brush'),
    dynamics: defaults(),
    pressure: standard,
    material: plain(),
    useCurve: false,
    previewSeed: 341,
    builtIn: false,
    revision: 1,
  }
}
export type Pixels = { width: number; height: number; data: Uint8ClampedArray }
export type Asset = Pixels & { id: string; revision: number }
export type Assets = Partial<Record<Slot, Asset>>
export type Loaded = { brush: Brush; assets: Assets }
export const asAsset = ({ width, height, data }: Pixels): Asset => ({
  width,
  height,
  data,
  id: uid(),
  revision: 1,
})
export const refs = (b: Brush) => Object.values(b.assets).filter((v): v is string => !!v)
export const areaLimit = 4096 ** 2
export function validPixels(p: Pixels) {
  return (
    Number.isInteger(p.width) &&
    Number.isInteger(p.height) &&
    p.width > 0 &&
    p.height > 0 &&
    p.width <= 4096 &&
    p.height <= 4096 &&
    p.data instanceof Uint8ClampedArray &&
    p.data.length === p.width * p.height * 4
  )
}
export function hasInk(data: Uint8ClampedArray) {
  for (let i = 3; i < data.length; i += 4) if (data[i]) return true
  return false
}
export const group = z.strictObject({ id, name, parent: id.optional(), ko: name.optional() })
export type Group = z.infer<typeof group>
export const metadata = z.strictObject({
  id,
  name,
  description: z.string().max(512),
  author: z.string().max(80),
  license: z.string().max(256),
  version: name,
  createdAt: stamp,
  updatedAt: stamp,
})
export type Meta = z.infer<typeof metadata>
export const meta = (title: string): Meta => ({
  id: uid(),
  name: title,
  description: '',
  author: '',
  license: '',
  version: '1.0',
  createdAt: Date.now(),
  updatedAt: Date.now(),
})
