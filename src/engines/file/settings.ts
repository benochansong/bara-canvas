import { z } from 'zod'
import { defaults, outputs, type Options } from './registry'
import { filters } from '../image/filters'
const name = z.string().max(128)
const schema = z.object({
  format: z.enum(outputs),
  quality: z.int().min(1).max(100),
  lossless: z.boolean(),
  alpha: z.boolean(),
  matte: z.string().regex(/^#[0-9a-f]{6}$/i),
  compression: z.boolean(),
  bottom: z.boolean(),
  colors: z.int().min(2).max(256),
  threshold: z.int().min(0).max(255),
  dither: z.boolean(),
  icons: z.array(z.int().min(1).max(256)).min(1).max(7),
  fit: z.enum(['fit', 'fill', 'stretch']),
  policy: z.enum(['privateExport', 'stripAll', 'keepSupported', 'rightsOnly', 'customFields']),
  author: z.string().max(255),
  copyright: z.string().max(255),
  ppi: z.number().positive().max(100000),
  method: z.enum(filters),
  scale: z.number().positive().max(819200),
})
const settings = z.object({
  presets: z.array(z.object({ id: name, name, options: schema })).max(80),
  quick: schema,
  prefix: name,
  suffix: name,
})
export type Settings = z.infer<typeof settings>
const key = 'bara.canvas.export.1'
export function preferences(): Settings {
  try {
    return settings.parse(JSON.parse(localStorage.getItem(key) ?? ''))
  } catch {
    return { presets: [], quick: defaults(), prefix: '', suffix: '' }
  }
}
export function persist(value: Settings) {
  const next = settings.parse(value)
  localStorage.setItem(key, JSON.stringify(next))
  return next
}
export function builtins(ppi: number) {
  return {
    webPreset: defaults('webp', ppi),
    photoPreset: { ...defaults('jpeg', ppi), quality: 95 },
    alphaPreset: defaults('png', ppi),
    texturePreset: defaults('tga', ppi),
    pixelPreset: { ...defaults('png', ppi), method: 'nearest', scale: 200 },
    printPreset: defaults('tiff', 300),
    iconPreset: defaults('ico', ppi),
    assetPreset: defaults('png', ppi),
  } satisfies Record<string, Options>
}
