import { type Table, type Fn, generate } from './model'
import { type V, unit } from '../math'
import { looks } from '../grade/looks'
import { bake } from './bake'
const groups = `Cinematic|BARA Golden Cinema|BARA Teal Orange|BARA Deep Contrast|BARA Midnight|BARA Neo Noir|BARA Silver Screen|BARA Warm Film|BARA Arctic Blue
Portrait|Apricot|Clear Skin|Clay Powder|Window Light|Olive Studio|Honey Veil
Landscape|Red Mesa|Highland|Evergreen|Cloud Bank|Desert Light|Tidal Pool
Vintage|Paper Rose|Oxide|Worn Leather|Typewriter|Sun Print|Old Cinema
Film|Analog Memory|Soft Negative|Vintage Gold|Classic Silver|Faded Summer|Retro Color|Golden Archive|Matte Cinema
Monochrome|Carbon|Pearl|Sepia Ink|Palladium|Graphite|Blue Print
Fantasy|Fae Forest|Violet Realm|Moon Dust|Glass Tower|Solar Gate|Green Flame
Cyberpunk|Blue Circuit|Sodium Rain|Violet Pulse|Hyperdrive|Electric Lime|Signal Lost
Horror|Dead Pines|Motel|Green Fog|Dread|Blood Orange|Candle
Action|Dust Trail|Fireline|Blue Steel|Hot Pursuit|Stunt|Chrome Wheels
Architecture|Concrete|Sandstone|Copper Roof|Porcelain|Window Grid|Stone Atrium
Product|Studio Paper|Clean Slate|Enamel|Onyx|Leather|Silk
Game Graphics|Cyber City|Space Odyssey|Tactical Green|Crimson Battle|Dark Fantasy|Frozen Kingdom|Arcane Magic|Neon District|Volcanic World|Ancient Ruins
Nature|Reef|Fern|Orchid|Raven|Alpine|Sunset Field
Luxury|Luxury Gold|Platinum Silver|Black Diamond|Emerald Premium|Crystal White|Deep Sapphire|Rose Gold|Obsidian Luxury
Wedding|Pearl Lace|Bouquet|Silk Road|Confetti|Golden Hour|Linen
Travel|Lagoon|Night Train|Blue Coast|Solar Trip|Cool Road|Postcard
Fashion|Editorial|Runway|Matte Lip|Night Dress|High Key|Black Tie
Industrial|Iron|Rust|Arc Light|Factory|Carbon Fiber|Slate
Experimental|Polarize|Color Echo|Inversion|Heat Map|Cross Process|Split Spectrum`
const silent = looks.filter((l) => l.category === 'Silent Blade')
export const presets = [
  ...groups.split('\n').flatMap((s, i) => {
    const [category, ...names] = s.split('|')
    return names.map((name, j) => ({
      name,
      category: category!,
      i,
      j,
      strength: [0.78, 0.7, 0.85, 0.8, 0.66, 0.94, 0.74, 0.78][j % 8]!,
    }))
  }),
  ...silent.map((g, j) => ({ name: g.name, category: 'Silent Blade', i: 20, j, strength: 0.85 })),
]
export type Preset = (typeof presets)[number]
const tones = [
  // shadow hue, highlight hue, contrast, saturation, lift
  [202, 39, 1.13, 0.98, 0.01],
  [346, 28, 0.95, 0.93, 0.04],
  [214, 78, 1.09, 1.17, 0.01],
  [159, 35, 0.91, 0.76, 0.09],
  [205, 47, 1.04, 0.89, 0.04],
  [222, 36, 1.14, 0, 0.015],
  [288, 153, 1.12, 1.16, 0.02],
  [252, 326, 1.22, 1.32, 0],
  [129, 38, 1.27, 0.55, -0.03],
  [209, 21, 1.18, 1.02, 0],
  [211, 35, 1.08, 0.75, 0.018],
  [232, 50, 1.06, 1.01, 0.02],
  [243, 341, 1.17, 1.18, 0.008],
  [179, 75, 1.05, 1.21, 0.015],
  [218, 42, 1.12, 0.89, 0],
  [343, 42, 0.94, 0.92, 0.062],
  [194, 43, 1.08, 1.12, 0.03],
  [257, 21, 1.09, 0.96, 0.038],
  [215, 28, 1.23, 0.64, 0.008],
  [255, 170, 1.29, 1.38, 0.07],
]
const accents: Record<string, [number, number, number, number, number]> = {
  'BARA Golden Cinema': [221, 43, 1.11, 0.97, 0.032],
  'BARA Teal Orange': [180, 24, 1.15, 1.1, 0.018],
  'BARA Deep Contrast': [234, 35, 1.28, 0.89, -0.015],
  'BARA Midnight': [227, 208, 1.21, 0.75, -0.06],
  'BARA Neo Noir': [254, 327, 1.29, 0.56, -0.03],
  'BARA Silver Screen': [215, 189, 1.12, 0.04, 0.04],
  'BARA Warm Film': [28, 37, 1.03, 0.91, 0.055],
  'BARA Arctic Blue': [219, 197, 1.07, 0.76, 0.05],
  'Tactical Green': [144, 83, 1.19, 0.66, 0],
  'Crimson Battle': [346, 5, 1.2, 1.2, -0.01],
  'Frozen Kingdom': [211, 184, 1.02, 0.78, 0.075],
  'Classic Silver': [220, 216, 1.05, 0.03, 0.02],
  'Luxury Gold': [24, 47, 1.19, 0.93, 0.006],
  'Platinum Silver': [226, 190, 1.12, 0.22, 0.03],
  'Emerald Premium': [170, 135, 1.12, 0.96, 0],
  'Crystal White': [215, 52, 0.98, 0.81, 0.09],
  'Deep Sapphire': [242, 203, 1.24, 1.12, -0.04],
  'Rose Gold': [347, 28, 1.04, 0.93, 0.04],
  'Black Diamond': [222, 214, 1.28, 0.42, -0.035],
}
function recipe(p: Preset): Fn {
  const { i, j } = p,
    [low, high, contrast, sat, lift] = tones[i]!
  const [h1, h2, k, s, b] = accents[p.name] ?? [
    low! + j * 26,
    high! - j * 17,
    contrast! + ((j % 3) - 1) * 0.059,
    sat! * (1 + 0.06 * ((j % 4) - 1)),
    lift! + 0.009 * (j % 5),
  ]
  const tint = (h: number): V => [0, 120, 240].map((a) => Math.cos(((h - a) * Math.PI) / 180)) as V
  const a = tint(h1!),
    c = tint(h2!),
    w = i === 5 ? 0.015 + j * 0.007 : i === 11 ? 0.019 : 0.047 + 0.011 * (j % 5),
    pivot = 0.43 + 0.019 * (j % 4)
  return (v) => {
    const y = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2],
      z = unit(y)
    return v.map((x, m) => {
      const d =
        (y + (x - y) * s! - pivot) * k! +
        pivot +
        b! * (1 - z) +
        w * (a[m]! * (1 - z) ** 2 + c[m]! * z * z)
      return i === 19 && j === 2 ? 1 - d : d
    }) as V
  }
}
const cache = new Map<string, Table>()
export function preset(p: Preset, n = 33) {
  const key = p.name + '-' + n,
    old = cache.get(key)
  if (old) return old
  const t = p.i === 20 ? bake(silent[p.j]!, n, true) : generate(p.name, n, recipe(p))
  t.category = p.category
  t.source = 'BARA'
  t.tags = 'sRGB · ' + Math.round(p.strength * 100) + '%'
  if (n <= 33) {
    if (cache.size >= 20) cache.delete(cache.keys().next().value!)
    cache.set(key, t)
  }
  return t
}
