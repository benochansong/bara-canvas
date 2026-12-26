import { z } from 'zod'
export const sources = [
  'Composite',
  'Layer',
  'Layers',
  'Selection',
  'Mask',
  'Region',
  'External',
] as const
export const methods = ['Smart', 'K-Means', 'Median Cut', 'Histogram'] as const
export const qualities = ['Quick', 'Balanced', 'High', 'Ultra', 'Full'] as const
export const samplers = ['Stratified', 'Uniform', 'Random', 'Adaptive', 'Full'] as const
export const alphas = ['Weighted', 'Ignore zero', 'White', 'Black', 'Custom', 'Separate'] as const
export const presets = ['General', 'Cinematic', 'Game', 'Architecture', 'Jewelry', 'Brand'] as const
export const generation = [
  'Dominant',
  'Balanced',
  'Vibrant',
  'Muted',
  'Pastel',
  'Dark',
  'Light',
  'High Contrast',
  'Monochrome',
  'Accent',
] as const
export const options = z
  .strictObject({
    quality: z.enum(qualities),
    method: z.enum(methods),
    sampling: z.enum(samplers),
    alpha: z.enum(alphas),
    background: z.string().regex(/^#[a-f0-9]{6}$/i),
    seed: z.int().min(0).max(4294967295),
    count: z.int().min(1).max(64),
    iterations: z.int().min(1).max(100),
    epsilon: z.number().min(0).max(0.1),
    bins: z.int().min(4).max(256),
    grid: z.literal([3, 4]),
    shadows: z.number().min(0).max(1),
    highlights: z.number().min(0).max(1),
    pixel: z.boolean(),
    preset: z.enum(presets),
    measure: z.enum(['HSV', 'OKLCH']),
    effects: z.boolean(),
    adjustments: z.boolean(),
    opacity: z.boolean(),
    mask: z.boolean(),
  })
  .refine((v) => v.shadows < v.highlights)
export type Settings = z.infer<typeof options>
export const defaults: Settings = {
  quality: 'Balanced',
  method: 'Smart',
  sampling: 'Stratified',
  alpha: 'Weighted',
  background: '#ffffff',
  seed: 54,
  count: 8,
  iterations: 20,
  epsilon: 0.0005,
  bins: 36,
  grid: 3,
  shadows: 0.33,
  highlights: 0.72,
  pixel: false,
  preset: 'General',
  measure: 'OKLCH',
  effects: true,
  adjustments: true,
  opacity: true,
  mask: true,
}
export type Source = {
  id: string
  revision: string
  name: string
  type: (typeof sources)[number]
  width: number
  height: number
  target?: string
  profile?: string
  layers?: { name: string; id: string; revision: number }[]
  region?: { x: number; y: number; width: number; height: number }
  page?: number
}
export type Sample = { y: number; data: Uint8ClampedArray; coverage?: Uint8Array }
export const budgets = {
  Quick: 10000,
  Balanced: 50000,
  High: 250000,
  Ultra: 1000000,
  Full: Infinity,
}
export const random = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
export const version = 1
export function cacheKey(source: Source, o: Settings) {
  return JSON.stringify([version, source, o])
}
export const emptyFilters = {
  kind: 'Dominant' as (typeof generation)[number],
  limit: 64,
  min: 0,
  merge: 0,
  background: false,
  white: false,
  black: false,
  gray: false,
  muted: false,
  transparent: false,
}
