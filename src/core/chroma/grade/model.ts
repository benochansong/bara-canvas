import { z } from 'zod'
export const uid = () => crypto.randomUUID()
const id = z.string().regex(/^[\w-]{1,96}$/),
  name = z.string().max(128),
  n = (a: number, b: number) => z.number().min(a).max(b),
  unit = n(0, 1),
  signed = n(-1, 1),
  angle = n(0, 360),
  delta = n(-180, 180),
  flag = z.boolean()
const triple = z.tuple([n(-512, 512), n(-512, 512), n(-512, 512)]),
  sample = z.tuple([unit, unit, unit])
export const basic = [
  'Exposure',
  'Brightness',
  'Contrast',
  'Pivot',
  'Highlights',
  'Shadows',
  'Whites',
  'Blacks',
  'Temperature',
  'Tint',
  'Saturation',
  'Vibrance',
  'Hue',
  'Clarity',
  'Texture',
  'Dehaze',
] as const
export const wheels = [
  'Lift',
  'Gamma',
  'Gain',
  'Offset',
  'Shadows',
  'Midtones',
  'Highlights',
  'Global',
] as const
export const channels = [
  'RGB',
  'Red',
  'Green',
  'Blue',
  'Luminance',
  'Hue vs Hue',
  'Hue vs Sat',
  'Hue vs Luma',
  'Luma vs Sat',
  'Sat vs Sat',
  'Sat vs Luma',
  'Luma vs Hue',
  'Chroma vs Chroma',
] as const
export const methods = ['Linear', 'Smooth', 'Monotone', 'Custom'] as const
export const contrasts = ['Linear', 'Log', 'S Curve'] as const
export const matching = [
  'Mean & deviation',
  'Histogram',
  'Lab',
  'Palette',
  'Luminance',
  'Tonal',
] as const
export const shapes = [
  'Circle',
  'Ellipse',
  'Rectangle',
  'Rounded Rectangle',
  'Polygon',
  'Bezier',
  'Linear',
  'Radial',
] as const
export const selection = ['HSL', 'RGB', 'ΔE76', 'ΔE2000', 'OKLab'] as const
export const effects = [
  'Toe',
  'Shoulder',
  'Roll-off',
  'Cross talk',
  'Density',
  'Response',
  'Black fade',
  'Grain',
  'Halation',
  'Bloom',
  'Vignette',
  'Aberration',
  'Softness',
  'Edge blur',
  'Light leak',
  'Glow',
  'Black mist',
] as const
const wheel = z.strictObject({
  enabled: flag,
  hue: angle,
  strength: unit,
  master: n(-2, 4),
  rgb: z.tuple([signed, signed, signed]),
  sat: signed,
  range: unit,
  falloff: n(0.01, 1),
})
const point = z.strictObject({ x: unit, y: unit, locked: flag })
const curve = z.strictObject({
  enabled: flag,
  method: z.enum(methods),
  tension: unit,
  points: z
    .array(point)
    .min(2)
    .max(128)
    .refine(
      (a) => a[0]!.x === 0 && a.at(-1)!.x === 1 && a.every((p, i) => !i || p.x > a[i - 1]!.x),
    ),
})
export type Curve = z.infer<typeof curve>
export const line = (hsl = false): Curve => ({
  enabled: true,
  method: 'Monotone',
  tension: 0.5,
  points: [0, 1].map((x) => ({ x, y: hsl ? 0.5 : x, locked: false })),
})
const zone = z.strictObject({
  center: unit,
  range: n(0.001, 1),
  falloff: n(0.1, 4),
  softness: unit,
})
const band = z.strictObject({
  enabled: flag,
  name,
  center: angle,
  range: n(1, 180),
  feather: unit,
  hue: delta,
  sat: signed,
  light: signed,
})
export const bandAt = (center: number, name = 'Custom') => ({
  enabled: true,
  name,
  center,
  range: 36,
  feather: 0.75,
  hue: 0,
  sat: 0,
  light: 0,
})
const position = z.strictObject({ x: unit, y: unit })
const windowSchema = z.strictObject({
  type: z.enum(shapes),
  x: unit,
  y: unit,
  w: n(0.001, 2),
  h: n(0.001, 2),
  angle: delta,
  opacity: unit,
  feather: unit,
  invert: flag,
  mode: z.enum(['Add', 'Subtract', 'Intersect']),
  points: z.array(position).min(3).max(64),
})
export type Window = z.infer<typeof windowSchema>
export const windowAt = (type: Window['type'] = 'Ellipse'): Window => ({
  type,
  x: 0.5,
  y: 0.5,
  w: 0.35,
  h: 0.35,
  angle: 0,
  opacity: 1,
  feather: 0.2,
  invert: false,
  mode: 'Add',
  points: [
    { x: 0.5, y: 0.04 },
    { x: 0.95, y: 0.4 },
    { x: 0.8, y: 0.9 },
    { x: 0.2, y: 0.9 },
    { x: 0.05, y: 0.4 },
  ],
})
const interval = z.tuple([unit, unit, unit, unit])
const qualifier = z.strictObject({
  mode: z.enum(selection),
  hue: z.tuple([angle, angle, angle]),
  sat: interval,
  light: interval,
  add: z.array(sample).max(32),
  subtract: z.array(sample).max(32),
  tolerance: n(0, 442),
  invert: flag,
  black: unit,
  white: unit,
  denoise: n(0, 6),
  blur: n(0, 24),
  feather: n(0, 12),
  expand: n(-12, 12),
  softness: unit,
  strength: unit,
})
export type Qualifier = z.infer<typeof qualifier>
export const qualify = (): Qualifier => ({
  mode: 'HSL',
  hue: [0, 360, 12],
  sat: [0, 1, 0.1, 0.1],
  light: [0, 1, 0.1, 0.1],
  add: [],
  subtract: [],
  tolerance: 22,
  invert: false,
  black: 0,
  white: 1,
  denoise: 0,
  blur: 0,
  feather: 0,
  expand: 0,
  softness: 0.25,
  strength: 1,
})
const secondary = z.strictObject({
  id,
  name,
  enabled: flag,
  opacity: unit,
  q: qualifier,
  windows: z.array(windowSchema).max(12),
  exposure: n(-10, 10),
  contrast: signed,
  lift: signed,
  gamma: n(0.05, 4),
  gain: n(0, 4),
  hue: delta,
  sat: signed,
  temperature: signed,
  tint: signed,
  curve,
})
export type Secondary = z.infer<typeof secondary>
export const local = (): Secondary => ({
  id: uid(),
  name: 'Secondary',
  enabled: true,
  opacity: 1,
  q: qualify(),
  windows: [],
  exposure: 0,
  contrast: 0,
  lift: 0,
  gamma: 1,
  gain: 1,
  hue: 0,
  sat: 0,
  temperature: 0,
  tint: 0,
  curve: line(),
})
const stats = z.strictObject({
  mean: triple,
  dev: triple,
  lab: triple,
  labDev: triple,
  tones: z.array(triple).length(3),
  hist: z.array(unit).length(256),
  palette: z.array(sample).min(1).max(16),
  chroma: z.number(),
  luma: z.number(),
})
export type Stats = z.infer<typeof stats>
const match = z.strictObject({
  method: z.enum(matching),
  from: stats,
  to: stats,
  amount: unit,
  color: unit,
  light: unit,
  contrast: unit,
  protectDark: flag,
  protectLight: flag,
  neutral: flag,
})
export type Match = z.infer<typeof match>
const glow = z.strictObject({
  radius: n(0.1, 64),
  threshold: unit,
  knee: unit,
  tint: sample,
  screen: flag,
  red: unit,
  orange: unit,
})
const film = z.strictObject({
  amount: z.array(signed).length(effects.length),
  seed: z.int().min(0).max(2147483647),
  grainSize: n(0.5, 12),
  color: unit,
  roughness: unit,
  softness: unit,
  response: sample,
  bloom: glow,
  halation: glow,
  x: unit,
  y: unit,
  rotation: delta,
  midpoint: unit,
  roundness: unit,
  feather: unit,
  protect: unit,
})
const correction = z.strictObject({
  id,
  name,
  enabled: flag,
  opacity: unit,
  primary: z
    .array(n(-180, 180))
    .length(basic.length)
    .refine((a) => a.every((v, i) => Math.abs(v) <= basicRange(i) && (i !== 3 || v >= 0))),
  off: z.array(z.enum(basic)).max(16),
  balance: z.tuple([n(0.125, 8), n(0.125, 8), n(0.125, 8)]),
  contrast: z.enum(contrasts),
  soft: unit,
  protectWhite: flag,
  protectBlack: flag,
  zones: z.array(zone).length(4),
  wheels: z.array(wheel).length(8),
  mix: signed,
  blending: unit,
  toneStrength: unit,
  preserve: flag,
  neutral: flag,
  curves: z.array(curve).length(channels.length),
  mixer: z.array(band).max(32),
  secondary: z.array(secondary).max(16),
  skin: z.strictObject({ q: qualifier, amount: unit, hue: unit, sat: unit, light: unit }),
  match: match.optional(),
  film,
})
export type Correction = z.infer<typeof correction>
export type Wheel = Correction['wheels'][number]
export type Film = Correction['film']
export const neutralWheel = (i: number): Wheel => ({
  enabled: true,
  hue: 0,
  strength: 0,
  master: i === 1 || i === 2 ? 1 : 0,
  rgb: [0, 0, 0],
  sat: 0,
  range: [0.15, 0.45, 0.8][i - 4] ?? 0.5,
  falloff: 0.42,
})
export function resetFilm(): Film {
  const glow = { threshold: 0.62, knee: 0.2, screen: false, red: 0.5, orange: 0.25 }
  return {
    amount: effects.map(() => 0),
    seed: 57,
    grainSize: 1.4,
    color: 0,
    roughness: 0.45,
    softness: 0.25,
    response: [0.7, 1, 0.45],
    bloom: { ...glow, radius: 12, tint: [1, 1, 1] },
    halation: { ...glow, radius: 6, tint: [1, 0.38, 0.12] },
    x: 0.5,
    y: 0.5,
    rotation: 0,
    midpoint: 0.38,
    roundness: 0.55,
    feather: 0.62,
    protect: 0.3,
  }
}
export function step(name = 'Primary'): Correction {
  return {
    id: uid(),
    name,
    enabled: true,
    opacity: 1,
    primary: basic.map((k) => (k === 'Pivot' ? 0.18 : 0)),
    off: [],
    balance: [1, 1, 1],
    contrast: 'Linear',
    soft: 0,
    protectWhite: false,
    protectBlack: false,
    zones: [0.75, 0.22, 0.99, 0].map((center, i) => ({
      center,
      range: i < 2 ? 0.42 : 0.22,
      softness: 0.8,
      falloff: 1,
    })),
    wheels: wheels.map((_, i) => neutralWheel(i)),
    mix: 0,
    blending: 0.5,
    toneStrength: 1,
    preserve: false,
    neutral: true,
    curves: channels.map((_, i) => line(i >= 5)),
    mixer: [0, 30, 60, 120, 180, 235, 275, 320].map((h, i) =>
      bandAt(h, ['Red', 'Orange', 'Yellow', 'Green', 'Aqua', 'Blue', 'Purple', 'Magenta'][i]),
    ),
    secondary: [],
    skin: {
      q: {
        ...qualify(),
        hue: [5, 48, 10],
        sat: [0.12, 0.85, 0.08, 0.1],
        light: [0.1, 0.92, 0.1, 0.06],
      },
      amount: 0,
      hue: 1,
      sat: 1,
      light: 1,
    },
    film: resetFilm(),
  }
}
const stack = z.array(correction).min(1).max(16)
const version = z.strictObject({
  id,
  name,
  stack,
  intensity: unit,
  gamut: z.enum(['clip', 'reduce']),
  enabled: flag,
})
export const gradeSchema = z.strictObject({
  kind: z.literal('grade'),
  schemaVersion: z.literal(1),
  pipelineVersion: z.literal(1),
  workingColorSpace: z.literal('linear-srgb'),
  id,
  name,
  description: z.string().max(2048),
  category: name,
  tags: z.array(name).max(32),
  notes: z.string().max(2048),
  enabled: flag,
  intensity: unit,
  gamut: z.enum(['clip', 'reduce']),
  stack,
  versions: z.array(version).max(24),
})
export type Grade = z.infer<typeof gradeSchema>
export const grade = (name = 'Color Grading'): Grade => ({
  kind: 'grade',
  schemaVersion: 1,
  pipelineVersion: 1,
  workingColorSpace: 'linear-srgb',
  id: uid(),
  name,
  category: 'Custom',
  description: '',
  tags: [],
  notes: '',
  enabled: true,
  intensity: 1,
  gamut: 'clip',
  stack: [step()],
  versions: [],
})
export const basicRange = (i: number) => (i === 0 ? 10 : i === 12 ? 180 : 1)
