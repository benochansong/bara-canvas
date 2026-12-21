import { z } from 'zod'
export const modes = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten'] as const
export const tips = ['brHard', 'brSoft', 'brMedium', 'brEllipse', 'brSoftEllipse'] as const
export const presets = ['brHard', 'brSoft', 'brShading', 'brFine', 'brPainting', 'brFlat'] as const
export type Preset = (typeof presets)[number]
export const limits = {
  size: [30, 1, 5000],
  hardness: [100, 0, 100],
  opacity: [100, 0, 100],
  flow: [100, 0, 100],
  spacing: [10, 1, 1000],
  smoothing: [10, 0, 100],
  angle: [0, -180, 180],
  roundness: [100, 1, 100],
  minimum: [10, 0, 100],
} as const
export type Field = keyof typeof limits
const n = (key: Field) => {
  const [base, min, max] = limits[key]
  return z.number().min(min).max(max).default(base)
}
export const schema = z.object({
  size: n('size'),
  hardness: n('hardness'),
  opacity: n('opacity'),
  flow: n('flow'),
  spacing: n('spacing'),
  smoothing: n('smoothing'),
  angle: n('angle'),
  roundness: n('roundness'),
  minimum: n('minimum'),
  mode: z.enum(modes).default('normal'),
  pressure: z.boolean().default(false),
  stabilize: z.boolean().default(true),
})
export type Settings = z.infer<typeof schema>
export const defaults = schema.parse({})
export function preset(key: Preset): Settings {
  const variants: Record<Preset, Partial<Settings>> = {
    brHard: {},
    brSoft: { size: 100, hardness: 0 },
    brShading: { size: 150, hardness: 0, opacity: 30, flow: 10 },
    brFine: { size: 3 },
    brPainting: { size: 40, hardness: 60, flow: 60 },
    brFlat: { size: 50, hardness: 90, roundness: 30, angle: 45 },
  }
  return { ...defaults, ...variants[key] }
}
export function tipShape(k: (typeof tips)[number]) {
  return {
    hardness: k === 'brSoft' || k === 'brSoftEllipse' ? 0 : k === 'brMedium' ? 50 : 100,
    roundness: k === 'brEllipse' || k === 'brSoftEllipse' ? 40 : 100,
    angle: 0,
  }
}
export function clamp(key: Field, n: number) {
  const [base, min, max] = limits[key]
  return Number.isFinite(n)
    ? Math.max(min, Math.min(max, key === 'size' ? Math.round(n * 10) / 10 : Math.round(n)))
    : base
}
export const color = z.string().regex(/^#[a-f\d]{6}$/i)
export type Ink = { hex: string; alpha: number }
export const rgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
]
export const hex = (v: number[]) =>
  '#' +
  v
    .map((x) =>
      Math.max(0, Math.min(255, Math.round(x)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
