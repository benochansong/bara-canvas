import type { Bounds } from '../../core/types/geometry'
import type { Scope } from '../clone/mapping'
export const qualities = ['hlFast', 'hlBalanced', 'hlHigh'] as const
export const methods = [
  'hlAuto',
  'hlSampled',
  'hlProximity',
  'hlTexture',
  'hlFrequency',
  'hlGradient',
] as const
export const tasks = ['hlStandard', 'hlSkin', 'hlDust', 'hlScratch', 'hlObject'] as const
export const radii = ['hlAuto', 'hlSmall', 'hlMedium', 'hlLarge', 'hlCustom'] as const
export const stages = ['hlAnalyze', 'hlSearch', 'hlMatch', 'hlAdapt', 'hlBlend', 'hlApply'] as const
export type Stage = (typeof stages)[number]
export type Task = (typeof tasks)[number]
export const defaults = () => ({
  method: 'hlAuto' as (typeof methods)[number],
  quality: 'hlBalanced' as (typeof qualities)[number],
  task: 'hlStandard' as Task,
  radius: 'hlAuto' as (typeof radii)[number],
  distance: 120,
  patch: 9,
  count: 3,
  color: 75,
  light: 90,
  contrast: 55,
  texture: 100,
  edge: 80,
  sensitivity: 65,
  preserve: true,
  highlights: true,
  shadows: true,
  strong: true,
  transparent: true,
  dust: 5,
  detection: 65,
  fine: true,
  grain: true,
  compare: false,
  threshold: 50,
  pressure: false,
  scope: 'clCurrent' as Scope,
  output: 'hlActive' as 'hlActive' | 'hlNew' | 'hlRetouch',
})
export type Settings = ReturnType<typeof defaults>
export function preset(task: Task): Partial<Settings> {
  const common = {
    task,
    radius: 'hlAuto' as Settings['radius'],
    edge: 80,
    texture: 100,
    light: 90,
    color: 75,
    patch: 9,
  }
  switch (task) {
    case 'hlSkin':
      return { ...common, radius: 'hlSmall', edge: 90, color: 70, texture: 105, patch: 7 }
    case 'hlDust':
      return { ...common, light: 100, color: 100, patch: 5 }
    case 'hlScratch':
      return { ...common, edge: 95, light: 100, color: 95, patch: 7 }
    case 'hlObject':
      return { ...common, radius: 'hlLarge', patch: 15, light: 100, color: 95 }
    default:
      return common
  }
}
export function radius(o: Settings, diameter: number, span: number) {
  if (o.radius === 'hlCustom') return Math.round(o.distance)
  const k =
    o.radius === 'hlSmall'
      ? 1.5
      : o.radius === 'hlLarge'
        ? 6
        : o.radius === 'hlMedium'
          ? 3
          : o.quality === 'hlFast'
            ? 1.75
            : o.quality === 'hlHigh'
              ? 5
              : 3
  return Math.min(
    2000,
    Math.ceil(Math.max(6, diameter * k, o.radius === 'hlAuto' ? span * 1.25 : 0)),
  )
}
export type Pixels = Bounds & { data: Uint8ClampedArray }
export type Region = {
  box: Bounds
  field: Pixels
  manual?: Pixels
  mask: Float32Array
  search: number
  settings: Settings
}
export type Candidate = {
  dx: number
  dy: number
  score: number
  texture: number
  confidence: number
}
export type Repair = {
  candidate: Candidate
  rgb: Uint8ClampedArray
  coverage: Float32Array
  confidence: Uint8Array
  thumbnail: Uint8ClampedArray
  poissonMs: number
  iterations: number
  residual: number
  fallback: boolean
  method: Settings['method']
}
export type Result = {
  repairs: Repair[]
  ms: Record<Stage, number>
  samples: number
  evaluationMs: number
  workerMs?: number
  evaluated: number
  bytes: number
}
export const clamp = (v: number) => Math.max(0, Math.min(1, v))
export const linear = Float32Array.from({ length: 256 }, (_, i) =>
  i <= 10 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4,
)
export const encode = (v: number) =>
  255 * (v <= 0.0031308 ? 12.92 * clamp(v) : 1.055 * clamp(v) ** (1 / 2.4) - 0.055)
export const luminance = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b
export function index(p: Bounds, x: number, y: number) {
  x -= p.x
  y -= p.y
  return x < 0 || x >= p.width || y < 0 || y >= p.height ? -1 : y * p.width + x
}
export function offset(r: Region, i: number, p: Bounds, dx = 0, dy = 0) {
  return index(p, r.box.x + (i % r.box.width) + dx, r.box.y + Math.floor(i / r.box.width) + dy)
}
export function valid(p: Pixels, i: number) {
  return i >= 0 && p.data[4 * i + 3]! > 8
}
export function at(p: Pixels, i: number, k: number) {
  return linear[p.data[4 * i + k]!]!
}
export function lum(p: Pixels, i: number) {
  return luminance(at(p, i, 0), at(p, i, 1), at(p, i, 2))
}
