import { type Grade, effects, basic } from '../grade/model'
import { colorTransform } from '../grade/pipeline'
import { analyze, settings, transfer } from '../grade/matching'
import { difference, criteria } from '../theme/replace'
import { type V, unit, coords, read } from '../math'
import {
  type Table,
  type Stack,
  type Step,
  generate,
  point,
  requireValue,
  pixels,
  fork,
  meta,
} from './model'
import { combine, transform, blend } from './sample'
export function prepare(grade: Grade) {
  const clean = structuredClone(grade),
    excluded: string[] = []
  for (const s of clean.stack) {
    if (!s.enabled || !s.opacity) continue
    for (const i of [13, 14])
      if (s.primary[i] && !s.off.includes(basic[i]!)) {
        excluded.push(basic[i]!)
        s.primary[i] = 0
      }
    s.film.amount.forEach((v, i) => {
      if (i >= 7 && v) {
        excluded.push(effects[i]!)
        s.film.amount[i] = 0
      }
    })
    s.secondary = s.secondary.filter((o) => {
      const spatial = o.windows.length || o.q.blur || o.q.denoise || o.q.feather || o.q.expand
      if (o.enabled && spatial) excluded.push(o.name + ' · Window / Matte')
      return !spatial
    })
  }
  return { clean, excluded: [...new Set(excluded)] }
}
export function bake(g: Grade, n: number, omit = false) {
  const { clean, excluded } = prepare(g)
  requireValue(omit || !excluded.length, 'Spatial')
  return {
    ...generate(g.name, n, colorTransform(clean)),
    source: 'Color Studio',
    notes: excluded.join(', ').slice(0, 2048),
  }
}
export function combineStacks(a: Stack, b: Stack, n: number, w: number, mode: Step['mode']) {
  const f = transform(a),
    g = transform(b)
  return generate('Blend', n, (v) => combine(f(v), g(v), w, mode))
}
export function reference(
  data: Uint8ClampedArray,
  ref: Uint8ClampedArray,
  method: ReturnType<typeof settings>['method'],
  n: number,
) {
  const a = analyze(data),
    b = analyze(ref)
  return generate('Reference · ' + method, n, transfer({ ...settings(a, b), method }))
}
export const selection = criteria.filter((x) => x !== 'Exact')
export type Edit = {
  from: V
  to: V
  method: (typeof selection)[number]
  radius: number
  feather: number
  strength: number
  neutral: boolean
  hue: number
  sat: number
  light: number
  target: boolean
}
export function edit(t: Table, o: Edit) {
  requireValue(t.type === '3D')
  const a = pixels(t).slice()
  for (let i = 0; i < a.length; i += 3) {
    const v = point(i / 3, t.size, t.type, t.min, t.max),
      c = { v, a: 1 }
    const d = difference(c, { v: o.from, a: 1 }, o.method)
    const k = d <= o.radius ? (o.feather ? unit((o.radius - d) / (o.radius * o.feather)) : 1) : 0
    if (!k) continue
    const before: V = [a[i]!, a[i + 1]!, a[i + 2]!]
    const [l, ch, h] = coords({ v: before, a: 1 }, 'oklch')
    const w = k * k * (3 - 2 * k) * o.strength * (o.neutral ? unit(coords(c, 'oklch')[1] * 25) : 1)
    const after = o.target ? o.to : read('oklch', [l + o.light, ch * (1 + o.sat), h + o.hue]).v
    a.set(blend(before, after, w), i)
  }
  return meta.parse(fork(t, { data: a.buffer }))
}
export function change(t: Table, i: number, v: V) {
  const a = pixels(t).slice()
  a.set(v, 3 * i)
  return meta.parse(fork(t, { data: a.buffer }))
}
export type Raster = { width: number; height: number; data: Uint8ClampedArray }
export function estimate(a: Raster, b: Raster, n: number) {
  requireValue(
    a.width === b.width &&
      a.height === b.height &&
      a.data.length === b.data.length &&
      n >= 2 &&
      n <= 65 &&
      Number.isInteger(n),
  )
  const side = Math.min(17, n),
    bins = new Float64Array(side ** 3 * 5)
  let samples = 0
  const bin = (v: V) => {
    const [r, g, b] = v.map((x) => Math.round(x * (side - 1)))
    return 5 * (r! + side * (g! + side * b!))
  }
  for (let i = 0; i < a.data.length; i += 4) {
    if (!a.data[i + 3] || !b.data[i + 3]) continue
    samples++
    const p = bin([a.data[i]! / 255, a.data[i + 1]! / 255, a.data[i + 2]! / 255])
    for (let j = 0; j < 3; j++) {
      const d = (b.data[i + j]! - a.data[i + j]!) / 255
      bins[p + j] = bins[p + j]! + d
      bins[p + 3] = bins[p + 3]! + d * d
    }
    bins[p + 4] = bins[p + 4]! + 1
  }
  requireValue(samples)
  let variance = 0,
    observed = 0
  for (let i = 0; i < bins.length; i += 5) {
    const m = bins[i + 4]!
    if (m) {
      observed++
      variance += bins[i + 3]! - (bins[i]! ** 2 + bins[i + 1]! ** 2 + bins[i + 2]! ** 2) / m
    }
  }
  const lut = generate('Estimated', n, (v) => {
    const [r, g, b] = v.map((x) => Math.round(x * (side - 1))) as V
    const d: V = [0, 0, 0]
    let total = 0.05
    for (let z = Math.max(0, b - 1); z <= Math.min(side - 1, b + 1); z++)
      for (let y = Math.max(0, g - 1); y <= Math.min(side - 1, g + 1); y++)
        for (let x = Math.max(0, r - 1); x <= Math.min(side - 1, r + 1); x++) {
          const p = 5 * (x + side * (y + side * z)),
            m = bins[p + 4]!
          if (!m) continue
          const w = Math.exp(
            -2 *
              ((v[0] * (side - 1) - x) ** 2 +
                (v[1] * (side - 1) - y) ** 2 +
                (v[2] * (side - 1) - z) ** 2),
          )
          total += w
          for (let i = 0; i < 3; i++) d[i] = d[i]! + (w * bins[p + i]!) / m
        }
    return v.map((x, i) => x + d[i]! / total) as V
  })
  return { lut, samples, observed, uncertainty: Math.sqrt(Math.max(0, variance / (3 * samples))) }
}
