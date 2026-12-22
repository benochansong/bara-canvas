import { z } from 'zod'
import { curve } from '../adjust/model'
export const families = ['highlights', 'shadows', 'midtones'] as const
export const types = [...families, 'zone', 'range', 'curve'] as const
export const methods = [
  'perceptual',
  'relative',
  'luma',
  'lightness',
  'average',
  'red',
  'green',
  'blue',
  'alpha',
] as const
export const ops = [
  'replace',
  'add',
  'subtract',
  'intersect',
  'multiply',
  'screen',
  'difference',
] as const
export const colors = ['none', 'hue', 'saturation', 'similarity', 'rgb'] as const
export const roman = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']
const n = (low: number, high: number) => z.number().min(low).max(high)
const unit = n(0, 1),
  byte = n(0, 255),
  flag = z.boolean(),
  hex = z.string().regex(/^#[a-f0-9]{6}$/i)
const radius = n(0, 100)
const source = z
  .string()
  .max(150)
  .regex(
    /^(?:file|merged|below|selection|none|(?:layer|raw|alpha|mask|dual|filters|vector|asset|saved):[a-zA-Z0-9_-]+)$/,
  )
const sample = z.strictObject({ low: byte, high: byte, lower: byte, upper: byte, exclude: flag })
const shape = z.strictObject({
  type: z.enum(types),
  level: z.int().min(1).max(6),
  center: n(0.001, 0.999),
  zones: z
    .array(z.int().min(0).max(10))
    .max(11)
    .refine((a) => new Set(a).size === a.length),
  zoneWidth: n(0.5, 3),
  low: byte,
  high: byte,
  lower: byte,
  upper: byte,
  samples: z.array(sample).max(32),
  points: curve,
})
export const settings = shape
  .extend({
    version: z.literal(1),
    method: z.enum(methods),
    data: flag,
    invert: flag,
    extra: shape.optional(),
    op: z.enum(ops),
    negative: flag,
    density: unit,
    gamma: n(0.05, 10),
    contrast: n(0, 4),
    black: byte,
    white: byte,
    feather: radius,
    smooth: radius,
    expand: radius,
    contract: radius,
    shift: n(-100, 100),
    color: z.enum(colors),
    colorOp: z.enum(['multiply', 'intersect', 'add']),
    tint: hex,
    tolerance: byte,
    soft: byte,
    hue: n(0, 360),
    sat: n(0, 100),
    satEnd: n(0, 100),
    rgb: z.tuple([byte, byte, byte]),
    rgbEnd: z.tuple([byte, byte, byte]),
    spatial: source,
    protectHigh: unit,
    protectLow: unit,
    highCut: byte,
    lowCut: byte,
    transition: byte,
    clip: flag,
    noise: flag,
  })
  .refine((v) => v.black < v.white && v.sat <= v.satEnd && v.rgb.every((x, i) => x <= v.rgbEnd[i]!))
export type Settings = z.infer<typeof settings>
export type Shape = z.infer<typeof shape>
export type Op = (typeof ops)[number]
export const binding = z.strictObject({
  id: z.uuid(),
  revision: z.int().nonnegative(),
  algorithmVersion: z.literal(1),
  mode: z.enum(['static', 'dynamic']),
  source,
  document: z.string().min(1).max(150),
  value: settings,
})
export type Binding = z.infer<typeof binding>
export function defaults(): Settings {
  return {
    version: 1,
    method: 'perceptual',
    type: 'highlights',
    level: 1,
    center: 0.5,
    zones: [5],
    zoneWidth: 1,
    low: 100,
    high: 200,
    lower: 20,
    upper: 30,
    samples: [],
    points: [
      { x: 0, y: 0 },
      { x: 255, y: 255 },
    ],
    data: false,
    invert: false,
    op: 'multiply',
    negative: false,
    density: 1,
    gamma: 1,
    contrast: 1,
    black: 0,
    white: 255,
    feather: 0,
    smooth: 0,
    expand: 0,
    contract: 0,
    shift: 0,
    color: 'none',
    colorOp: 'multiply',
    tint: '#2a82cf',
    tolerance: 32,
    soft: 18,
    hue: 210,
    sat: 20,
    satEnd: 100,
    rgb: [0, 0, 0],
    rgbEnd: [255, 255, 255],
    spatial: 'none',
    protectHigh: 0,
    protectLow: 0,
    highCut: 245,
    lowCut: 10,
    transition: 40,
    clip: false,
    noise: false,
  }
}
export const copyShape = (v: Settings) =>
  shape.parse(Object.fromEntries(Object.keys(shape.shape).map((k) => [k, v[k as keyof Shape]])))
export const curveNames = [
  'Linear Highlights',
  'Linear Shadows',
  'Soft Midtones',
  'Narrow Midtones',
  'Strong Highlights',
  'Strong Shadows',
  'Double Peak',
] as const
export function points(i: number) {
  const ys = [
    [0, 255],
    [255, 0],
    [0, 190, 255, 190, 0],
    [0, 5, 255, 5, 0],
    [0, 4, 32, 108, 255],
    [255, 108, 32, 4, 0],
    [0, 255, 0, 255, 0],
  ][i]!
  return ys.map((y, j) => ({ x: Math.round((j * 255) / (ys.length - 1)), y }))
}
export type Preset = { name: string; value: Settings }
const themes: [string, Partial<Settings>][] = [
  ['Bright Sky', { level: 3, lowCut: 48, protectLow: 0.9 }],
  ['Cloud Detail', { type: 'range', low: 164, high: 231, upper: 19 }],
  ['Forest Shadows', { type: 'shadows', level: 2, feather: 2 }],
  ['Mountain Contrast', { type: 'midtones', level: 2, contrast: 1.25 }],
  ['Sunset Highlights', { type: 'range', low: 147, high: 240, lower: 65 }],
  ['Night City Lights', { level: 5, gamma: 1.15 }],
  ['Soft Skin Midtones', { type: 'midtones', center: 0.61, feather: 3 }],
  ['Facial Highlights', { level: 2, protectHigh: 0.6 }],
  ['Gentle Shadows', { type: 'shadows', density: 0.67 }],
  ['Hair Detail', { type: 'shadows', level: 3, contrast: 1.08 }],
  ['Metallic Highlights', { level: 5 }],
  ['Jewelry Reflection', { type: 'range', low: 215, high: 255, lower: 17 }],
  ['Product Midtones', { type: 'midtones', level: 3 }],
  [
    'Deep Black Protection',
    { type: 'zone', zones: roman.map((_, i) => i), protectLow: 1, lowCut: 18 },
  ],
  ['Dramatic Contrast', { type: 'curve', points: points(6) }],
  ['Soft Highlight Roll-Off', { level: 2, protectHigh: 0.95, transition: 80 }],
  ['Midnight Shadows', { type: 'shadows', level: 4, protectLow: 0.42 }],
  [
    'BARA Cinematic Luminosity',
    { type: 'midtones', center: 0.44, level: 2, protectHigh: 0.75, protectLow: 0.35, feather: 1 },
  ],
]
export const series = (type: (typeof families)[number]) =>
  Array.from({ length: 6 }, (_, i) => ({
    name: type[0]!.toUpperCase() + type.slice(1) + ' ' + (i + 1),
    value: { ...defaults(), type, level: i + 1 },
  }))
export const presets: Preset[] = [
  ...families.flatMap(series),
  ...themes.map(([name, p]) => ({ name, value: { ...defaults(), ...p } })),
]
const library = z.strictObject({
  version: z.literal(1),
  items: z
    .array(z.strictObject({ name: z.string().trim().min(1).max(90), value: settings }))
    .min(1)
    .max(80),
})
export const encode = (items: Preset[]) => JSON.stringify(library.parse({ version: 1, items }))
export function parse(s: string) {
  if (s.length > 1048576) throw Error('tooLarge')
  return library.parse(JSON.parse(s)).items
}
