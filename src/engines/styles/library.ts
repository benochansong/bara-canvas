import { z } from 'zod'
import { makeFx, makeStyle, styleSchema, stops, type Style } from './model'
const palettes = {
  'Classic Black White': '000000 ffffff',
  'Silver Metal': '202b38 e2eff9 84939d ffffff 576273 cbd6e0',
  Platinum: '594d47 c5beb1 fffdf3 958d7d e3e7e3',
  'Royal Gold': '74400e e8ac34 fff3ab b07613 ffe880 894a07',
  'Rose Gold': '653022 de9271 ffe8df bd6959 f7c5b5 8c4436',
  'Midnight Blue': '050a20 263b69 5989ad',
  'Ocean Blue': '082364 207cd1 4de4e0',
  'Sunset Orange': '751755 f87038 ffea94',
  'Aurora Green': '152952 14978d 6dffa1',
  'Violet Dream': '322278 a166ed f494d7',
  'Neon Cyan': '004161 02ffe9 e3ffff',
  'Neon Purple': '351466 d408ff ffe5ff',
  'Rainbow Spectrum': 'f02a46 f99521 f5f55e 41d677 15a2f9 462aef d036ae',
  'Soft Pastel': 'ffcdd1 f6efbd cde8ff',
  Graphite: '0d111d 515663 22272d 6b727c',
  'Transparent Fade': 'ffffff ffffff',
}
export const gradients = Object.entries(palettes).map(([name, p]) => ({
  name,
  value: stops(
    p.split(' ').map((x) => '#' + x),
    name === 'Transparent Fade',
  ),
}))
export const metal = (n: number) =>
  makeFx('gradientOverlay', { gradient: gradients[n]!.value, angle: 70 })
export function defaultStyles() {
  const entries = [
    'Pure White',
    'Matte Black',
    'Silver Finish',
    'Royal Gold',
    'Rose Gold',
    'Bronze Metal',
    'Ocean Blue',
    'Aurora Gradient',
    'Violet Gradient',
    'Cyber Cyan',
    'Rainbow Spectrum',
    'Carbon Fiber',
    'Blueprint',
    'Technical Grid',
    'Paper Texture',
    'Graphite Finish',
    'Sunset Gradient',
    'Forest Green',
    'Ruby Red',
    'Sapphire Blue',
  ]
  const choices = [
    '#ffffff',
    '#111316',
    1,
    3,
    4,
    '#af7148',
    6,
    8,
    9,
    10,
    12,
    'Carbon Fiber',
    'Blueprint Grid',
    'Technical Grid',
    'Paper Grain',
    14,
    7,
    '#19523a',
    '#ba123b',
    '#1549bb',
  ]
  return entries.map((name, i) => {
    const v = choices[i]!
    const e =
      typeof v === 'number'
        ? metal(v)
        : v.startsWith('#')
          ? makeFx('colorOverlay', { color: v })
          : makeFx('patternOverlay', { pattern: v })
    return { name, category: e.type, value: makeStyle(e) }
  })
}
export const fileSchema = z.strictObject({
  format: z.literal('BARA.Style'),
  version: z.literal(1),
  name: z.string().trim().min(1).max(80),
  category: z.string().max(40),
  value: styleSchema,
})
export function packStyle(name: string, value: Style, category = 'Custom') {
  const text = JSON.stringify(
    fileSchema.parse({ format: 'BARA.Style', version: 1, name, category, value }),
  )
  if (text.length > 2097152) throw Error('tooLarge')
  return text
}
export async function readStyle(file: File) {
  if (file.size > 2097152) throw Error('tooLarge')
  return fileSchema.parse(JSON.parse(await file.text()))
}
