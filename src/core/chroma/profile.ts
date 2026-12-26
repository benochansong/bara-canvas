import { z } from 'zod'
import { decode, encode, mappings, type Color, map, color } from './math'
const pointSchema = z.strictObject({
  id: z.uuid(),
  name: z.string().max(64),
  x: z.int().min(0).max(8191),
  y: z.int().min(0).max(8191),
  locked: z.boolean(),
  original: z.strictObject({
    v: z
      .tuple([z.number(), z.number(), z.number()])
      .refine((v) => v.every((x) => x >= 0 && x <= 1)),
    a: z.number().min(0).max(1),
  }),
})
export const profileSchema = z.strictObject({
  version: z.literal(1),
  space: z.enum(['srgb', 'linear-srgb']),
  interpretation: z.enum(['color', 'data']),
  mapping: z.enum(mappings),
  exponent: z.int().min(-8).max(8),
  points: z
    .array(pointSchema)
    .max(32)
    .refine((p) => new Set(p.map((q) => q.id)).size === p.length),
})
export type Profile = z.infer<typeof profileSchema>
export type Marker = z.infer<typeof pointSchema>
export const base: Profile = {
  version: 1,
  space: 'srgb',
  interpretation: 'color',
  mapping: 'reduce',
  exponent: 0,
  points: [],
}
// Keep source bytes intact. The working RGB is a lazy transfer from the original composite.
// Reassigning keeps that transfer, converting changes it and preserves the displayed result.
export function changeSpace(p: Profile, space: Profile['space'], assign: boolean): Profile {
  if (p.interpretation === 'data') throw Error('chromaData')
  const delta = Number(p.space === 'linear-srgb') - Number(space === 'linear-srgb')
  return profileSchema.parse({ ...p, space, exponent: p.exponent + (assign ? 0 : delta) })
}
function transfer(x: number, n: number) {
  for (let j = 0; j < Math.abs(n); j++) x = n < 0 ? decode(x) : encode(x)
  return x
}
export const working = (c: Color, p: Profile) =>
  p.interpretation === 'data'
    ? c
    : color(
        map(c.v, (x) => transfer(x, p.exponent)),
        c.a,
      )
export const exponent = (p?: Profile) =>
  !p || p.interpretation === 'data' ? 0 : p.exponent + Number(p.space === 'linear-srgb')
const tables = new Map<number, Uint8Array>()
export function processRGB(data: Uint8ClampedArray | Uint8Array, n: number) {
  if (!n) return
  if (!Number.isInteger(n) || Math.abs(n) > 9) throw Error('chromaRange')
  let table = tables.get(n)
  if (!table) {
    table = Uint8Array.from({ length: 256 }, (_, i) => Math.round(255 * transfer(i / 255, n)))
    tables.set(n, table)
  }
  for (let j = 0; j < data.length; j += 4) {
    data[j] = table[data[j]!]!
    data[j + 1] = table[data[j + 1]!]!
    data[j + 2] = table[data[j + 2]!]!
  }
}
