import { z } from 'zod'
const range = (a: number, b: number) => z.number().min(a).max(b)
const pct = range(1, 100),
  unit = range(0, 1),
  weight = range(0, 100)
export const types = ['mgTrack', 'lpPoly', 'lpFree'] as const
export const sources = ['mgLayer', 'mgAll', 'mgGroup', 'mgRendered'] as const
export const methods = [
  'mgCombined',
  'mgLight',
  'mgColor',
  'mgAlpha',
  'mgSobel',
  'mgCanny',
] as const
export const views = [
  'selOriginal',
  'mgLight',
  'mgMagnitude',
  'mgOrientation',
  'mgSobel',
  'mgCanny',
  'mgColor',
  'mgAlpha',
  'mgScore',
  'mgOverlay',
] as const
export const cursors = ['mgStandard', 'mgPrecision', 'mgFull', 'mgCompact'] as const
export const qualities = ['mgFast', 'mgBalanced', 'mgQuality'] as const
export const tracking = z
  .strictObject({
    mode: z.enum(types),
    source: z.enum(sources),
    effects: z.boolean(),
    premultiply: z.boolean(),
    width: range(1, 500),
    screen: z.boolean(),
    contrast: pct,
    sensitivity: pct,
    frequency: pct,
    auto: z.boolean(),
    method: z.enum(methods),
    sigma: range(0, 3),
    low: unit,
    high: unit,
    adaptive: z.boolean(),
    light: weight,
    color: weight,
    alpha: weight,
    cutoff: unit,
    direction: weight,
    stability: weight,
    gap: range(0, 200),
    weak: unit,
    penalty: weight,
    quality: z.enum(qualities),
  })
  .refine((o) => o.low <= o.high)
export type Tracking = z.infer<typeof tracking>
export const initial: Tracking = {
  mode: 'mgTrack',
  source: 'mgLayer',
  effects: false,
  premultiply: true,
  width: 20,
  screen: false,
  contrast: 10,
  sensitivity: 60,
  frequency: 57,
  auto: true,
  method: 'mgCombined',
  sigma: 1,
  low: 0.1,
  high: 0.25,
  adaptive: false,
  light: 35,
  color: 25,
  alpha: 20,
  cutoff: 0,
  direction: 45,
  stability: 50,
  gap: 12,
  weak: 0.19,
  penalty: 45,
  quality: 'mgBalanced',
}
export const presets: Partial<Tracking>[] = [
  {},
  { contrast: 38, width: 14, sensitivity: 48 },
  { contrast: 2, sensitivity: 88, adaptive: true, sigma: 0.8, low: 0.02, high: 0.06 },
  { width: 24, contrast: 15, stability: 62, frequency: 64 },
  { width: 14, contrast: 19, direction: 82, stability: 75, frequency: 35 },
  { width: 7, contrast: 8, sigma: 0.5, color: 40, frequency: 86, quality: 'mgQuality' },
  { width: 11, contrast: 25, sigma: 1.5, stability: 80, direction: 75 },
  { width: 15, alpha: 68, frequency: 75, sigma: 0.7 },
  { contrast: 20, sigma: 0.5, color: 55, width: 12 },
  { light: 60, contrast: 6, width: 16, sensitivity: 73 },
  { light: 52, contrast: 4, adaptive: true, width: 25 },
  { method: 'mgAlpha', alpha: 90, width: 10, sigma: 0.5 },
  { width: 5, sigma: 0, frequency: 90, contrast: 5, quality: 'mgQuality' },
  { width: 26, sigma: 2.5, contrast: 18, stability: 84, method: 'mgCanny' },
  { quality: 'mgFast', width: 15, method: 'mgSobel', sigma: 0.5 },
  { quality: 'mgQuality', width: 32, frequency: 68, direction: 60 },
  { sigma: 2, adaptive: true, contrast: 3, low: 0.035, high: 0.09, gap: 20 },
  { sigma: 0, contrast: 30, method: 'mgCanny', width: 12 },
  { width: 6, frequency: 92, sigma: 0.5, contrast: 12 },
  { width: 60, frequency: 30, gap: 26, stability: 65, sigma: 1.5 },
]
export const radius = (o: Tracking, zoom: number) => (o.screen ? o.width / zoom : o.width)
export const sourceKey = (o: Tracking) => [o.source, o.effects].join(':')
export const detectionKey = (o: Tracking) =>
  [
    sourceKey(o),
    o.premultiply,
    o.sigma,
    o.light,
    o.color,
    o.alpha,
    o.cutoff,
    o.method,
    o.quality,
  ].join(':')
export const mapKey = (o: Tracking) =>
  [detectionKey(o), o.low, o.high, o.adaptive, o.contrast, o.sensitivity, o.weak, o.penalty].join(
    ':',
  )
export const treeKey = (o: Tracking) => [mapKey(o), o.direction, o.stability].join(':')
