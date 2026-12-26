import { z } from 'zod'
import { spaces, type V } from '../math'
export const one = ['Linear', 'Nearest', 'Monotone'] as const,
  three = ['Tetrahedral', 'Trilinear', 'Nearest'] as const
export const boundaries = ['Clamp', 'Bypass', 'Warn', 'Extrapolate'] as const
export const modes = [
  'Normal',
  'Red',
  'Green',
  'Blue',
  'Luminance',
  'Color',
  'Shadows',
  'Midtones',
  'Highlights',
] as const
export type Method = (typeof one)[number] | (typeof three)[number]
export type Fn = (v: V) => V
export type Dimension = '1D' | '3D'
export const zero: V = [0, 0, 0],
  white: V = [1, 1, 1]
export const uuid = () => crypto.randomUUID()
export function requireValue(v: unknown, code = 'Invalid LUT'): asserts v {
  if (!v) throw Error(code)
}
export function count(type: Dimension, n: number) {
  requireValue(
    (type === '1D' || type === '3D') &&
      Number.isSafeInteger(n) &&
      n >= 2 &&
      n <= (type === '1D' ? 65536 : 144),
    'Size',
  )
  return type === '1D' ? n : n ** 3
}
const name = z.string().trim().min(1).max(128),
  number = z.number().min(-1e6).max(1e6),
  v = z.tuple([number, number, number])
export const meta = z
  .strictObject({
    id: z.uuid(),
    schemaVersion: z.literal(1),
    name,
    description: z.string().max(2048),
    category: z.string().max(128),
    tags: z.string().max(512),
    notes: z.string().max(2048),
    source: z.string().max(256),
    createdAt: z.number(),
    updatedAt: z.number(),
    type: z.enum(['1D', '3D']),
    size: z.int().min(2).max(65536),
    channels: z.literal(3),
    min: v,
    max: v,
    input: z.enum(spaces),
    output: z.enum(spaces),
    method: z.enum(['Linear', 'Monotone', ...three]),
    boundary: z.enum(boundaries),
    data: z.instanceof(ArrayBuffer),
  })
  .refine(
    (l) =>
      l.size <= (l.type === '1D' ? 65536 : 144) &&
      l.data.byteLength === 12 * count(l.type, l.size) &&
      l.min.every((a, i) => a < l.max[i]! - 1e-9) &&
      ((l.type === '1D' ? one : three) as readonly string[]).includes(l.method) &&
      valid(l.data),
  )
const checked = new WeakSet<ArrayBuffer>()
function valid(data: ArrayBuffer) {
  if (checked.has(data)) return true
  for (const n of new Float32Array(data)) if (!Number.isFinite(n) || Math.abs(n) > 1e6) return false
  checked.add(data)
  return true
}
export type Table = z.infer<typeof meta>
const step = z
  .strictObject({
    id: z.uuid(),
    table: meta,
    shaper: meta.optional(),
    enabled: z.boolean(),
    intensity: z.number().min(0).max(1),
    mode: z.enum(modes),
  })
  .refine((x) => !x.shaper || x.shaper.type === '1D')
export type Step = z.infer<typeof step>
export const lutSchema = z
  .strictObject({
    kind: z.literal('lut'),
    version: z.literal(1),
    enabled: z.boolean(),
    stack: z.array(step).min(1).max(16),
  })
  .refine(
    (s) =>
      s.stack.reduce((a, b) => a + b.table.data.byteLength + (b.shaper?.data.byteLength ?? 0), 0) <=
      128 * 1024 ** 2,
  )
export type Stack = z.infer<typeof lutSchema>
export const instance = (table: Table): Step => ({
  id: uuid(),
  table,
  enabled: true,
  intensity: 1,
  mode: 'Normal',
})
export const stack = (...items: Table[]): Stack => ({
  kind: 'lut',
  version: 1,
  enabled: true,
  stack: items.map(instance),
})
export const table = (
  name: string,
  type: Dimension,
  size: number,
  data: ArrayBuffer,
  min: V = zero,
  max: V = white,
): Table =>
  meta.parse({
    name,
    type,
    size,
    data,
    min,
    max,
    id: uuid(),
    schemaVersion: 1,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    category: 'Creative',
    input: 'srgb',
    output: 'srgb',
    source: 'Studio',
    tags: '',
    description: '',
    notes: '',
    channels: 3,
    method: type === '1D' ? 'Linear' : 'Tetrahedral',
    boundary: 'Clamp',
  })
export const fork = (l: Table, p: Partial<Table> = {}): Table => ({
  ...l,
  ...p,
  id: uuid(),
  updatedAt: Date.now(),
})
export const index = (r: number, g: number, b: number, n: number) => 3 * ((b * n + g) * n + r)
export function point(i: number, n: number, type: Dimension, min: V = zero, max: V = white): V {
  const p = i % n,
    q = type === '1D' ? p : Math.floor(i / n) % n,
    t = type === '1D' ? p : Math.floor(i / (n * n))
  return [
    min[0] + (p / (n - 1)) * (max[0] - min[0]),
    min[1] + (q / (n - 1)) * (max[1] - min[1]),
    min[2] + (t / (n - 1)) * (max[2] - min[2]),
  ]
}
export function generate(
  name: string,
  n = 33,
  fn: Fn = (x) => x,
  type: Dimension = '3D',
  min: V = zero,
  max: V = white,
) {
  const length = count(type, n),
    a = new Float32Array(length * 3)
  for (let i = 0; i < length; i++) a.set(fn(point(i, n, type, min, max)), 3 * i)
  return table(name, type, n, a.buffer, min, max)
}
export const identity = () => stack(generate('Identity', 2))
export const pixels = (t: Table) => new Float32Array(t.data)
export const little = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1
export function endian(bytes: Uint8Array) {
  requireValue(bytes.byteLength % 4 === 0)
  const a = new Uint8Array(bytes)
  if (!little) for (let i = 0; i < a.length; i += 4) a.subarray(i, i + 4).reverse()
  return a
}
