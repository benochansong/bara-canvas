import { shader, jitter } from '../../core/chroma/gradient/render'
import { lookup, spread } from '../../core/chroma/gradient/curve'
import { pathDistance } from '../../core/chroma/gradient/field'
import type { Fx, Gradient, Pattern } from './model'
import { noise, unit, type RGB } from '../blend/math'
import type { Bounds } from '../../core/types/geometry'
export const rgb = (s: string): RGB =>
  [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) as RGB
export const wrap = (x: number, w: number) => ((x % w) + w) % w
export type Sample = (x: number, y: number, out: RGB) => number
export type Space = { box: Bounds; page: Bounds; scale: number }
export function interval<T extends { at: number; mid: number }>(list: T[], x: number) {
  let i = 0
  while (i < list.length - 1 && list[i + 1]!.at <= x) i++
  const a = list[i]!,
    b = list[i + 1] ?? a
  const t = b.at === a.at ? 0 : unit((x - a.at) / (b.at - a.at)),
    k = a.mid / 100
  return { a, b, t: t < k ? (0.5 * t) / k : 0.5 + (0.5 * (t - k)) / (1 - k) }
}
export function gradientAt(g: Gradient) {
  const colors = g.colors.map((c) => ({ ...c, c: rgb(c.color) })).sort((a, b) => a.at - b.at),
    alpha = g.alpha.slice().sort((a, b) => a.at - b.at)
  return (v: number, out: RGB) => {
    const x = unit(v) * 100,
      { a, b, t } = interval(colors, x),
      q = interval(alpha, x)
    for (let i = 0; i < 3; i++) out[i] = a.c[i]! * (1 - t) + b.c[i]! * t
    return (q.a.opacity + (q.b.opacity - q.a.opacity) * q.t) / 100
  }
}
function dot(x: number, y: number, w: number) {
  return Math.hypot(wrap(x, w) - w / 2, wrap(y, w) - w / 2)
}
export function procedural(name: string, x: number, y: number) {
  const r = noise(x, y, 521),
    a = x % 16,
    b = y % 16,
    line = x % 8 === 0 || y % 8 === 0
  switch (name) {
    case 'Checkerboard':
      return a < 8 === b < 8 ? 232 : 125
    case 'Fine Grid':
      return line ? 155 : 230
    case 'Technical Grid':
      return !a || !b ? 205 : line ? 100 : 38
    case 'Blueprint Grid':
      return !a || !b ? 0xbcd5ec : line ? 0x4478a3 : 0x184775
    case 'Diagonal Lines':
      return (x + y) % 8 < 2 ? 46 : 209
    case 'Cross Hatch':
      return (x + y) % 8 === 0 || wrap(x - y, 8) === 0 ? 36 : 152
    case 'Halftone Dots':
      return dot(x, y, 8) < 2.6 ? 49 : 230
    case 'Hexagon':
      return a < 8
        ? b === 4 || b === 12
          ? 190
          : 39
        : wrap(Math.abs(b - 8), 8) === Math.round((16 - a) / 2) ||
            Math.round(Math.abs(b - 8)) === Math.round(8 - (16 - a) / 2)
          ? 190
          : 39
    case 'Carbon Fiber':
      return 24 + (a < 8 === b < 8 ? (x % 8) * 6 : (y % 8) * 3) + 5 * r
    case 'Fabric':
      return 110 + 25 * Math.sin((x * Math.PI) / 2) + 20 * Math.cos((y * Math.PI) / 2) + 12 * r
    case 'Paper Grain':
      return 204 + 45 * r
    case 'Brick':
      return b % 8 === 0 || (x + (b < 8 ? 8 : 0)) % 16 === 0 ? 0xd2c9b8 : 0x9b4a35
    case 'Concrete':
      return 100 + 45 * r + 35 * noise(x >> 2, y >> 2, 27)
    case 'Brushed Metal':
      return 90 + 64 * noise(0, y, 33) + 17 * r + 40 * Math.cos((x * Math.PI) / 32)
    case 'Hammered Metal':
      return 122 + 60 * Math.sin(dot(x, y, 8) * 0.9) + 24 * r
    case 'Fine Leather':
      return 67 + 75 * r + 20 * Math.cos(x + y)
    case 'Rough Leather':
      return 48 + 72 * noise(x >> 1, y >> 1, 9) + 45 * r
    case 'Sandstone':
      return 164 + 40 * r + 24 * Math.sin((y * Math.PI) / 8 + 0.7 * Math.cos((x * Math.PI) / 8))
    case 'Polished Stone':
      return (
        122 + 78 * Math.sin(((x + y) * Math.PI) / 16 + 3 * Math.sin((x * Math.PI) / 32)) + 20 * r
      )
    case 'Wood Grain':
      return 126 + 63 * Math.sin((y * Math.PI) / 4 + 2 * Math.sin((x * Math.PI) / 32)) + 24 * r
    case 'Diamond Plate':
      return Math.abs(a + b - 15) < 3 && Math.abs(a - b) < 9 ? 206 : 88
    case 'Geometric Lines':
      return a === b || a === 15 - b || b === 0 ? 198 : 57
    default:
      return r * 255
  }
}
const built = new Map<string, Uint8ClampedArray>()
export function pixels(p: Pattern) {
  if (typeof p !== 'string')
    return {
      ...p.pixels,
      data: Uint8ClampedArray.from(atob(p.pixels.rgba), (v) => v.charCodeAt(0)),
    }
  let data = built.get(p)
  if (!data) {
    data = new Uint8ClampedArray(64 * 64 * 4)
    for (let i = 0; i < 4096; i++) {
      const k = procedural(p, i % 64, i >> 6)
      data.set(k > 255 ? [k >> 16, (k >> 8) & 255, k & 255, 255] : [k, k, k, 255], 4 * i)
    }
    built.set(p, data)
  }
  return { width: 64, height: 64, data }
}
type PatternFx = Extract<Fx, { pattern: Pattern }>
export function patternSampler(e: PatternFx, { box, page, scale }: Space): Sample {
  const { data, width: w, height: h } = pixels(e.pattern),
    box0 = e.linked ? box : page
  const r = (e.angle * Math.PI) / 180,
    c = (Math.cos(r) * 100) / (scale * e.scale),
    s = (Math.sin(r) * 100) / (scale * e.scale)
  return (x, y, out) => {
    const dx = x - box0.x - e.x,
      dy = y - box0.y - e.y
    const u = wrap(dx * c - dy * s - 0.5, w),
      v = wrap(dx * s + dy * c - 0.5, h)
    const a = Math.floor(u),
      b = Math.floor(v),
      fx = u - a,
      fy = v - b
    out.fill(0)
    let alpha = 0
    for (let j = 0; j < 2; j++)
      for (let k = 0; k < 2; k++) {
        const i = 4 * (((b + j) % h) * w + ((a + k) % w))
        const weight = ((k ? fx : 1 - fx) * (j ? fy : 1 - fy) * data[i + 3]!) / 255
        alpha += weight
        for (let m = 0; m < 3; m++) out[m] = out[m]! + data[i + m]! * weight
      }
    if (alpha) for (let m = 0; m < 3; m++) out[m] = out[m]! / (255 * alpha)
    return alpha
  }
}
export function gradientSampler(
  e: Extract<Fx, { kind: string }>,
  { box, page, scale }: Space,
): Sample {
  const frame = e.linked ? box : page,
    lookup = gradientAt(e.gradient)
  if (e.chromaGradient) return advanced(e, frame)
  const r = (e.angle * Math.PI) / 180,
    c = Math.cos(r),
    s = Math.sin(r)
  const extent =
    (Math.max(1, Math.abs(c) * frame.width + Math.abs(s) * frame.height) * scale * e.scale) / 100
  return (x, y, out) => {
    const dx = x - frame.x - frame.width / 2 - e.x,
      dy = y - frame.y - frame.height / 2 - e.y
    const u = (dx * c - dy * s) / extent,
      v = (dx * s + dy * c) / extent
    const t =
      e.kind === 'linear'
        ? 0.5 + u
        : e.kind === 'angular'
          ? wrap(Math.atan2(v, u) / (Math.PI * 2), 1)
          : e.kind === 'radial'
            ? 2 * Math.hypot(u, v)
            : e.kind === 'diamond'
              ? 2 * (Math.abs(u) + Math.abs(v))
              : 2 * Math.abs(u)
    const a = lookup(e.reverse ? 1 - t : t, out)
    if (e.dither) {
      const d = (noise(Math.floor(x), Math.floor(y), 92) - 0.5) / 255
      for (let i = 0; i < 3; i++) out[i] = unit(out[i]! + d)
    }
    return a
  }
}
export function paint(e: Fx, space: Space): Sample {
  if (e.type === 'gradientOverlay' || (e.type === 'stroke' && e.fill === 'gradient'))
    return gradientSampler(e, space)
  if (e.type === 'patternOverlay' || (e.type === 'stroke' && e.fill === 'pattern'))
    return patternSampler(e, space)
  const c = rgb('color' in e ? e.color : '#ffffff')
  return (_, __, out) => {
    out[0] = c[0]
    out[1] = c[1]
    out[2] = c[2]
    return 1
  }
}
function advanced(e: Extract<Fx, { kind: string }>, frame: Bounds): Sample {
  const g = e.chromaGradient!,
    get = shader(g, frame),
    curve = lookup(g)
  const path =
    e.gradientAxis === 'Path' && e.gradientPath ? pathDistance(e.gradientPath) : undefined
  return (x, y, out) => {
    const t = path ? path({ x, y }).t : e.gradientAxis === 'Across' ? x : null
    const v = t === null ? null : spread(t, g)
    const c = t === null ? get(x - frame.x, y - frame.y) : v === null ? undefined : curve(v)
    if (!c) return 0
    for (let i = 0; i < 3; i++) out[i] = unit(c.v[i]! + jitter(g, x, y, i) / 255)
    return c.a
  }
}
