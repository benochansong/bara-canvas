import { z } from 'zod'
import { modes } from '../../core/layer/blend'
import type { Layer } from '../../core/layer/model'
export const channels = ['gray', 'red', 'green', 'blue'] as const
export const sides = ['thisLayer', 'underlying'] as const
export const stops = ['blackOuter', 'blackInner', 'whiteInner', 'whiteOuter'] as const
export type Channel = (typeof channels)[number]
export type Side = (typeof sides)[number]
export type CoverageView = 'sourceCoverage' | 'backCoverage' | 'combinedCoverage'
const byte = z.int().min(0).max(255)
export const rangeSchema = z
  .strictObject({
    enabled: z.boolean(),
    blackOuter: byte,
    blackInner: byte,
    whiteInner: byte,
    whiteOuter: byte,
  })
  .refine(
    (r) =>
      r.blackOuter <= r.blackInner && r.blackInner <= r.whiteInner && r.whiteInner <= r.whiteOuter,
  )
export type Range = z.infer<typeof rangeSchema>
const bank = z.strictObject({
  gray: rangeSchema,
  red: rangeSchema,
  green: rangeSchema,
  blue: rangeSchema,
})
export const blendingSchema = z.strictObject({
  version: z.literal(1),
  seed: z.int().min(0).max(4294967295),
  rgb: z.tuple([z.boolean(), z.boolean(), z.boolean()]),
  enabled: z.boolean(),
  selected: z.enum(channels),
  transition: z.enum(['linear', 'smoothstep']),
  combine: z.literal('multiply'),
  thisLayer: bank,
  underlying: bank,
})
export type Blending = z.infer<typeof blendingSchema>
const alpha = z.number().min(0).max(1)
export const appearanceSchema = z.strictObject({
  blendMode: z.enum(modes),
  opacity: alpha,
  fillOpacity: alpha,
  blending: blendingSchema,
})
export type Appearance = z.infer<typeof appearanceSchema>
export function full(): Range {
  return { enabled: true, blackOuter: 0, blackInner: 0, whiteInner: 255, whiteOuter: 255 }
}
export function seedFor(id: string) {
  let seed = 2166136261
  for (let i = 0; i < id.length; i++) seed = Math.imul(seed ^ id.charCodeAt(i), 16777619)
  return seed >>> 0
}
export function defaults(id: string): Blending {
  const bank = () => ({ gray: full(), red: full(), green: full(), blue: full() })
  return {
    version: 1,
    seed: seedFor(id),
    rgb: [true, true, true],
    enabled: false,
    selected: 'gray',
    transition: 'linear',
    combine: 'multiply',
    thisLayer: bank(),
    underlying: bank(),
  }
}
export function appearance(l: Layer): Appearance {
  const { blendMode, opacity, fillOpacity } = l
  return { blendMode, opacity, fillOpacity, blending: l.blending ?? defaults(l.id) }
}
export function adjusted(l: Layer, a: Appearance): Layer {
  const blending =
    JSON.stringify(a.blending) === JSON.stringify(defaults(l.id)) ? undefined : a.blending
  return { ...l, ...a, blending }
}
export function active(b?: Blending) {
  return b && (!b.rgb.every(Boolean) || b.enabled)
}
export const neutral = (r: Range) => !r.enabled || (!r.blackInner && r.whiteInner === 255)
export function gray(r: number, g: number, b: number) {
  return g + 0.299 * (r - g) + 0.114 * (b - g)
}
export function ramp(v: number, r: Range, smooth = false) {
  if (!r.enabled) return 1
  const { blackOuter: a, blackInner: b, whiteInner: c, whiteOuter: d } = r
  if (v < a || v > d || !Number.isFinite(v)) return 0
  const y = v < b ? (v - a) / (b - a) : v > c ? (d - v) / (d - c) : 1
  return smooth ? y * y * (3 - 2 * y) : y
}
export function moveStop(r: Range, i: number, n: number, paired = false): Range {
  if (!Number.isFinite(n)) return r
  const values = stops.map((k) => r[k])
  const start = paired ? i & ~1 : i,
    end = paired ? i | 1 : i
  const v = Math.max(values[start - 1] ?? 0, Math.min(Math.round(n), values[end + 1] ?? 255))
  return { ...r, enabled: true, [stops[start]!]: v, [stops[end]!]: v }
}
export function split(r: Range, white: boolean) {
  const { blackInner: b, whiteInner: c } = r
  if (white)
    return c !== r.whiteOuter
      ? moveStop(r, 2, (c + r.whiteOuter) / 2, true)
      : { ...r, enabled: true, whiteInner: Math.max(b, c - 24), whiteOuter: Math.min(255, c + 24) }
  return b !== r.blackOuter
    ? moveStop(r, 0, (b + r.blackOuter) / 2, true)
    : { ...r, enabled: true, blackOuter: Math.max(0, b - 24), blackInner: Math.min(c, b + 24) }
}
export function evaluator(settings: Blending | undefined, side: Side) {
  if (!settings?.enabled) return
  const ranges = channels.map((c) => settings[side][c])
  if (ranges.every(neutral)) return
  const smooth = settings.transition === 'smoothstep'
  const [y, r, g, b] = ranges.map((rule) => (neutral(rule) ? undefined : rule))
  return (red: number, green: number, blue: number) =>
    (y ? ramp(gray(red, green, blue), y, smooth) : 1) *
    (r ? ramp(red, r, smooth) : 1) *
    (g ? ramp(green, g, smooth) : 1) *
    (b ? ramp(blue, b, smooth) : 1)
}
