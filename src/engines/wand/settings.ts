import { z } from 'zod'
import { metrics, type Metric } from '../color/space'
import { averages } from '../color/sample'
import { methods, sources } from '../magnetic/settings'
export const sizes = [1, 3, 5, 11, 31, 51, 101] as const
export const policies = [
  'cwIgnore',
  'cwInclude',
  'cwOnly',
  'cwClear',
  'cwOpaque',
  'cwSemi',
] as const
export const bases = ['cwLast', 'cwAverage', 'cwDominant', 'cwMulti'] as const
export const backgrounds = [
  'cwCorners',
  'cwBorder',
  'cwClick',
  'cwWhite',
  'cwBlack',
  'cwClear',
  'cwCustom',
] as const
const unit = z.number().min(0).max(1),
  byte = z.number().min(0).max(255)
export const schema = z
  .strictObject({
    mode: z.enum(['replace', 'add', 'subtract', 'intersect']),
    metric: z.enum(metrics),
    size: z.literal(sizes),
    average: z.enum(averages),
    source: z.enum(sources),
    effects: z.boolean(),
    tolerance: byte,
    de76: byte,
    de00: byte,
    ok: byte.default(8),
    contiguous: z.boolean(),
    diagonal: z.boolean(),
    aa: z.boolean(),
    radius: z.number().min(0).max(1000),
    alpha: z.enum(policies),
    alphaTolerance: byte,
    alphaWeight: unit,
    minimum: byte,
    maximum: byte,
    protect: z.boolean(),
    soft: z.boolean(),
    threshold: unit,
    weight: byte,
    method: z.enum(methods),
    sigma: z.number().min(0).max(3),
    noise: z.enum(['lpOff', 'cwMean', 'cwMedian']),
    clean: z.boolean(),
    gaps: z.boolean(),
    interactive: z.boolean(),
    live: z.boolean(),
    basis: z.enum(bases),
    limit: z.int().min(1).max(8),
    background: z.enum(backgrounds),
    border: z.boolean(),
    invert: z.boolean(),
    custom: z.string().regex(/^#[0-9a-f]{6}$/i),
  })
  .refine((v) => v.minimum <= v.maximum)
export type Settings = z.infer<typeof schema>
export const defaults: Settings = {
  mode: 'replace',
  metric: 'cwMax',
  size: 1,
  average: 'cwWeighted',
  source: 'mgLayer',
  effects: false,
  tolerance: 32,
  de76: 15,
  de00: 10,
  ok: 8,
  contiguous: true,
  diagonal: false,
  aa: true,
  radius: 0,
  alpha: 'cwIgnore',
  alphaTolerance: 32,
  alphaWeight: 1,
  minimum: 1,
  maximum: 254,
  protect: false,
  soft: false,
  threshold: 0.35,
  weight: 80,
  method: 'mgCombined',
  sigma: 0.6,
  noise: 'lpOff',
  clean: false,
  gaps: false,
  interactive: true,
  live: false,
  basis: 'cwLast',
  limit: 4,
  background: 'cwCorners',
  border: true,
  invert: false,
  custom: '#ffffff',
}
export const presets: Partial<Settings>[] = [
  {},
  { tolerance: 0, aa: false },
  { size: 5, tolerance: 24, protect: true },
  { size: 3, tolerance: 19 },
  { metric: 'cwAlpha', alpha: 'cwClear', aa: false },
  { size: 5, tolerance: 30, protect: true, soft: true },
  { tolerance: 7, contiguous: false },
  { tolerance: 0, aa: false, diagonal: true },
  { metric: 'cwNormalized', contiguous: false, tolerance: 18 },
  { tolerance: 36, contiguous: false, aa: false },
  { metric: 'mgLight', noise: 'cwMedian', tolerance: 42 },
  { metric: 'mgLight', tolerance: 23, protect: true },
  { metric: 'cw76', de76: 6, size: 3 },
  { tolerance: 54, protect: true },
  { metric: 'cw00', de00: 9, size: 3, contiguous: false },
  { metric: 'cw76', de76: 21, protect: true, soft: true },
  { metric: 'cw00', size: 11, de00: 12 },
  { metric: 'cw76', de76: 19, size: 11, diagonal: true },
  { metric: 'cwNormalized', size: 5, tolerance: 45, contiguous: false },
  { metric: 'cw00', de00: 3, alpha: 'cwInclude', alphaTolerance: 6 },
]
export function channel(m: Metric) {
  if (m === 'cwOK') return 'ok'
  return m === 'cw76'
    ? 'de76'
    : m === 'cw00'
      ? 'de00'
      : m === 'cwAlpha'
        ? 'alphaTolerance'
        : 'tolerance'
}
export const effective = (o: Settings): Metric => (o.alpha === 'cwOnly' ? 'cwAlpha' : o.metric)
export const tolerance = (o: Settings) => o[channel(effective(o))]
export type Kind = 'wand' | 'cwSimilar' | 'cwGrow' | 'cwBackground'
