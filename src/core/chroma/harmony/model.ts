import { z } from 'zod'
import { mappings, type Color, clamp, hue, coords, read, maxChroma, type Space } from '../math'
import { fromHex } from '../text'
export const modes = ['rgb', 'ryb', 'hsl', 'hsv', 'oklch'] as const
export type Mode = (typeof modes)[number]
export const rules = [
  'complementary',
  'analogous',
  'triadic',
  'tetradic',
  'square',
  'split',
  'double',
  'mono',
  'tints',
  'shades',
  'tones',
  'compound',
  'custom',
] as const
export type Rule = (typeof rules)[number]
export const roles = [
  'primary',
  'secondary',
  'accent',
  'background',
  'surface',
  'text',
  'border',
  'highlight',
  'shadow',
  'success',
  'warning',
  'error',
  'custom',
  'health',
  'energy',
  'skin',
] as const
export const locks = ['full', 'hue', 'chroma', 'light', 'alpha', 'position'] as const
export const scenes = [
  'strip',
  'blocks',
  'brand',
  'logo',
  'website',
  'mobile',
  'hud',
  'armor',
  'exterior',
  'interior',
  'package',
  'poster',
] as const
export const visions = ['normal', 'protan', 'deutan', 'tritan', 'gray', 'muted'] as const
export const scales = ['balanced', 'brightness', 'saturation', 'perceptual'] as const
export const links = ['linked', 'independent', 'group'] as const
export const snaps = [1, 5, 10, 15, 30, 45, 60, 90] as const
const num = (a = 0, b = 1) => z.number().min(a).max(b)
const id = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/)
const title = z.string().trim().min(1).max(64),
  axis = num(-128, 128)
const ink = z.strictObject({ v: z.tuple([axis, axis, axis]), a: num() })
const handle = z.strictObject({
  id,
  name: title,
  color: ink,
  angle: num(0, 360),
  offset: num(0, 360),
  radius: num(0, 4),
  role: z.enum(roles),
  locks: z.array(z.enum(locks)).max(6),
  weight: num(0, 10000),
  group: z.int().min(0).max(16),
})
export type Handle = z.infer<typeof handle>
export const harmonySchema = z
  .strictObject({
    version: z.literal(1),
    id,
    name: title,
    category: title,
    rule: z.enum(rules),
    mode: z.enum(modes),
    space: z.enum(['srgb', 'display-p3']),
    mapping: z.enum(mappings),
    relative: z.boolean(),
    colors: z.array(handle).min(2).max(16),
    base: id,
    selected: id,
    revision: z.int().nonnegative(),
    rotation: num(0, 360),
    angle: num(0, 180),
    secondary: num(0, 180),
    opposite: num(0, 360),
    link: z.enum(links),
    scale: z.enum(scales),
    mix: z.enum(['rgb', 'linear', 'lab', 'oklab']),
    min: num(),
    max: num(),
    include: z.boolean(),
    reverse: z.boolean(),
    preserveAlpha: z.boolean(),
    symmetric: z.boolean(),
    modified: z.boolean(),
    scene: z.enum(scenes),
    snap: z.literal(snaps),
    sync: z.array(z.enum(['light', 'chroma', 'alpha'])).max(3),
    absolute: z.boolean(),
    anchor: ink.optional(),
    preset: id.optional(),
    variation: num(-1, 1),
    strength: num(-1, 1),
  })
  .refine(
    (s) =>
      s.min <= s.max &&
      new Set(s.colors.map((c) => c.id)).size === s.colors.length &&
      s.colors.some((c) => c.id === s.base) &&
      s.colors.some((c) => c.id === s.selected),
  )
export type Harmony = z.infer<typeof harmonySchema>
export type Wheel = Pick<Harmony, 'mode' | 'space' | 'relative'>
export type Polar = { h: number; r: number; l: number; a: number }
export const active = (s: Harmony, id = s.selected) => s.colors.find((c) => c.id === id)!
export const key = () => crypto.randomUUID()
export const shown = (c: Handle) => c.color
export const init = (base: Color = fromHex('#2563EB')): Harmony => ({
  version: 1,
  id: key(),
  name: 'Chroma',
  category: 'Custom',
  rule: 'triadic',
  mode: 'rgb',
  space: 'srgb',
  mapping: 'reduce',
  relative: true,
  colors: [make(base, 0)],
  base: 'c0',
  selected: 'c0',
  revision: 0,
  rotation: 0,
  angle: 30,
  secondary: 20,
  opposite: 180,
  link: 'linked',
  scale: 'balanced',
  mix: 'oklab',
  min: 0,
  max: 1,
  include: true,
  reverse: false,
  preserveAlpha: true,
  symmetric: true,
  modified: false,
  scene: 'logo',
  snap: 15,
  sync: [],
  absolute: false,
  variation: 0,
  strength: 0,
})
export function make(c: Color, i: number): Handle {
  return {
    id: 'c' + i,
    name: 'Color ' + (i + 1),
    color: c,
    angle: 0,
    radius: 0,
    offset: 0,
    locks: [],
    weight: [60, 30, 10][i] ?? 10,
    role: roles[i] ?? 'custom',
    group: (i % 2) + 1,
  }
}
const paint = [0, 60, 120, 180, 240, 300, 360],
  display = [0, 30, 60, 120, 240, 270, 360]
export function ryb(deg: number, inverse = false) {
  const v = hue(deg),
    a = inverse ? display : paint,
    b = inverse ? paint : display
  const j = a.findIndex((n) => n > v)
  return b[j - 1]! + ((b[j]! - b[j - 1]!) * (v - a[j - 1]!)) / (a[j]! - a[j - 1]!)
}
export function locate(x: number, y: number, radius: number, rotation = 0, last = 0) {
  const length = Math.hypot(x, y)
  return {
    h: length < 0.001 ? last : hue((Math.atan2(y, x) * 180) / Math.PI + rotation),
    r: radius > 0 ? clamp(length / radius) : 0,
  }
}
export function position(h: number, r: number, size: number, rotation = 0) {
  const v = ((h - rotation) * Math.PI) / 180
  return { x: size * r * Math.cos(v), y: size * r * Math.sin(v) }
}
export const snap = (h: number, step: number) => hue(Math.round(h / step) * step)
export const angular = (a: number, b: number) => hue(b - a + 180) - 180
export function limit(l: number, h: number, space: Space) {
  return l <= 0 || l >= 1 ? 0 : maxChroma(l, h, space)
}
export function axes(s: Wheel, c: Color, fallback = 0): Polar {
  const m = s.mode
  if (m === 'oklch') {
    const [l, k, h] = coords(c, 'oklch', 'srgb', undefined, fallback)
    return { h, r: k, l: clamp(l), a: c.a }
  }
  const [h, r, l] = coords(
    c,
    m === 'hsl' ? 'hsl' : 'hsv',
    'srgb',
    undefined,
    m === 'ryb' ? ryb(fallback) : fallback,
  )
  return { h: m === 'ryb' ? ryb(h, true) : h, r: clamp(r / 100), l: clamp(l / 100), a: c.a }
}
export function makeColor(s: Wheel, { h, r, l, a }: Polar) {
  const t = clamp(l),
    k = clamp(r)
  if (s.mode === 'oklch') return read('oklch', [t, k, h], clamp(a))
  return read(
    s.mode === 'hsl' ? 'hsl' : 'hsv',
    [s.mode === 'ryb' ? ryb(h) : h, k * 100, t * 100],
    clamp(a),
  )
}
export function radius(s: Wheel, h: number, l: number) {
  if (s.mode !== 'oklch') return 1
  return s.relative ? limit(l, h, s.space) : 0.42
}
export function update(s: Harmony, patch: Partial<Harmony>): Harmony {
  const next = { ...s, ...patch, revision: s.revision + 1 }
  const angle = axes(next, active(next, next.base).color, active(next, next.base).angle).h
  next.colors = next.colors.map((c) => {
    const { h, r } = axes(next, c.color, c.angle)
    return { ...c, angle: h, radius: r, offset: hue(h - angle) }
  })
  return next
}
