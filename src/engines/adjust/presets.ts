import { z } from 'zod'
import { schema, defaults, ramp } from './model'
export const filters = [
  { name: 'Warming Filter 01', color: '#ef8c24' },
  { name: 'Warming Filter 02', color: '#f9ad54' },
  { name: 'Warming Filter 03', color: '#ffc594' },
  { name: 'Cooling Filter 01', color: '#2b83cf' },
  { name: 'Cooling Filter 02', color: '#35ace5' },
  { name: 'Cooling Filter 03', color: '#74dafa' },
  { name: 'Red', color: '#ea2323' },
  { name: 'Orange', color: '#fd681a' },
  { name: 'Yellow', color: '#ffe033' },
  { name: 'Green', color: '#23b54d' },
  { name: 'Cyan', color: '#00ccce' },
  { name: 'Blue', color: '#2448ec' },
  { name: 'Violet', color: '#8038e7' },
  { name: 'Magenta', color: '#e223af' },
  { name: 'Sepia', color: '#9b632e' },
  { name: 'Deep Blue', color: '#072d91' },
  { name: 'Deep Red', color: '#9d1025' },
  { name: 'Emerald', color: '#00865d' },
  { name: 'Golden Hour', color: '#f8a414' },
  { name: 'Arctic Blue', color: '#93e3fd' },
]
export const gradients = [
  { name: 'Black to White', stops: ramp('#000000', '#ffffff') },
  { name: 'White to Black', stops: ramp('#ffffff', '#000000') },
  { name: 'Sepia', stops: ramp('#180e09', '#966535', '#ffeccd') },
  { name: 'Cinematic Teal Orange', stops: ramp('#031321', '#12606b', '#de7540', '#ffe5bb') },
  { name: 'Golden Sunset', stops: ramp('#32142e', '#d65537', '#ffd037', '#fff7bd') },
  { name: 'Ocean Blue', stops: ramp('#021232', '#086790', '#33cecb', '#ebffff') },
  { name: 'Purple Dream', stops: ramp('#1f0c44', '#863ebe', '#f099cf', '#fdefff') },
  { name: 'Cyberpunk Neon', stops: ramp('#0b0026', '#5227d9', '#fd0092', '#29fff3') },
  { name: 'Vintage Film', stops: ramp('#272537', '#ac7954', '#f4e8bb') },
  { name: 'Warm Portrait', stops: ramp('#31191f', '#cb7773', '#ffeadb') },
  { name: 'Cold Moonlight', stops: ramp('#0b1730', '#355897', '#c1e2ff') },
  { name: 'Emerald Forest', stops: ramp('#011b24', '#087758', '#9dd271', '#f6ffd8') },
  { name: 'Desert Sand', stops: ramp('#4a2221', '#bb7043', '#ffe3ac') },
  { name: 'Silver Metal', stops: ramp('#0c1019', '#737781', '#e5edff', '#8b94a3', '#ffffff') },
  { name: 'Gold Metal', stops: ramp('#2b1202', '#b78928', '#fff4b1', '#c08a19', '#fff2a4') },
  { name: 'Fire', stops: ramp('#150208', '#b71308', '#ff8817', '#fffc9d') },
  { name: 'Ice', stops: ramp('#0d264c', '#46ccea', '#f7ffff') },
  { name: 'Deep Space', stops: ramp('#06051a', '#302468', '#9540b2', '#ffdec7') },
  { name: 'BARA Aurora', stops: ramp('#091432', '#4143bc', '#0ce1b6', '#f3ffd2') },
  { name: 'BARA Spectrum', stops: ramp('#180154', '#215bff', '#0de9c9', '#ffcc22', '#f32b6f') },
]
function curve(low: number, high: number, black = 0, white = 255) {
  const a = defaults('curves')
  a.channels[0] = [
    { x: 0, y: low },
    ...(black ? [{ x: black, y: 0 }] : []),
    ...(white < 255 ? [{ x: white, y: 255 }] : []),
    { x: 255, y: high },
  ]
  return a
}
const map = (i: number) => ({
  ...defaults('gradientMap'),
  stops: gradients[i]!.stops,
  dither: true,
})
const filter = (i: number, density: number) => ({
  ...defaults('photoFilter'),
  color: filters[i]!.color,
  density,
})
const v = (vibrance: number) => ({ ...defaults('vibrance'), vibrance })
const bc = (contrast: number) => ({ ...defaults('brightnessContrast'), contrast })
const ev = (ev: number) => ({ ...defaults('exposure'), ev })
const preset = z.strictObject({
  name: z.string().trim().min(1).max(80),
  items: z.array(schema).min(1).max(15),
})
export type Preset = z.infer<typeof preset>
export const builtins: Preset[] = [
  { name: 'Soft Contrast', items: [bc(12)] },
  { name: 'High Contrast', items: [bc(52)] },
  { name: 'Lifted Shadows', items: [curve(32, 255)] },
  { name: 'Deep Blacks', items: [curve(0, 255, 16)] },
  { name: 'Bright Highlights', items: [curve(0, 255, 0, 214)] },
  { name: 'Matte Finish', items: [curve(30, 232), v(-14)] },
  { name: 'Soft Exposure', items: [ev(0.42)] },
  { name: 'Dramatic Light', items: [ev(-0.38), bc(48)] },
  { name: 'Warm Portrait', items: [filter(1, 19), v(12)] },
  { name: 'Cool Portrait', items: [filter(4, 15), bc(-7)] },
  { name: 'Natural Skin', items: [v(15), filter(2, 8)] },
  { name: 'Golden Hour', items: [filter(18, 39), ev(0.18)] },
  { name: 'Ocean Blue', items: [filter(5, 36), v(34)] },
  { name: 'Emerald Forest', items: [filter(17, 30), bc(15)] },
  { name: 'Autumn Colors', items: [filter(7, 28), v(21)] },
  { name: 'Soft Pastel', items: [v(-30), curve(26, 255)] },
  { name: 'Teal and Orange', items: [map(3)] },
  { name: 'Cyberpunk Night', items: [map(7), bc(24)] },
  { name: 'Vintage Film', items: [map(8)] },
  { name: 'Noir Cinema', items: [defaults('blackWhite'), bc(50)] },
  { name: 'Cold Thriller', items: [filter(15, 30), v(-40)] },
  { name: 'Desert Cinema', items: [map(12)] },
  { name: 'Moonlight', items: [map(10), ev(-0.85)] },
  { name: 'Neon City', items: [v(70), filter(13, 22), bc(21)] },
  { name: 'BARA Aurora', items: [map(18)] },
  { name: 'BARA Spectrum', items: [map(19)] },
  { name: 'BARA Chrome', items: [map(13), bc(20)] },
  { name: 'BARA Midnight', items: [ev(-1), filter(15, 56)] },
  { name: 'BARA Golden Light', items: [filter(18, 52), bc(27)] },
  { name: 'BARA Cinematic', items: [curve(14, 244), map(3), filter(1, 12)] },
]
const pack = z.strictObject({ version: z.literal(1), presets: z.array(preset).max(128) })
export function decode(raw: string) {
  if (raw.length > 1048576) throw Error('ajInvalid')
  return pack.parse(JSON.parse(raw)).presets
}
export function encode(presets: Preset[]) {
  const raw = JSON.stringify(pack.parse({ version: 1, presets }))
  if (raw.length > 1048576) throw Error('ajInvalid')
  return raw
}
