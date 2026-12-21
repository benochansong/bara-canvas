import { z } from 'zod'
import { scopes } from '../clone/mapping'
import { schema } from '../brush/settings'

export const tools = ['fbBlur', 'fbSharpen', 'fbSmudge'] as const
export type Tool = (typeof tools)[number]
export const filtering = (s: string): s is Tool => tools.some((v) => v === s)
export const blurs = ['fbGaussian', 'fbSoft', 'fbEdge', 'fbSurface', 'fbDirectional'] as const
export const sharpens = ['fbUnsharp', 'fbPass', 'fbDetail'] as const
export const smudges = ['fbNormal', 'fbBlend', 'fbDrag', 'fbMix', 'fbFinger', 'fbGrain'] as const
export const outputs = ['fbDirect', 'fbCopy', 'fbLocal', 'fbRetouch', 'fbMask'] as const
const percent = z.number().min(0).max(100),
  byte = z.number().min(0).max(255),
  flag = z.boolean()
export const settings = z.strictObject({
  tool: z.enum(tools),
  strength: percent,
  radius: z.number().min(0).max(250),
  blur: z.enum(blurs),
  sigma: z.number().min(0).max(250),
  edge: percent,
  threshold: byte,
  lumaThreshold: byte,
  angle: z.number().min(-180).max(180),
  follow: flag,
  distance: z.number().min(1).max(250),
  sharpen: z.enum(sharpens),
  amount: z.number().min(0).max(500),
  details: flag,
  noise: flag,
  noiseLimit: byte,
  reduction: percent,
  flat: flag,
  halo: flag,
  limit: percent,
  high: flag,
  low: flag,
  luminosity: flag,
  saturated: flag,
  fine: percent,
  medium: percent,
  large: percent,
  smudge: z.enum(smudges),
  pickup: percent,
  mixing: percent,
  wetness: percent,
  load: percent,
  persistence: percent,
  fade: z.number().min(1).max(5000),
  finger: flag,
  drag: z.number().min(0).max(200),
  outside: flag,
  texture: flag,
  textureStrength: percent,
  detailRadius: z.number().min(0.1).max(30),
  preserve: flag,
  pressure: flag,
  minimum: percent,
  scope: z.enum(scopes),
})
export type Settings = z.infer<typeof settings>
export const layerSettings = z.strictObject({
  target: z.string().min(1).max(256),
  settings: settings.refine((s) => s.tool !== 'fbSmudge' && !s.follow),
})
export type FilterLayer = z.infer<typeof layerSettings>
export const profileSchema = z.strictObject({
  settings,
  output: z.enum(outputs),
  tip: schema.pick({
    size: true,
    hardness: true,
    spacing: true,
    smoothing: true,
    flow: true,
    opacity: true,
  }),
})
export type Profile = z.infer<typeof profileSchema>
export function defaults(tool: Tool): Profile {
  const blur = tool === 'fbBlur',
    sharp = tool === 'fbSharpen'
  return {
    tip: {
      size: blur ? 100 : sharp ? 80 : 50,
      hardness: blur ? 0 : 20,
      spacing: 10,
      smoothing: 10,
      flow: 100,
      opacity: 100,
    },
    output: 'fbDirect',
    settings: {
      tool,
      strength: tool === 'fbSmudge' ? 50 : 30,
      radius: sharp ? 1.5 : 5,
      blur: 'fbGaussian',
      sigma: 0,
      edge: 90,
      threshold: sharp ? 3 : 32,
      lumaThreshold: 24,
      angle: 0,
      follow: false,
      distance: 14,
      sharpen: 'fbUnsharp',
      amount: 100,
      details: true,
      noise: true,
      noiseLimit: 8,
      reduction: 80,
      flat: true,
      halo: true,
      limit: 75,
      high: true,
      low: true,
      luminosity: true,
      saturated: true,
      fine: 70,
      medium: 35,
      large: 15,
      smudge: 'fbNormal',
      pickup: 50,
      mixing: 50,
      wetness: 60,
      load: 70,
      persistence: 50,
      fade: 180,
      finger: false,
      drag: 100,
      outside: true,
      texture: false,
      textureStrength: 50,
      detailRadius: 1.5,
      preserve: true,
      pressure: false,
      minimum: 5,
      scope: 'clCurrent',
    },
  }
}
export const finger = (s: Settings) => s.finger || s.smudge === 'fbFinger'
export const direction = (k: Tool, alt: boolean): Tool =>
  !alt || k === 'fbSmudge' ? k : k === 'fbBlur' ? 'fbSharpen' : 'fbBlur'
export const inert = (s: Settings) =>
  !s.strength ||
  (s.tool === 'fbSharpen' && !s.amount) ||
  (s.tool === 'fbBlur' && s.blur !== 'fbDirectional' && !s.radius)
export function radii(s: Settings) {
  const r = Math.max(0.1, Math.min(100, s.radius))
  return s.sharpen === 'fbDetail'
    ? [
        Math.min(2, Math.max(0.5, r)),
        Math.min(8, Math.max(2, r * 3)),
        Math.min(30, Math.max(8, r * 9)),
      ]
    : [r]
}
export const extent = (s: Settings) =>
  Math.ceil(
    Math.max(
      1,
      s.texture ? s.detailRadius : 0,
      s.tool === 'fbSharpen'
        ? Math.max(...radii(s))
        : s.blur === 'fbDirectional'
          ? s.distance / 2
          : s.radius,
    ),
  )
