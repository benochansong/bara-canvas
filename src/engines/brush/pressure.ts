import { z } from 'zod'
export const bound = (n: number, min = 0, max = 1) =>
  Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min
export const presets = [
  'linear',
  'verySoft',
  'soft',
  'medium',
  'firm',
  'veryFirm',
  'sCurve',
  'custom',
] as const
export type Curve = (typeof presets)[number]
export type Knot = { x: number; y: number }
const ratio = z.number().min(0).max(1)
export const pressureSchema = z
  .strictObject({
    enabled: z.boolean(),
    low: ratio,
    high: ratio,
    sensitivity: z.number().min(25).max(400),
    noise: z.number().min(0).max(95),
    curve: z.enum(presets),
    points: z
      .array(z.strictObject({ x: ratio, y: ratio }))
      .min(2)
      .max(32),
  })
  .refine(
    (p) =>
      p.high - p.low >= 0.009999 &&
      p.points[0]?.x === 0 &&
      p.points.at(-1)!.x === 1 &&
      p.points.every(({ x, y }, i, a) => !i || (x - a[i - 1]!.x >= 0.009999 && y >= a[i - 1]!.y)),
  )
export type Pressure = z.infer<typeof pressureSchema>
export function formula(k: Curve, x: number) {
  switch (k) {
    case 'verySoft':
      return Math.sqrt(x)
    case 'soft':
      return x ** 0.75
    case 'medium':
      return x * (0.75 + 0.25 * x * (3 - 2 * x))
    case 'firm':
      return x ** 1.5
    case 'veryFirm':
      return x * x
    case 'sCurve':
      return x * x * (3 - 2 * x)
    default:
      return x
  }
}
export function knots(k: Curve): Knot[] {
  const n = k === 'linear' ? 2 : 8
  return Array.from({ length: n + 1 }, (_, i) => ({ x: i / n, y: formula(k, i / n) }))
}
export const standard: Pressure = {
  enabled: true,
  low: 0,
  high: 1,
  sensitivity: 100,
  noise: 0,
  curve: 'linear',
  points: knots('linear'),
}
export function normalize(v: number, low = 0, high = 1) {
  if (!Number.isFinite(v)) return 1
  return high - low >= 0.009999 ? bound((v - low) / (high - low)) : bound(v)
}
export function editPoint(list: Knot[], i: number, p?: Knot) {
  const a = list.slice()
  const left = a[i - 1],
    right = a[i + 1]
  if (!p) {
    if (left && right) a.splice(i, 1)
  } else if (i < 0) {
    if (
      a.length < 32 &&
      Number.isFinite(p.x) &&
      p.x > 0 &&
      p.x < 1 &&
      a.every((q) => Math.abs(q.x - p.x) >= 0.01)
    ) {
      const j = a.findIndex((q) => q.x > p.x)
      a.splice(j, 0, { x: p.x, y: bound(p.y, a[j - 1]!.y, a[j]!.y) })
    }
  } else if (a[i])
    a[i] = {
      x: left && right ? bound(p.x, left.x + 0.01, right.x - 0.01) : a[i]!.x,
      y: bound(p.y, left?.y ?? 0, right?.y ?? 1),
    }
  return a
}
// Piecewise monotone Hermite interpolation. Harmonic means limit slopes at joins.
function spline(a: Knot[]) {
  const slopes = a.slice(1).map((b, i) => (b.y - a[i]!.y) / (b.x - a[i]!.x))
  const m = a.map((_, i) => {
    const l = slopes[i - 1],
      r = slopes[i]
    if (l === undefined) return r!
    if (r === undefined) return l
    return l * r ? (2 * l * r) / (l + r) : 0
  })
  let j = 0
  return (x: number) => {
    while (j < a.length - 2 && x > a[j + 1]!.x) j++
    const l = a[j]!,
      r = a[j + 1]!,
      h = r.x - l.x,
      t = (x - l.x) / h,
      u = 1 - t
    return bound(
      l.y + (r.y - l.y) * t * t * (3 - 2 * t) + h * t * u * (u * m[j]! - t * m[j + 1]!),
      l.y,
      r.y,
    )
  }
}
const tables = new WeakMap<Pressure, Float32Array>()
export function lookup(p: Pressure) {
  let table = tables.get(p)
  if (!table) {
    const parsed = pressureSchema.safeParse(p),
      v = parsed.success ? parsed.data : standard
    const f = v.curve === 'custom' ? spline(v.points) : (x: number) => formula(v.curve, x)
    table = new Float32Array(1025)
    for (let i = 0; i <= 1024; i++) table[i] = f((i / 1024) ** (100 / v.sensitivity))
    tables.set(p, table)
  }
  return (x: number) => {
    const t = bound(x) * 1024,
      i = Math.min(1023, t | 0)
    return table[i]! + (table[i + 1]! - table[i]!) * (t - i)
  }
}
export function calibrate(sets: number[][]) {
  const rows = sets.map((s) =>
    s.filter((v) => Number.isFinite(v) && v >= 0 && v <= 1).sort((a, b) => a - b),
  )
  if (rows.length !== 3 || rows.some((a) => a.length < 12)) return
  const at = (i: number, q: number) => rows[i]![Math.round((rows[i]!.length - 1) * q)]!
  const low = at(0, 0.1),
    high = at(2, 0.9),
    mid = at(1, 0.5)
  if (high - low < 0.05 || !(at(0, 0.5) < mid && mid < at(2, 0.5))) return
  return { low: Math.floor(low * 100) / 100, high: Math.ceil(high * 100) / 100, mid }
}
