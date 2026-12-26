import { lutSchema, identity } from '../../core/chroma/lut/model'
import { gradeSchema, grade } from '../../core/chroma/grade/model'
import { replacement, start } from '../../core/chroma/theme/replace'
import { schema as gradientDefinition } from '../../core/chroma/gradient/model'
import { z } from 'zod'

const n = (a: number, b: number) => z.number().min(a).max(b)
const pct = n(-100, 100),
  percent = n(0, 100),
  byte = n(0, 255),
  gamma = n(0.1, 9.99),
  hex = z.string().regex(/^#[0-9a-f]{6}$/i)
const point = z.strictObject({ x: byte, y: byte })
const ordered = (a: { x: number }[], end: number) =>
  a[0]?.x === 0 && a.at(-1)?.x === end && a.every((p, i) => !i || p.x - a[i - 1]!.x >= 0.001)
export const curve = z
  .array(point)
  .min(2)
  .max(64)
  .refine((p) => ordered(p, 255))
const level = z
  .strictObject({ black: byte, white: byte, gamma, low: byte, high: byte })
  .refine((v) => v.white - v.black >= 1)
const range = z.strictObject({
  center: n(0, 360),
  left: n(0, 180),
  right: n(0, 180),
  softLeft: n(0, 180),
  softRight: n(0, 180),
  hue: n(-180, 180),
  saturation: pct,
  lightness: pct,
})
const controls = z.strictObject({ red: pct, green: pct, blue: pct })
const mix = n(-200, 200)
const row = z.strictObject({ red: mix, green: mix, blue: mix, constant: mix })
const cmyk = z.strictObject({ cyan: pct, magenta: pct, yellow: pct, black: pct })
const stop = z.strictObject({ x: n(0, 100), color: hex, mid: n(1, 99) })
export const schema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('brightnessContrast'),
    brightness: n(-150, 150),
    contrast: pct,
  }),
  z.strictObject({ kind: z.literal('levels'), channels: z.array(level).length(4) }),
  z.strictObject({ kind: z.literal('curves'), channels: z.array(curve).length(4) }),
  z.strictObject({ kind: z.literal('exposure'), ev: n(-20, 20), offset: n(-0.5, 0.5), gamma }),
  z.strictObject({ kind: z.literal('vibrance'), vibrance: pct, saturation: pct, skin: percent }),
  z.strictObject({
    kind: z.literal('hueSaturation'),
    bands: z.array(range).length(7),
    colorize: z.boolean(),
  }),
  z.strictObject({
    kind: z.literal('colorBalance'),
    bands: z.array(controls).length(3),
    preserve: z.boolean(),
  }),
  z.strictObject({
    kind: z.literal('blackWhite'),
    weights: z.array(n(-200, 300)).length(6),
    tint: z.boolean(),
    hue: n(0, 360),
    saturation: percent,
  }),
  z.strictObject({
    kind: z.literal('photoFilter'),
    color: hex,
    density: percent,
    preserve: z.boolean(),
  }),
  z.strictObject({
    kind: z.literal('channelMixer'),
    rows: z.array(row).length(3),
    mono: z.boolean(),
  }),
  z.strictObject({
    kind: z.literal('gradientMap'),
    chromaGradient: gradientDefinition.optional(),
    stops: z
      .array(stop)
      .min(2)
      .max(32)
      .refine((a) => ordered(a, 100)),
    reverse: z.boolean(),
    dither: z.boolean(),
    linear: z.boolean(),
  }),
  z.strictObject({
    kind: z.literal('selectiveColor'),
    bands: z.array(cmyk).length(9),
    relative: z.boolean(),
  }),
  z.strictObject({ kind: z.literal('invert') }),
  z.strictObject({ kind: z.literal('posterize'), steps: z.int().min(2).max(256) }),
  gradeSchema,
  lutSchema,
  replacement,
  z.strictObject({ kind: z.literal('threshold'), cut: z.int().min(0).max(255) }),
])
export type Adjustment = z.infer<typeof schema>
export type Kind = Adjustment['kind']
export type Params<K extends Kind> = Extract<Adjustment, { kind: K }>
export type Point = z.infer<typeof point>
export type Level = z.infer<typeof level>
export type Band = z.infer<typeof range>
export type Stop = z.infer<typeof stop>
export const kinds = schema.options.map((o) => o.shape.kind.value)
export const ramp = (...colors: string[]): Stop[] =>
  colors.map((color, i) => ({ x: (100 * i) / (colors.length - 1), mid: 50, color }))
const list = <T>(count: number, f: (i: number) => T) =>
  Array.from({ length: count }, (_, i) => f(i))
export function defaults<K extends Kind>(kind: K): Params<K>
export function defaults(kind: Kind): Adjustment {
  switch (kind) {
    case 'brightnessContrast':
      return { kind, brightness: 0, contrast: 0 }
    case 'levels':
      return {
        kind,
        channels: list(4, () => ({ black: 0, white: 255, gamma: 1, low: 0, high: 255 })),
      }
    case 'curves':
      return {
        kind,
        channels: list(4, () => [
          { x: 0, y: 0 },
          { x: 255, y: 255 },
        ]),
      }
    case 'exposure':
      return { kind, ev: 0, offset: 0, gamma: 1 }
    case 'vibrance':
      return { kind, vibrance: 0, saturation: 0, skin: 65 }
    case 'hueSaturation':
      return {
        kind,
        bands: list(7, (i) => ({
          center: Math.max(0, i - 1) * 60,
          left: 15,
          right: 15,
          softLeft: 30,
          softRight: 30,
          hue: 0,
          saturation: 0,
          lightness: 0,
        })),
        colorize: false,
      }
    case 'colorBalance':
      return { kind, bands: list(3, () => ({ red: 0, green: 0, blue: 0 })), preserve: true }
    case 'blackWhite':
      return { kind, weights: [0, 0, 0, 0, 0, 0], tint: false, hue: 35, saturation: 20 }
    case 'photoFilter':
      return { kind, color: '#ef8c24', density: 25, preserve: true }
    case 'channelMixer':
      return {
        kind,
        rows: list(3, (i) => ({
          red: i === 0 ? 100 : 0,
          green: i === 1 ? 100 : 0,
          blue: i === 2 ? 100 : 0,
          constant: 0,
        })),
        mono: false,
      }
    case 'grade':
      return grade()
    case 'lut':
      return identity()
    case 'colorReplace':
      return start()
    case 'gradientMap':
      return {
        kind,
        stops: ramp('#000000', '#ffffff'),
        reverse: false,
        dither: false,
        linear: false,
      }
    case 'selectiveColor':
      return {
        kind,
        bands: list(9, () => ({ cyan: 0, magenta: 0, yellow: 0, black: 0 })),
        relative: true,
      }
    case 'invert':
      return { kind }
    case 'posterize':
      return { kind, steps: 4 }
    case 'threshold':
      return { kind, cut: 128 }
  }
}
