import { z } from 'zod'
export const shapeOps = ['moExpand', 'moContract', 'moSmooth', 'moBorder'] as const
export const morphology = [
  'moDilate',
  'moErode',
  'moOpen',
  'moClose',
  'moGradient',
  'moBand',
] as const
export const edges = ['moFeather', 'moContrast', 'moShift', 'moThreshold'] as const
export const cleanup = ['moIslands', 'moHoles'] as const
export const ops = [...shapeOps, ...morphology, ...edges, ...cleanup] as const
export const mattes = ['moDefringe', 'moWhite', 'moBlack'] as const
export type Matte = (typeof mattes)[number]
export type Op = (typeof ops)[number]
export type Command = Op | Matte | 'moTitle' | 'moCleanup'
export const shapes = [
  'moDisk',
  'moSquare',
  'moDiamond',
  'moCross',
  'moHorizontal',
  'moVertical',
  'moEllipse',
] as const
export const boundaries = ['moZero', 'moFull', 'moClamp', 'moReflect', 'moIgnore'] as const
export type Shape = (typeof shapes)[number]
export type Boundary = (typeof boundaries)[number]
export const sides = ['moCenter', 'moInside', 'moOutside'] as const
export const methods = ['moGaussian', 'moDistance', 'moLinear', 'moStep'] as const
export const qualities = ['moAccurate', 'moFast'] as const
const flag = z.boolean(),
  int = (min: number, max: number) => z.int().min(min).max(max),
  percent = int(0, 100),
  radius = z.number().min(0).max(2000),
  area = int(1, 1000000)
export const stepSchema = z
  .strictObject({
    op: z.enum(ops),
    enabled: flag,
    r: radius,
    shape: z.enum(shapes),
    ry: radius,
    times: int(1, 10),
    amount: percent,
    corners: flag,
    side: z.enum(sides),
    internal: flag,
    aa: flag,
    blur: radius,
    method: z.enum(methods),
    shift: z.number().min(-2000).max(2000),
    relative: flag,
    reference: radius,
    threshold: int(0, 255),
    transition: int(0, 255),
    invert: flag,
    min: area,
    minW: int(1, 8192),
    minH: int(1, 8192),
    largest: flag,
    max: area,
    all: flag,
    protectHoles: flag,
  })
  .refine((s) => (s.op !== 'moSmooth' || s.r <= 500) && (!s.relative || Math.abs(s.shift) <= 100))
export type Step = z.infer<typeof stepSchema>
export const settings = z.strictObject({
  steps: z.array(stepSchema).min(1).max(24),
  soft: flag,
  protect: flag,
  boundary: z.enum(boundaries),
  quality: z.enum(qualities),
  eight: flag,
  cut: int(1, 255),
  seeds: flag,
  background: flag,
  thin: flag,
  strength: percent,
  width: int(1, 100),
  connected: flag,
})
export type Plan = z.infer<typeof settings>
export const preset = z.strictObject({
  name: z.string().trim().min(1).max(80),
  value: settings,
  favorite: flag,
})
export type Preset = z.infer<typeof preset>
export const library = z
  .array(preset)
  .max(64)
  .refine((v) => new Set(v.map((p) => p.name)).size === v.length)
export const archive = z.strictObject({ version: z.literal(1), plan: settings, presets: library })
export const step = (op: Op, p: Partial<Step> = {}): Step => ({
  op,
  enabled: true,
  r: op === 'moExpand' || op === 'moBorder' ? 5 : op === 'moSmooth' ? 3 : 2,
  shape: 'moDisk',
  ry: 1,
  times: 1,
  amount: op === 'moContrast' ? 0 : 100,
  corners: false,
  side: 'moCenter',
  internal: true,
  aa: false,
  blur: 0,
  method: 'moGaussian',
  shift: 0,
  relative: false,
  reference: 20,
  threshold: 128,
  transition: 0,
  invert: false,
  min: 10,
  minW: 1,
  minH: 1,
  largest: false,
  max: 25,
  all: false,
  protectHoles: false,
  ...p,
})
export const plan = (steps: Step[], p: Partial<Plan> = {}): Plan => ({
  steps,
  soft: true,
  protect: false,
  boundary: 'moZero',
  quality: 'moAccurate',
  eight: true,
  cut: 128,
  seeds: false,
  background: false,
  thin: false,
  strength: 100,
  width: 3,
  connected: true,
  ...p,
})
export const offset = (s: Step) => s.shift * (s.relative ? s.reference / 100 : 1)
export const matteDefaults = {
  width: 1,
  strength: 100,
  sample: 12,
  foreground: 245,
  minimum: 16,
  edge: true,
  alpha: true,
  onlySelection: false,
  hide: true,
}
export type MatteOptions = typeof matteDefaults
export type Seed = { x: number; y: number; back: boolean }
export const views = [
  'moRed',
  'moBW',
  'moBlackBg',
  'moWhiteBg',
  'moTransparent',
  'moAnts',
  'moOriginal',
  'moDifference',
  'moBoundary',
  'moTrimap',
  'moImage',
] as const
export const compare = ['moResult', 'moPair', 'moSplitX', 'moSplitY'] as const
export type View = (typeof views)[number]

export type Archive = z.infer<typeof archive>
