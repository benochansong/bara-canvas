import { z } from 'zod'
import { averages } from '../color/sample'
import { sources } from '../magnetic/settings'
import { sizes } from '../wand/settings'
import type { Point, Size } from '../../core/types/geometry'
import type { RGBA } from '../color/space'
export const modes = [
  'crSampled',
  'crReds',
  'crYellows',
  'crGreens',
  'crCyans',
  'crBlues',
  'crMagentas',
  'crWhites',
  'crNeutrals',
  'crBlacks',
  'crHighlights',
  'crMidtones',
  'crShadows',
  'crSkin',
  'crHigh',
  'crLow',
  'crHue',
  'crAlpha',
  'crGreen',
  'crBlue',
  'crCustom',
] as const
export const spaces = [
  'cwNormalized',
  'cwMax',
  'crWeighted',
  'cw76',
  'cw00',
  'cwOK',
  'crLab',
  'crHSV',
  'crHSL',
] as const
export const tones = ['crLuma', 'crRelative', 'crLight', 'crHslL', 'crHsvV'] as const
export const curves = ['crSmooth', 'crLinear', 'crGaussian', 'crPower', 'crHard'] as const
export const channels = [
  'crRGB',
  'crRed',
  'crGreenChannel',
  'crBlueChannel',
  'crLum',
  'crHueBin',
  'crSat',
  'crOpacity',
  'crLight',
] as const
export type Channel = (typeof channels)[number]
export const views = [
  'crSelection',
  'crImage',
  'crGray',
  'crBlack',
  'crWhite',
  'crTransparent',
  'crMask',
  'crSplit',
  'crHorizontal',
  'crSide',
  'crMatch',
  'crInfluence',
  'crSpill',
  'crNegative',
] as const
export type View = (typeof views)[number]
export type Mode = (typeof modes)[number]
const n = (max: number, min = 0) => z.number().min(min).max(max),
  pct = n(100),
  byte = z.int().min(0).max(255)
const band = (max: number) => z.tuple([n(max), n(max), n(max), n(max)]).refine((v) => v[0] <= v[1])
export const sample = z.strictObject({
  id: z.string().min(1).max(64),
  name: z.string().max(60),
  x: n(8192),
  y: n(8192),
  size: z.literal(sizes),
  rgba: z.tuple([byte, byte, byte, byte]),
  exclude: z.boolean(),
  enabled: z.boolean(),
  weight: n(1),
})
export type Swatch = z.infer<typeof sample>
export const samples = z
  .array(sample)
  .max(64)
  .refine((list) => new Set(list.map((v) => v.id)).size === list.length)
export const settings = z
  .strictObject({
    mode: z.enum(modes),
    source: z.enum(sources),
    effects: z.boolean(),
    size: z.literal(sizes),
    average: z.enum(averages),
    space: z.enum(spaces),
    weights: z.tuple([n(3, 0.01), n(3, 0.01), n(3, 0.01)]),
    fuzz: n(200),
    inner: pct,
    curve: z.enum(curves),
    power: n(6, 0.1),
    angle: n(360),
    width: n(360),
    left: n(180),
    right: n(180),
    sat: band(100),
    tone: band(255),
    alpha: band(255),
    hsl: z.boolean(),
    neutrals: z.boolean(),
    luma: z.enum(tones),
    restrict: z.boolean(),
    localized: z.boolean(),
    pixels: z.boolean(),
    range: n(12000),
    spatial: z.enum(curves),
    distance: pct,
    spill: pct,
    operation: z.enum(['replace', 'add', 'subtract', 'intersect']),
    invert: z.boolean(),
    feather: n(1000),
    limit: z
      .strictObject({ channel: z.enum(channels), lo: n(359), hi: n(359) })
      .refine((v) => v.lo <= v.hi)
      .optional(),
    count: z.int().min(1).max(32),
  })
  .refine((o) => o.pixels || o.range <= 100)
export type Options = z.infer<typeof settings>
export const saved = z.strictObject({
  kind: z.literal('range'),
  version: z.literal(1),
  settings,
  samples,
  width: z.int().positive().max(8192),
  height: z.int().positive().max(8192),
})
export type Saved = z.infer<typeof saved>
export type Band = Options['sat']
export const defaults: Options = {
  mode: 'crSampled',
  source: 'mgLayer',
  effects: false,
  size: 1,
  average: 'cwWeighted',
  space: 'cwNormalized',
  weights: [1, 1, 1],
  fuzz: 40,
  inner: 25,
  curve: 'crSmooth',
  power: 2,
  angle: 0,
  width: 60,
  left: 12,
  right: 12,
  sat: [0, 100, 0, 0],
  tone: [0, 255, 0, 0],
  alpha: [0, 255, 0, 0],
  hsl: false,
  neutrals: false,
  luma: 'crLuma',
  restrict: true,
  localized: false,
  pixels: false,
  range: 100,
  spatial: 'crSmooth',
  distance: 50,
  spill: 20,
  operation: 'replace',
  invert: false,
  feather: 0,
  count: 8,
}
export const families = modes.slice(1, 7)
export const keying = (m: Mode) => m === 'crGreen' || m === 'crBlue'
export const hasHue = (m: Mode) =>
  families.includes(m) || keying(m) || ['crSkin', 'crCustom', 'crHue'].includes(m)
export const hasTone = (m: Mode) => hasHue(m) || modes.slice(7, 13).includes(m)
export const hasSat = (m: Mode) =>
  hasHue(m) || modes.slice(7, 10).includes(m) || m === 'crHigh' || m === 'crLow'
export const requires = (m: Mode) => m === 'crSampled' || m === 'crSkin'
export const enabled = (v: Swatch) => v.enabled && v.weight > 0
export const included = (list: Swatch[]) => list.some((s) => enabled(s) && !s.exclude)
export function setMode(mode: Mode, o = defaults): Options {
  const base: Options = {
    ...o,
    mode,
    limit: undefined,
    angle: 0,
    width: 60,
    left: 12,
    right: 12,
    sat: [0, 100, 0, 0],
    tone: [0, 255, 0, 0],
    alpha: [0, 255, 0, 0],
    neutrals: false,
  }
  const family = families.indexOf(mode)
  if (family >= 0) return { ...base, angle: family * 60, sat: [12, 100, 6, 0] }
  switch (mode) {
    case 'crWhites':
      return { ...base, tone: [220, 255, 22, 0], sat: [0, 15, 0, 10] }
    case 'crNeutrals':
      return { ...base, tone: [40, 219, 14, 14], sat: [0, 14, 0, 8] }
    case 'crBlacks':
      return { ...base, tone: [0, 39, 0, 14] }
    case 'crHighlights':
      return { ...base, tone: [180, 255, 35, 0] }
    case 'crMidtones':
      return { ...base, tone: [64, 191, 32, 32] }
    case 'crShadows':
      return { ...base, tone: [0, 75, 0, 28] }
    case 'crHigh':
      return { ...base, sat: [70, 100, 15, 0] }
    case 'crLow':
      return { ...base, sat: [0, 25, 0, 15] }
    case 'crGreen':
    case 'crBlue':
      return {
        ...base,
        angle: mode === 'crGreen' ? 120 : 240,
        width: 70,
        sat: [30, 100, 20, 0],
        tone: [14, 255, 14, 0],
        fuzz: 110,
      }
    case 'crSkin':
      return { ...base, width: 360, space: 'cw76', neutrals: true }
    case 'crCustom':
      return { ...base, width: 360, neutrals: true }
    case 'crAlpha':
      return { ...base, alpha: [0, 0, 0, 0] }
    case 'crHue':
      return { ...base, sat: [5, 100, 0, 0] }
    default:
      return base
  }
}
export function swatch(p: Point, rgba: RGBA, exclude = false, size: Options['size'] = 1): Swatch {
  return {
    id: crypto.randomUUID(),
    name: '',
    x: Math.floor(p.x),
    y: Math.floor(p.y),
    size,
    rgba,
    exclude,
    weight: 1,
    enabled: true,
  }
}
export function remap(recipe: Saved, doc: Size) {
  return recipe.samples.map((s) => ({
    ...s,
    x: Math.min(doc.width - 1, Math.floor(((s.x + 0.5) * doc.width) / recipe.width)),
    y: Math.min(doc.height - 1, Math.floor(((s.y + 0.5) * doc.height) / recipe.height)),
  }))
}
