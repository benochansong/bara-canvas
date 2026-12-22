import { z } from 'zod'
import { nodeSchema, parameters, create, type Filter } from './model'
const item = nodeSchema.pick({ parameters: true, opacity: true, blendMode: true })
const preset = z.strictObject({
  name: z.string().trim().min(1).max(80),
  items: z.array(item).min(1).max(64),
})
export type Preset = z.infer<typeof preset>
const file = z.strictObject({ version: z.literal(1), presets: z.array(preset).max(100) })
export const builtins: Preset[] = [
  {
    name: 'Natural Skin',
    items: [
      {
        parameters: parameters.parse({ type: 'surfaceBlur', threshold: 22, radius: 5 }),
        opacity: 68,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'Soft Portrait',
    items: [
      {
        parameters: parameters.parse({ type: 'surfaceBlur', radius: 9 }),
        opacity: 78,
        blendMode: 'normal',
      },
      {
        parameters: parameters.parse({ type: 'gaussianBlur', radius: 4 }),
        opacity: 20,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'Beauty Soft',
    items: [
      {
        parameters: parameters.parse({ type: 'noiseReduction', strength: 82 }),
        opacity: 100,
        blendMode: 'normal',
      },
      {
        parameters: parameters.parse({ type: 'surfaceBlur', radius: 11 }),
        opacity: 60,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'Clean Detail',
    items: [
      {
        parameters: parameters.parse({ type: 'noiseReduction' }),
        opacity: 100,
        blendMode: 'normal',
      },
      {
        parameters: parameters.parse({ type: 'unsharpMask', amount: 82 }),
        opacity: 100,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'Portrait Glow',
    items: [
      {
        parameters: parameters.parse({ type: 'gaussianBlur', radius: 16 }),
        opacity: 35,
        blendMode: 'screen',
      },
    ],
  },
  {
    name: 'Landscape Detail',
    items: [
      {
        parameters: parameters.parse({ type: 'unsharpMask', amount: 116, radius: 4 }),
        opacity: 100,
        blendMode: 'normal',
      },
      {
        parameters: parameters.parse({ type: 'highPass', radius: 10 }),
        opacity: 18,
        blendMode: 'overlay',
      },
    ],
  },
  {
    name: 'Architecture Sharp',
    items: [
      {
        parameters: parameters.parse({ type: 'smartSharpen', amount: 170, radius: 3 }),
        opacity: 100,
        blendMode: 'normal',
      },
      {
        parameters: parameters.parse({ type: 'highPass', radius: 2 }),
        opacity: 40,
        blendMode: 'softLight',
      },
    ],
  },
  {
    name: 'Product Detail',
    items: [
      {
        parameters: parameters.parse({ type: 'dustScratches' }),
        opacity: 100,
        blendMode: 'normal',
      },
      {
        parameters: parameters.parse({ type: 'sharpen', strength: 55 }),
        opacity: 100,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'Macro Detail',
    items: [
      {
        parameters: parameters.parse({ type: 'smartSharpen', remove: 'lensBlur', amount: 135 }),
        opacity: 100,
        blendMode: 'normal',
      },
      {
        parameters: parameters.parse({ type: 'highPass', radius: 3 }),
        opacity: 38,
        blendMode: 'overlay',
      },
    ],
  },
  {
    name: 'Clean Photography',
    items: [
      {
        parameters: parameters.parse({ type: 'noiseReduction' }),
        opacity: 100,
        blendMode: 'normal',
      },
      {
        parameters: parameters.parse({ type: 'median', radius: 1 }),
        opacity: 15,
        blendMode: 'normal',
      },
      {
        parameters: parameters.parse({ type: 'sharpen', strength: 30 }),
        opacity: 100,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'Cinematic Soft',
    items: [
      {
        parameters: parameters.parse({ type: 'gaussianBlur', radius: 6 }),
        opacity: 24,
        blendMode: 'normal',
      },
      {
        parameters: parameters.parse({ type: 'addNoise', amount: 2 }),
        opacity: 100,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'Film Grain',
    items: [
      {
        parameters: parameters.parse({ type: 'addNoise', amount: 11, distribution: 'gaussian' }),
        opacity: 100,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'Vintage Film',
    items: [
      {
        parameters: parameters.parse({ type: 'noiseReduction', preserve: 30 }),
        opacity: 100,
        blendMode: 'normal',
      },
      {
        parameters: parameters.parse({ type: 'gaussianBlur', radius: 3 }),
        opacity: 35,
        blendMode: 'normal',
      },
      {
        parameters: parameters.parse({ type: 'addNoise', amount: 13 }),
        opacity: 100,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'Dream Glow',
    items: [
      {
        parameters: parameters.parse({ type: 'gaussianBlur', radius: 25 }),
        opacity: 35,
        blendMode: 'screen',
      },
      { parameters: parameters.parse({ type: 'surfaceBlur' }), opacity: 25, blendMode: 'normal' },
    ],
  },
  {
    name: 'Dramatic Focus',
    items: [
      {
        parameters: parameters.parse({ type: 'radialBlur', mode: 'zoom', amount: 6 }),
        opacity: 48,
        blendMode: 'normal',
      },
      {
        parameters: parameters.parse({ type: 'unsharpMask', amount: 165 }),
        opacity: 100,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'Speed Rush',
    items: [
      {
        parameters: parameters.parse({ type: 'motionBlur', angle: -5, distance: 64 }),
        opacity: 100,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'Racing Background',
    items: [
      {
        parameters: parameters.parse({
          type: 'motionBlur',
          distance: 102,
          centered: false,
          angle: 8,
        }),
        opacity: 100,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'Zoom Impact',
    items: [
      {
        parameters: parameters.parse({ type: 'radialBlur', mode: 'zoom', amount: 37 }),
        opacity: 100,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'Spin Motion',
    items: [
      {
        parameters: parameters.parse({ type: 'radialBlur', amount: 28 }),
        opacity: 100,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'Action Blur',
    items: [
      {
        parameters: parameters.parse({ type: 'motionBlur', angle: -36, distance: 31 }),
        opacity: 100,
        blendMode: 'normal',
      },
      {
        parameters: parameters.parse({ type: 'addNoise', amount: 6 }),
        opacity: 100,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'Neon Outline',
    items: [
      {
        parameters: parameters.parse({ type: 'glowingEdges', width: 1, intensity: 168 }),
        opacity: 100,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'Digital Mosaic',
    items: [
      {
        parameters: parameters.parse({ type: 'mosaic', size: 16 }),
        opacity: 100,
        blendMode: 'normal',
      },
      {
        parameters: parameters.parse({ type: 'findEdges', invert: false }),
        opacity: 25,
        blendMode: 'screen',
      },
    ],
  },
  {
    name: 'Oil Canvas',
    items: [
      {
        parameters: parameters.parse({ type: 'oilPaint', brush: 7, shine: 53 }),
        opacity: 100,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'Silver Emboss',
    items: [
      {
        parameters: parameters.parse({ type: 'emboss', height: 3, amount: 145 }),
        opacity: 100,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'Graphic Edge',
    items: [
      {
        parameters: parameters.parse({ type: 'findEdges', width: 2, threshold: 14 }),
        opacity: 100,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'BARA Aurora Glow',
    items: [
      {
        parameters: parameters.parse({ type: 'glowingEdges', color: '#2affce', glowRadius: 25 }),
        opacity: 82,
        blendMode: 'screen',
      },
    ],
  },
  {
    name: 'BARA Crystal Detail',
    items: [
      {
        parameters: parameters.parse({ type: 'highPass', radius: 6 }),
        opacity: 65,
        blendMode: 'overlay',
      },
      {
        parameters: parameters.parse({ type: 'smartSharpen', reduce: 42 }),
        opacity: 100,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'BARA Hyper Speed',
    items: [
      {
        parameters: parameters.parse({ type: 'radialBlur', mode: 'zoom', amount: 19 }),
        opacity: 100,
        blendMode: 'normal',
      },
      {
        parameters: parameters.parse({ type: 'motionBlur', distance: 61, angle: -15 }),
        opacity: 100,
        blendMode: 'normal',
      },
    ],
  },
  {
    name: 'BARA Dream Focus',
    items: [
      {
        parameters: parameters.parse({
          type: 'lensBlur',
          shape: 'hexagon',
          brightness: 52,
          radius: 18,
        }),
        opacity: 54,
        blendMode: 'normal',
      },
      {
        parameters: parameters.parse({ type: 'gaussianBlur', radius: 19 }),
        opacity: 15,
        blendMode: 'screen',
      },
    ],
  },
  {
    name: 'BARA Neon Pulse',
    items: [
      {
        parameters: parameters.parse({ type: 'glowingEdges', color: '#b45dff', intensity: 195 }),
        opacity: 100,
        blendMode: 'normal',
      },
      {
        parameters: parameters.parse({ type: 'glowingEdges', color: '#00defc', width: 1 }),
        opacity: 60,
        blendMode: 'screen',
      },
    ],
  },
]
export const snapshot = (name: string, fs: Filter[]): Preset => ({
  name,
  items: fs.map(({ parameters, opacity, blendMode }) => ({ parameters, opacity, blendMode })),
})
export const instantiate = (p: Preset) =>
  p.items.map((v) => ({ ...create(v.parameters.type), ...v, parameters: { ...v.parameters } }))
export function decode(raw: string) {
  if (raw.length > 1048576) throw Error('ajInvalid')
  return file.parse(JSON.parse(raw)).presets
}
export function encode(presets: Preset[]) {
  const raw = JSON.stringify(file.parse({ version: 1, presets }))
  if (raw.length > 1048576) throw Error('ajInvalid')
  return raw
}
