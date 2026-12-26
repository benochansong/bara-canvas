import { z } from 'zod'
import { fromHex } from '../text'
import { harmonySchema, init, key, make, update, type Harmony } from './model'
const catalog = [
  ['Ocean Breeze', '087FA3 52C4CE FFCC73 E8FCFF B4EDE8 06394D'],
  ['Emerald Forest', '166A4C 7BAB57 E6D876 F1F3DE C0D6A0 183829'],
  ['Autumn Maple', 'B43216 DE7720 F6C657 FFF2CB F1B884 432611'],
  ['Desert Sand', 'C88752 AE6854 327C7C FCF1D3 E9CD99 493B29'],
  ['Sunset Horizon', 'EC5848 FB9950 FFDB79 261C49 764878 FDEACE'],
  ['Deep Mountain', '324B57 598884 D89C55 E2E8E3 A0B8AF 132731'],
  ['Arctic Ice', '5DB9D4 98DCF8 A487F1 F2FCFF BAE3F0 103455'],
  ['Spring Garden', 'D04D87 9FBF50 FFD264 FBF5DF F2BAAC 3E4E2F'],
  ['Modern Concrete', '979A9A 585F65 C76639 EEECE7 C3C7CA 242B32'],
  ['Urban Glass', '3798AF 254967 BDF6FF F1F6FB 93C5DA 172835'],
  ['Natural Wood', 'A96637 754530 69977C F6E8CE D8B38B 3F2718'],
  ['Luxury Marble', 'E5DFD6 49434A B58B42 F7F5F0 D2CDC7 282630'],
  ['Industrial Steel', '53626B 293339 EEB52E D9E0DD 869999 121A1F'],
  ['Beige Interior', 'C2A788 E1CBAF 815842 FAF5E9 E8DDCF 443426'],
  ['Scandinavian White', 'F1F0EA ACC2C3 DDBA73 FFFFFF DADFD6 313E44'],
  ['Classic Brick', '963C30 653227 C79157 F2DCBB B7AAA0 372B27'],
  ['Cyberpunk Neon', '17E4EF C02DFF FF346A 0A0823 272047 E1FAFF'],
  ['Fantasy Kingdom', '5744AE 23646B E5B856 211B37 E2AF90 FFF1C7'],
  ['Sci-Fi Interface', '19B6FF 274D95 88FFCB 051D31 103750 DDFAFF'],
  ['RPG Inventory', '906549 644874 EFC056 241E1A 3F373A F6E7CA'],
  ['Tactical Military', '606945 908B60 D79435 222B23 39463D E0DFC0'],
  ['Dark Dungeon', '523D6E 396369 ED744D 120D1B 2E223D D4C2F1'],
  ['Arcade Energy', 'FF275E 515CFF F8F447 191034 412C75 FFF3F5'],
  ['Galactic Battle', '6350ED 3561AF F86E40 0A1022 232858 D7EDFF'],
  ['Luxury Gold', 'C8A044 947036 F9D884 121213 282525 F8F1DB'],
  ['Rose Gold', 'C37B71 925858 F5BEAA FDF3F1 E8C9C0 502F33'],
  ['Silver Chrome', 'ACBAC8 637286 D1F5FF 171D24 334558 F3FCFF'],
  ['Minimal Black', '111113 454545 A5A7AA F6F6F6 E2E2E2 121212'],
  ['Premium Navy', '102856 345488 F6B14F F3F7FE DAE3F5 0C1D30'],
  ['Emerald Jewelry', '00865F 045549 DFBD70 071F23 163E38 F1F8E6'],
  ['Royal Purple', '632691 391560 D8AB4C F4EBFF D1BDEA 2C1444'],
  ['Modern Technology', '175FFF 03ABD4 38EAB2 F7F9FF E2ECFF 101A35'],
  ['Teal and Orange', '09666E E8813E FBB673 112936 335957 F5E7CB'],
  ['Midnight Blue', '173B67 234982 8DBFEB 061121 11263C C9E6F5'],
  ['Vintage Film', '976849 757248 D0A567 F6E3BB CBAC84 432D24'],
  ['Golden Sunset', 'EA822C C24C30 FFE176 30162B 773242 FFF3D5'],
  ['Cold Thriller', '335069 687E88 AF3E3E 0A1824 1E3646 DAECF2'],
  ['Desert Cinema', 'AC572C DD9847 718C94 F6DA99 CEAC87 453127'],
  ['Dreamy Pastel', 'C1A5EB F4B0C6 99E2DC FFF3E3 ECD9F5 4E4266'],
  ['Dark Red Drama', '981933 560F23 D89966 170D13 320F16 FADAC6'],
  ['BARA Aurora', '19D2AF 3363F6 E089FF 081F36 0F3552 E4FCFF'],
  ['BARA Spectrum', '634CFF 00C9FE FA4F88 121531 292A5E FBFAFF'],
  ['BARA Electric Blue', '0055FF 0086FE 00F0FE 06132B 112B57 E0F8FF'],
  ['BARA Neon Pulse', 'E131F9 495BFE C0FF51 1D0E26 421846 FFF1FF'],
  ['BARA Midnight', '212D61 485189 36C8DA 0B1023 171B36 DBE2FF'],
  ['BARA Golden Light', 'EAA831 E07829 FFECAF 271B19 4E3420 FFF9E8'],
  ['BARA Crystal', '69CBF2 AC96FF 97F1E4 F2FAFF D8F1FF 19345D'],
  ['BARA Chroma Signature', '00CAFA 7846F7 FC527C 111620 212A42 F4FBFF'],
] as const
export const categories = [
  'Nature',
  'Architecture',
  'Game Design',
  'Product and Brand',
  'Cinematic',
  'BARA Signature',
]
export const builtins = catalog.map(([name, swatches], i) => {
  const id = 'chroma-' + (i + 1)
  const colors = swatches.split(' ').map((s, j) => {
    const c = make(fromHex('#' + s), j)
    if (i === 17 && j === 4) c.role = 'skin'
    if (i === 16 && j === 2) c.role = 'health'
    if (i === 16 && j === 4) c.role = 'energy'
    return { ...c, name: c.role, weight: [35, 20, 10, 20, 10, 5][j]! }
  })
  return update(init(), {
    colors,
    rule: 'custom',
    mode: i % 2 ? 'oklch' : 'rgb',
    id,
    name,
    preset: id,
    category: categories[i >> 3]!,
    link: 'independent',
  })
})
const pack = z.strictObject({
  format: z.literal('BARA_HARMONY_PACK'),
  version: z.literal(1),
  presets: z.array(harmonySchema).min(1).max(100),
})
const storage = z.strictObject({
  user: z.array(harmonySchema).max(100),
  favorite: z.array(z.string().max(80)).max(148),
  recent: z.array(harmonySchema).max(12),
})
export type Shelf = z.infer<typeof storage>
const storageKey = 'bara.harmonies.1'
export const serialize = (s: Harmony | Harmony[]) =>
  JSON.stringify(
    Array.isArray(s)
      ? pack.parse({ format: 'BARA_HARMONY_PACK', version: 1, presets: s })
      : harmonySchema.parse(s),
  )
export function deserialize(text: string) {
  if (text.length > 2_000_000) throw Error('size')
  const value: unknown = JSON.parse(text)
  const single = harmonySchema.safeParse(value)
  return single.success ? [single.data] : pack.parse(value).presets
}
export function restore(raw?: string) {
  try {
    return storage.parse(JSON.parse(raw ?? localStorage.getItem(storageKey) ?? ''))
  } catch {
    return { user: [], favorite: [], recent: [] } as Shelf
  }
}
export function persist(s: Shelf) {
  localStorage.setItem(storageKey, JSON.stringify(storage.parse(s)))
}
export function storePreset(data: Shelf, s: Harmony, copy = true) {
  const prior = !copy && data.user.find((c) => c.id === s.preset)
  const id = prior ? prior.id : key()
  const entry = harmonySchema.parse({ ...s, id, preset: id })
  return { entry, data: { ...data, user: [entry, ...data.user.filter((c) => c.id !== id)] } }
}
