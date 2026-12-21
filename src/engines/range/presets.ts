import { setMode, type Options, type Mode, type Saved, saved } from './settings'
import { z } from 'zod'
const option = (m: Mode, options: Partial<Options> = {}): Options => ({ ...setMode(m), ...options })
const hue = (angle: number, width: number, sat = 15) =>
  option('crHue', { angle, width, sat: [sat, 100, 10, 0], space: 'cw76', fuzz: 65 })
export const presets = [
  option('crWhites', { sat: [0, 0, 0, 0], tone: [255, 255, 0, 0] }),
  option('crBlacks', { tone: [0, 0, 0, 0] }),
  option('crWhites'),
  option('crBlacks'),
  option('crNeutrals'),
  option('crHighlights', { tone: [211, 255, 20, 0] }),
  option('crHighlights', { tone: [175, 255, 50, 0] }),
  option('crMidtones'),
  option('crShadows', { tone: [0, 46, 0, 18] }),
  option('crShadows', { tone: [0, 86, 0, 45] }),
  option('crHigh'),
  option('crLow'),
  hue(30, 120),
  hue(210, 120),
  option('crReds'),
  option('crGreens'),
  option('crBlues'),
  hue(205, 52),
  hue(119, 65),
  hue(43, 46, 20),
  option('crCustom', { tone: [92, 255, 32, 0], sat: [0, 18, 0, 12], space: 'cw76' }),
  hue(351, 38, 38),
  hue(222, 54, 36),
  hue(148, 57, 38),
  option('crGreen'),
  option('crBlue'),
  option('crSkin'),
  option('crAlpha'),
  option('crAlpha', { alpha: [1, 254, 0, 0] }),
  option('crSampled', { space: 'cw00', fuzz: 5, inner: 10 }),
]
export const preset = z.strictObject({
  name: z.string().trim().min(1).max(60),
  value: saved,
  favorite: z.boolean(),
})
export type Preset = z.infer<typeof preset>
export const withoutPosition = (value: Saved): Saved => ({
  ...value,
  settings: { ...value.settings, localized: false },
  samples: value.samples.map((s) => ({
    ...s,
    x: Math.floor(value.width / 2),
    y: Math.floor(value.height / 2),
  })),
})
