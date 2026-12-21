import { z } from 'zod'
import { pressureSchema, standard, presets } from './pressure'
import { tools, base, type Tool, type Drawing } from './drawing'
export const channels = ['size', 'angle', 'roundness', 'opacity', 'flow', 'spacing'] as const
export type Channel = (typeof channels)[number]
export const sources = [
  'off',
  'pressure',
  'tilt',
  'rotation',
  'direction',
  'initial',
  'velocity',
  'fade',
] as const
export const modes = ['off', 'basic', 'advanced', 'lazy'] as const
export const finishes = ['finish', 'catch', 'preserve'] as const
export const units = ['distance', 'dabs', 'pressure'] as const
const pct = z.number().min(0).max(100),
  length = z.number().min(0).max(5000)
const control = z
  .strictObject({
    enabled: z.boolean(),
    source: z.enum(sources),
    min: pct,
    max: pct,
    invert: z.boolean(),
    strength: pct,
    curve: z.enum(presets),
    jitter: pct,
  })
  .refine((c) => c.min <= c.max)
export type Control = z.infer<typeof control>
export const configSchema = z.strictObject({
  controls: z.strictObject({
    size: control,
    angle: control,
    roundness: control,
    opacity: control,
    flow: control,
    spacing: control,
  }),
  mode: z.enum(modes),
  smoothing: pct.nullable(),
  radius: z.number().min(0).max(300),
  lazyStrength: pct,
  guide: z.boolean(),
  position: z.boolean(),
  catchUp: z.boolean(),
  release: z.enum(finishes),
  angleOffset: z.number().min(-180).max(180),
  range: z.number().min(0).max(360),
  angleSmooth: pct,
  speed: z.number().min(50).max(10000),
  tilt: z.boolean(),
  rotation: z.boolean(),
  fade: length,
  unit: z.enum(units),
  start: length,
  end: length,
  taper: pct,
  taperSize: pct,
  taperOpacity: pct,
  taperFlow: pct,
  seed: z.number().int().min(0).max(2147483647),
})
export type Dynamics = z.infer<typeof configSchema>
const off: Control = {
  enabled: false,
  source: 'off',
  min: 0,
  max: 100,
  invert: false,
  strength: 100,
  curve: 'linear',
  jitter: 0,
}
export function defaults(): Dynamics {
  return {
    controls: {
      size: { ...off, min: 10 },
      angle: { ...off },
      roundness: { ...off, min: 1 },
      opacity: { ...off },
      flow: { ...off },
      spacing: { ...off },
    },
    mode: 'basic',
    smoothing: null,
    radius: 32,
    lazyStrength: 100,
    guide: true,
    position: true,
    catchUp: false,
    release: 'finish',
    angleOffset: 0,
    range: 360,
    angleSmooth: 15,
    speed: 1500,
    tilt: true,
    rotation: true,
    fade: 300,
    unit: 'distance',
    start: 0,
    end: 0,
    taper: 100,
    taperSize: 0,
    taperOpacity: 100,
    taperFlow: 100,
    seed: 0,
  }
}
export const profileSchema = z.strictObject({
  name: z.string().trim().min(1).max(48),
  pressure: pressureSchema,
  tools: z.strictObject({
    brush: configSchema,
    pencil: configSchema,
    eraser: configSchema,
    backgroundEraser: configSchema,
    magicEraser: configSchema,
  }),
})
export type Profile = z.infer<typeof profileSchema>
export const fresh = (name = 'Default'): Profile =>
  profileSchema.parse({
    name,
    pressure: standard,
    tools: Object.fromEntries(tools.map((k) => [k, defaults()])),
  })
export const fileSchema = z.strictObject({ version: z.literal(1), profile: profileSchema })
export const pens = [
  'basicPen',
  'inking',
  'sketch',
  'shading',
  'calligraphy',
  'hair',
  'concept',
  'precision',
  'pressureEraser',
  'mouseDrawing',
] as const
export type Pen = (typeof pens)[number]
export function preset(k: Pen) {
  const tool: Tool = k === 'pressureEraser' ? 'eraser' : k === 'sketch' ? 'pencil' : 'brush'
  const s: Drawing = base(tool),
    d = defaults(),
    c = d.controls
  const set = (key: Channel, source: Control['source'], min = 0, jitter = 0, invert = false) => {
    c[key] = { ...off, enabled: true, source, min, jitter, invert }
  }
  switch (k) {
    case 'basicPen':
      set('size', 'pressure', 10)
      break
    case 'inking':
      set('size', 'pressure', 2)
      d.mode = 'advanced'
      d.smoothing = 48
      d.start = 7
      d.end = 14
      s.size = 18
      break
    case 'sketch':
      set('size', 'pressure', 65)
      set('opacity', 'pressure', 5)
      s.flow = 35
      s.size = 5
      s.perfect = false
      s.shape = 'drRound'
      break
    case 'shading':
      set('flow', 'pressure', 4)
      s.flow = 22
      s.opacity = 35
      s.hardness = 0
      s.size = 95
      break
    case 'calligraphy':
      set('angle', 'direction')
      set('size', 'pressure', 20)
      s.roundness = 23
      s.angle = 35
      s.spacing = 5
      break
    case 'hair':
      set('size', 'pressure', 1)
      set('angle', 'direction')
      s.size = 8
      s.roundness = 50
      d.start = 12
      d.end = 44
      d.taperOpacity = 0
      break
    case 'concept':
      set('size', 'pressure', 20, 8)
      set('opacity', 'pressure', 15, 6)
      s.hardness = 70
      break
    case 'precision':
      s.size = 3
      d.mode = 'advanced'
      d.smoothing = 85
      break
    case 'pressureEraser':
      set('size', 'pressure', 20)
      set('opacity', 'pressure')
      break
    case 'mouseDrawing':
      set('size', 'velocity', 15, 0, true)
      d.mode = 'advanced'
      d.smoothing = 35
      break
  }
  return { tool, s, d }
}
