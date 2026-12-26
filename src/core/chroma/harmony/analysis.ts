import {
  clamp,
  color,
  coords,
  decode,
  encode,
  inside,
  luminance,
  map,
  mapped,
  mul,
  read,
  type Color,
  type V,
} from '../math'
import { distance } from '../mix'
import { fromHex, hex } from '../text'
import { angular, update, type Harmony, type Handle, type visions } from './model'
import { output, protect } from './rules'
export type Vision = (typeof visions)[number]
// Machado, Oliveira & Fernandes 2009. Severity 100, linear sRGB.
const matrices: Record<'protan' | 'deutan' | 'tritan', [V, V, V]> = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
}
export function simulate(c: Color, m: Vision) {
  if (m === 'normal') return c
  const l = luminance(c)
  const v =
    m === 'gray' || m === 'muted'
      ? map(c.v, (x) => l + (decode(x) - l) * (m === 'gray' ? 0 : 0.35))
      : mul(matrices[m], map(c.v, decode))
  return color(
    map(v, (x) => encode(clamp(x))),
    c.a,
  )
}
const paper = fromHex('#fff')
export function over(f: Color, b: Color) {
  const a = f.a + b.a * (1 - f.a)
  return color(f.v.map((x, i) => (a ? (x * f.a + b.v[i]! * b.a * (1 - f.a)) / a : 0)) as V, a)
}
export function ratio(f: Color, b: Color, ground = paper) {
  if (ground.a !== 1) throw Error('opaque')
  const bottom = over(b, ground),
    a = luminance(over(f, bottom)),
    z = luminance(bottom)
  return (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05)
}
export const passes = (r: number) => [4.5, 3, 7, 4.5, 3].map((n) => r >= n)
// Target the same RGBA8 output used by CSS hex and palette PNG.
export const screen = (s: Harmony, c: Handle) => fromHex(hex(output(s, c), true))
export function analyze(s: Harmony, m: Vision, ground = paper) {
  const all = s.colors.map((c) => simulate(screen(s, c), m))
  return all.flatMap((a, i) =>
    all.slice(i + 1).map((b, k) => {
      const [, ca, ha] = coords(a, 'oklch'),
        [, cb, hb] = coords(b, 'oklch')
      return {
        i,
        j: k + i + 1,
        rgb: distance(a, b, 'rgb'),
        cie76: distance(a, b, '76'),
        de: distance(a, b),
        ok: distance(a, b, 'ok'),
        luma: Math.abs(luminance(a) - luminance(b)),
        hue: ca < 1e-6 || cb < 1e-6 ? null : Math.abs(angular(ha, hb)),
        chroma: Math.abs(ca - cb),
        contrast: ratio(a, b, ground),
      }
    }),
  )
}
export function suggest(
  s: Harmony,
  fg: Handle,
  bg: Handle,
  target: number,
  side: 'foreground' | 'background' | 'both',
  ground = paper,
  keep = false,
) {
  const options = (c: Handle, enabled: boolean) => {
    const [l, k, h] = coords(c.color, 'oklch')
    const results = [{ c, v: screen(s, c), cost: 0 }]
    if (!enabled || c.locks.some((k) => k === 'full' || k === 'light')) return results
    const seen = new Set([hex(results[0]!.v, true)])
    for (let i = 0; i <= 100; i++) {
      if (i / 100 === l) continue
      const trial = read('oklch', [i / 100, k, h], c.color.a)
      if (keep && !inside(trial, s.space)) continue
      const item = protect(s, c, mapped(trial, 'reduce', s.space))
      if (keep && Math.abs(coords(item.color, 'oklch')[1] - k) > 0.00001) continue
      const v = screen(s, item),
        id = hex(v, true)
      if (seen.has(id)) continue
      seen.add(id)
      results.push({ c: item, v, cost: distance(c.color, item.color, 'ok') })
    }
    return results
  }
  const front = options(fg, side !== 'background'),
    back = options(bg, side !== 'foreground')
  let best = 0
  const found = []
  for (const x of front)
    for (const y of back) {
      const r = ratio(x.v, y.v, ground)
      best = Math.max(best, r)
      if (r >= target && x.cost + y.cost > 0) found.push({ x, y, r, cost: x.cost + y.cost })
    }
  return {
    best,
    choices: found
      .sort((a, b) => a.cost - b.cost)
      .slice(0, 4)
      .map(({ x, y, r }) => ({
        a: x.v,
        b: y.v,
        r,
        s: update(s, {
          modified: true,
          colors: s.colors.map((c) => (c === fg ? x.c : c === bg ? y.c : c)),
        }),
      })),
  }
}
