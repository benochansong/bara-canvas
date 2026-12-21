import { z } from 'zod'
import { schema as brush, color } from '../brush/settings'

export const tools = ['rtDodge', 'rtBurn', 'rtSponge'] as const
export type RetouchTool = (typeof tools)[number]
export const isRetouch = (s: string): s is RetouchTool => tools.some((tool) => tool === s)
export function direction(k: RetouchTool, alt: boolean) {
  return !alt || k === 'rtSponge' ? k : k === 'rtDodge' ? 'rtBurn' : 'rtDodge'
}
export const ranges = ['rtShadows', 'rtMidtones', 'rtHighlights', 'rtAll'] as const
export const modes = ['rtSaturate', 'rtDesaturate'] as const
export const outputs = ['rtDirect', 'rtMask', 'rtGray'] as const
const pct = z.number().min(0).max(100)
const flag = z.boolean()
export const adjustment = z.strictObject({
  tool: z.enum(tools),
  mode: z.enum(modes),
  range: z.enum(ranges),
  exposure: pct,
  maxEV: z.number().min(0).max(4),
  center: pct,
  width: pct.min(1),
  protect: flag,
  protection: pct,
  highlights: flag,
  shadows: flag,
  hue: flag,
  chroma: flag,
  texture: flag,
  gamut: flag,
  strength: pct,
  vibrance: flag,
  vivid: pct,
  limit: pct,
  saturated: flag,
  preserve: flag,
  skin: flag,
  skinStrength: pct,
  hueRange: z.number().min(1).max(180),
  chromaRange: pct.min(1),
  lumaRange: pct.min(1),
  samples: z.array(color).max(16),
})
export type Adjustment = z.infer<typeof adjustment>
export const retouchLayer = z.strictObject({
  target: z.string().min(1).max(256),
  gray: flag,
  settings: adjustment,
})
export type RetouchLayer = z.infer<typeof retouchLayer>
export const profileSchema = z.strictObject({
  settings: adjustment,
  output: z.enum(outputs),
  brush: brush.pick({
    size: true,
    hardness: true,
    flow: true,
    spacing: true,
    smoothing: true,
    opacity: true,
  }),
  pressure: flag,
})
export type Profile = z.infer<typeof profileSchema>
export function defaults(tool: RetouchTool): Profile {
  return {
    settings: {
      tool,
      mode: 'rtSaturate',
      range: 'rtMidtones',
      exposure: 20,
      maxEV: 2,
      center: 50,
      width: 45,
      protect: true,
      protection: 100,
      highlights: true,
      shadows: true,
      hue: true,
      chroma: false,
      texture: true,
      gamut: true,
      strength: 30,
      vibrance: true,
      vivid: 75,
      limit: 100,
      saturated: true,
      preserve: true,
      skin: false,
      skinStrength: 80,
      hueRange: 28,
      chromaRange: 45,
      lumaRange: 50,
      samples: [],
    },
    output: 'rtDirect',
    brush: {
      size: 100,
      hardness: 0,
      spacing: 10,
      smoothing: 10,
      flow: tool === 'rtSponge' ? 20 : 100,
      opacity: 100,
    },
    pressure: false,
  }
}
export const amount = (s: Adjustment) => (s.tool === 'rtSponge' ? s.strength : s.exposure * s.maxEV)
export const labels = (s: Adjustment) =>
  s.tool !== 'rtSponge'
    ? s.tool
    : s.mode === 'rtDesaturate'
      ? s.mode
      : s.vibrance
        ? 'rtVibrance'
        : s.mode
