import { z } from 'zod'
import { sources } from '../magnetic/settings'
const n = (a: number, b: number) => z.number().min(a).max(b),
  percent = n(0, 100)
export const modes = ['replace', 'add', 'subtract'] as const
export const labels = { replace: 'selNew', add: 'selAdd', subtract: 'selSubtract' } as const
export const qualities = ['mgFast', 'mgBalanced', 'mgQuality', 'lpCustom'] as const
export const strategies = ['qsRegion', 'qsAdaptive', 'qsGraph'] as const
export const windows = [3, 5, 9, 15] as const
export const brush = z.strictObject({
  size: n(1, 2000),
  hardness: percent,
  spacing: n(1, 200),
  roundness: n(10, 100),
  angle: n(0, 360),
  smoothing: percent,
  pressure: z.boolean(),
})
export const schema = brush.extend({
  mode: z.enum(modes),
  auto: z.boolean(),
  source: z.enum(sources),
  effects: z.boolean(),
  quality: z.enum(qualities),
  strategy: z.enum(strategies),
  threshold: percent,
  color: percent,
  texture: percent,
  edge: percent,
  spatial: percent,
  reject: percent,
  variation: percent,
  range: n(8, 12000),
  window: z.literal(windows),
  step: z.int().min(5).max(64),
  compact: n(1, 80),
  iterations: z.int().min(1).max(10),
  minimum: z.int().min(0).max(65536),
  largest: z.boolean(),
  holes: z.int().min(0).max(65536),
  enhance: percent,
  aa: z.boolean(),
  radius: n(0, 1000),
  preview: z.boolean(),
  seeds: z.boolean(),
  cursor: z.boolean(),
  region: z.boolean(),
  map: z.enum(['lpOff', 'mgPreview', 'mgScore']),
})
export type Brush = z.infer<typeof brush>
export type Options = z.infer<typeof schema>
export const tip: Brush = {
  size: 40,
  hardness: 80,
  spacing: 15,
  roundness: 100,
  angle: 0,
  smoothing: 10,
  pressure: false,
}
export const defaults: Options = {
  ...tip,
  mode: 'replace',
  auto: true,
  source: 'mgLayer',
  effects: false,
  quality: 'mgBalanced',
  strategy: 'qsAdaptive',
  threshold: 27,
  color: 70,
  texture: 18,
  edge: 50,
  spatial: 10,
  reject: 70,
  variation: 50,
  range: 512,
  window: 5,
  step: 14,
  compact: 12,
  iterations: 4,
  minimum: 0,
  largest: false,
  holes: 0,
  enhance: 50,
  aa: true,
  radius: 0,
  preview: false,
  seeds: false,
  cursor: true,
  region: false,
  map: 'lpOff',
}
export const presets: Partial<Options>[] = [
  {},
  { size: 36, edge: 70, enhance: 65 },
  { size: 48, edge: 62, threshold: 21 },
  { size: 47, edge: 70, threshold: 24 },
  { edge: 80, texture: 8 },
  { edge: 35, threshold: 16, color: 89 },
  { size: 66, window: 9, threshold: 35 },
  { size: 20, color: 56, edge: 60 },
  { size: 13, texture: 24, enhance: 68 },
  { size: 12, color: 92, threshold: 20 },
  { size: 22, edge: 78, window: 3 },
  { size: 6, edge: 74, quality: 'mgQuality', step: 7 },
  { size: 20, edge: 32, threshold: 38 },
  { window: 15, texture: 60, edge: 42 },
  { size: 4, window: 3, edge: 85, step: 5 },
  { size: 180, range: 3000 },
  { size: 8, range: 120, threshold: 20 },
  { size: 20, threshold: 25, enhance: 78 },
  { quality: 'mgFast', size: 70 },
  { quality: 'mgQuality', strategy: 'qsGraph', step: 10, iterations: 6, texture: 30 },
]
export const point = z.strictObject({
  x: n(-32768, 32768),
  y: n(-32768, 32768),
  pressure: n(0, 1),
  time: z.number().nonnegative(),
})
export const stroke = brush.extend({
  mode: z.enum(modes),
  points: z.array(point).min(1).max(30000),
})
export type Stroke = z.infer<typeof stroke>
export type Mark = z.infer<typeof point>
export const saved = z
  .strictObject({
    version: z.literal(1),
    kind: z.literal('quick'),
    settings: schema,
    strokes: z.array(stroke).max(512),
  })
  .refine((v) => v.strokes.reduce((a, s) => a + s.points.length, 0) <= 60000)
export type Saved = z.infer<typeof saved>
