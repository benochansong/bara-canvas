import { grade, type Correction } from './model'
import { putPoint } from './curves'
export const splitNames = [
  'Teal and Orange',
  'Blue and Gold',
  'Cyan and Red',
  'Purple and Amber',
  'Cool Shadows',
  'Warm Highlights',
  'Vintage Sepia',
  'Desert Sunset',
]
const splitPairs = [
  [184, 28],
  [228, 44],
  [179, 3],
  [277, 36],
  [213, 0],
  [0, 39],
  [32, 46],
  [256, 22],
]
export function split(s: Correction, k: number) {
  const [shadow, light] = splitPairs[k]!
  Object.assign(s.wheels[4]!, { hue: shadow, strength: k === 5 ? 0 : 0.2 })
  Object.assign(s.wheels[6]!, { hue: light, strength: k === 4 ? 0 : 0.18 })
  s.preserve = true
}
export const categories = [
  'Cinematic',
  'Portrait',
  'Landscape',
  'Vintage',
  'Film',
  'Black and White',
  'Cyberpunk',
  'Fantasy',
  'Horror',
  'Action',
  'Photography',
  'Architecture',
  'Product',
  'Game Graphics',
  'Nature',
  'Silent Blade',
]
// Shadow and highlight hue, density of tint, contrast, temperature, chroma, toe, grain, shoulder, exposure.
const rows = `BARA Teal Orange|185 29 24 19 5 8 17 13 22 0
BARA Golden Hour|218 38 18 8 33 15 20 9 30 20
BARA Midnight|233 201 25 22 -29 -19 11 18 14 -70
BARA Neo Noir|247 345 20 41 -14 -45 6 24 13 -35
BARA Arctic|219 186 14 10 -37 -23 16 7 29 24
Soft Portrait|348 40 7 -11 9 -5 23 5 25 18
Dramatic Portrait|0 0 0 37 0 -100 6 16 19 -25
Spring Blossom|292 352 9 -9 5 10 31 4 31 20
Warm Memory|9 46 12 -6 25 -17 32 18 21 15
Porcelain|227 53 5 3 -4 -17 16 3 38 27
BARA Desert|255 36 16 18 34 -12 13 15 35 11
Mountain Mist|192 42 10 -20 -8 -23 44 11 14 20
Deep Ocean|205 169 22 29 -24 13 11 8 18 -23
Autumn Gold|21 50 12 14 23 17 16 7 25 9
Alpine Dusk|256 17 24 16 -12 10 18 8 31 -30
Vintage Summer|167 49 14 -13 28 -14 32 26 22 15
Found Slide|213 38 12 13 16 8 19 33 26 2
Café Amber|25 44 16 9 26 -29 29 19 28 -5
Old Rose|302 10 16 -8 10 -18 29 23 40 8
Postcard|193 42 10 16 18 -6 26 18 28 12
BARA Dream|261 43 10 -18 7 -7 31 7 39 22
Open Gate|210 34 8 18 10 -7 12 29 21 6
Linen Print|160 31 12 21 6 -15 14 18 38 1
Late Show|241 26 20 27 6 -3 8 31 23 -31
Dust and Light|30 51 7 9 9 -22 27 39 34 20
Classic Monochrome|0 0 0 14 0 -100 11 12 24 0
High Contrast Noir|0 0 0 56 0 -100 2 20 6 -14
Soft Silver|0 0 0 -12 0 -100 20 7 27 21
Matte Black|0 0 0 27 0 -100 33 13 13 -32
Documentary Gray|0 0 0 8 0 -100 17 31 13 -3
Cyber Neon|285 183 35 30 -6 39 6 8 23 -19
Electric City|201 330 36 24 -15 31 12 10 19 -13
Laser Alley|258 4 30 32 -9 27 8 13 7 -31
Ultraviolet|265 298 28 26 -14 19 7 5 28 -16
Ion Rain|229 161 28 14 -12 20 4 12 17 -21
Dark Kingdom|248 39 19 31 -8 -32 9 17 29 -45
Ancient Forest|156 51 13 12 7 -18 29 14 31 -16
Dragon Fire|286 18 24 33 29 19 7 16 37 -22
Arcane Purple|271 321 31 19 -5 21 15 11 23 -4
Moonlight Duel|222 197 24 32 -33 -33 8 17 17 -32
BARA Apocalypse|79 33 17 33 16 -44 15 33 23 -24
Shadow Assassin|199 358 12 44 -16 -49 5 19 17 -49
Toxic Atmosphere|106 64 31 26 -6 -30 19 28 13 -26
Deep Cellar|146 24 15 25 -12 -31 12 38 19 -64
Glass Corridor|173 203 13 23 -25 -35 5 17 30 -19
Crimson Battle|210 5 20 38 15 -18 9 23 19 -16
Silent Warrior|200 38 12 28 -8 -37 13 18 12 -22
Frozen Blade|227 201 15 27 -29 -21 8 12 33 13
Inferno Red|349 17 32 34 24 14 7 22 31 -16
Hard Landing|180 36 17 35 14 -7 9 13 19 -3
Window Light|214 38 6 5 13 5 13 4 28 20
Night Market|254 30 24 22 18 23 13 22 29 -26
Travel Diary|186 40 8 11 8 16 15 7 20 11
Flash Portrait|227 26 7 20 -8 9 8 8 19 0
Still Life|213 52 6 -5 16 -16 19 5 27 10
Cast Stone|218 32 8 24 -12 -31 9 4 19 3
Garden Atrium|171 45 8 5 16 6 18 4 33 21
Copper Roof|199 28 14 21 20 12 11 8 31 7
Museum|207 51 4 11 2 -17 7 1 23 29
Steel Frame|196 222 10 18 -19 -23 14 5 15 -5
Studio White|217 44 3 2 0 3 9 1 39 32
Black Glass|231 195 11 35 -8 -20 3 3 11 -23
Amber Bottle|15 45 11 21 23 21 9 3 31 4
Cool Chrome|216 168 9 25 -21 -33 8 3 24 14
Color Proof|183 39 3 8 2 14 5 2 17 5
Tactical Green|140 76 17 25 5 -14 12 21 23 -15
Sci-Fi Blue|237 191 27 27 -19 22 8 7 15 -14
Space Odyssey|267 202 27 18 -16 16 7 13 14 -43
Arcade Heat|320 38 31 27 15 33 11 7 27 4
Citadel|194 29 16 21 -3 11 7 8 16 -8
Winter Silence|211 196 8 -12 -18 -32 26 6 39 28
Rainforest|160 85 14 7 11 24 19 8 34 -6
Morning Tide|194 44 11 -10 13 -8 28 5 38 22
Red Earth|17 35 15 20 26 17 19 13 22 -6
Northern Sky|252 155 27 13 -21 30 18 16 18 -32
Bamboo Silence|179 89 14 8 -5 -32 19 13 35 -11
Frozen Duel|223 198 16 21 -34 -29 14 9 41 22
Moonlight Samurai|241 212 26 34 -29 -42 6 11 15 -46
Crimson Blade|212 356 12 41 -2 -51 3 14 13 -21
Last Strike|217 44 18 44 -16 -41 6 14 17 -16
Ancient Dawn|128 46 17 7 26 -13 28 11 29 9
Silent Snow|210 228 7 -9 -12 -43 23 6 44 23
Final Redemption|213 36 17 9 19 -11 21 26 32 18`
export const looks = rows.split('\n').map((row, i) => {
  const [name, raw] = row.split('|'),
    g = grade(name!),
    s = g.stack[0]!
  const [shadow, light, strength, contrast, warmth, sat, toe, grain, shoulder, ev] = raw!
    .split(' ')
    .map(Number) as [number, number, number, number, number, number, number, number, number, number]
  g.category = categories[Math.min(15, Math.floor(i / 5))]!
  g.tags = [g.category, warmth < 0 ? 'Cool' : 'Warm', contrast > 20 ? 'Hard' : 'Soft']
  g.description =
    g.category + ' · ' + g.tags.slice(1).join(' / ') + ' · ' + shadow + '° → ' + light + '°'
  s.name = g.name
  s.primary[0] = ev / 100
  s.primary[2] = contrast / 100
  s.primary[8] = warmth / 100
  s.primary[10] = sat / 100
  s.contrast = 'S Curve'
  s.preserve = true
  Object.assign(s.wheels[4]!, { hue: shadow, strength: strength / 100 })
  Object.assign(s.wheels[6]!, { hue: light, strength: strength / 115 })
  putPoint(s.curves[0]!, 0.24, 0.24 - contrast * 0.0012 + toe * 0.0008)
  putPoint(s.curves[0]!, 0.76, 0.76 + contrast * 0.001 - shoulder * 0.0006)
  if (name === 'Crimson Blade' || name === 'Crimson Battle') s.mixer[0]!.sat = 0.95
  if (name === 'Bamboo Silence') s.mixer[3]!.light = -0.12
  if (name === 'Silent Snow') Object.assign(s.wheels[5]!, { hue: 215, strength: 0.08 })
  if (g.category === 'Portrait') s.skin.amount = 0.38
  s.film.amount[0] = toe / 100
  s.film.amount[1] = shoulder / 100
  s.film.amount[7] = grain / 100
  s.film.grainSize = 1 + grain / 30
  s.film.seed = 570 + i
  s.film.amount[10] = contrast > 25 ? 0.22 : 0.08
  if (g.category === 'Film' || name === 'Final Redemption') s.film.amount[8] = 0.15
  if (g.category === 'Cyberpunk' || name === 'BARA Dream') s.film.amount[9] = 0.22
  return g
})
