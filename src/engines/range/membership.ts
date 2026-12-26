import { bin } from './analysis'
import { arc, polar, relative, wrap, type Polar } from '../color/polar'
import { lab, de00, de76, rgbDistance, type RGBA, type Lab } from '../color/space'
import { luminance } from '../magnetic/edges'
import {
  enabled,
  hasHue,
  hasSat,
  hasTone,
  requires,
  type Options,
  type Band,
  type Swatch,
} from './settings'
import type { Size } from '../../core/types/geometry'

export function falloff(
  d: number,
  a: number,
  b: number,
  curve: Options['curve'] = 'crSmooth',
  power = 2,
) {
  if (d <= a) return 1
  if (d >= b) return 0
  const t = (d - a) / (b - a)
  if (curve === 'crHard') return 1
  if (curve === 'crLinear') return 1 - t
  if (curve === 'crPower') return (1 - t) ** power
  if (curve === 'crGaussian') return (Math.exp(-4 * t * t) - Math.exp(-4)) / (1 - Math.exp(-4))
  return 1 - t * t * (3 - 2 * t)
}
export function band(
  v: number,
  [a, b, left, right]: Band,
  c: Options['curve'] = 'crSmooth',
  power = 2,
  soft = 1,
) {
  return v < a
    ? falloff(a - v, 0, left * soft, c, power)
    : v > b
      ? falloff(v - b, 0, right * soft, c, power)
      : 1
}
export function hue(h: number | null, o: Options) {
  if (h === null) return Number(o.neutrals)
  if (o.width === 360) return 1
  const d = wrap(h - o.angle + o.width / 2)
  if (d < o.width || (!o.width && !d)) return 1
  return Math.max(
    o.left ? falloff(360 - d, 0, o.left, o.curve, o.power) : 0,
    o.right ? falloff(d - o.width, 0, o.right, o.curve, o.power) : 0,
  )
}
export const merge = (include: number, exclude: number) => include * (1 - exclude)
export type Color = { rgba: RGBA; lab: Lab; polar: Polar; luma: number; relative: number }
export function color(rgba: RGBA): Color {
  const [r, g, b] = rgba
  return {
    rgba,
    lab: lab(r, g, b),
    polar: polar(r, g, b),
    luma: luminance(r, g, b),
    relative: relative(r, g, b),
  }
}
export function light(c: Color, o: Options) {
  switch (o.luma) {
    case 'crRelative':
      return c.relative * 255
    case 'crLight':
      return (c.lab[0] * 255) / 100
    case 'crHslL':
      return (c.polar.l * 255) / 100
    case 'crHsvV':
      return (c.polar.v * 255) / 100
    default:
      return c.luma
  }
}
export const maximum = (o: Options) =>
  o.fuzz *
  (o.space === 'cwOK'
    ? 0.5
    : o.space === 'cw76' || o.space === 'crLab'
      ? 0.5
      : o.space === 'cw00'
        ? 0.35
        : 1.275)
export function distance(c: Color, p: Color, o: Options) {
  const [r, g, b] = c.rgba,
    [x, y, z] = o.weights
  switch (o.space) {
    case 'cw76':
      return de76(c.lab, p.lab)
    case 'cw00':
      return de00(c.lab, p.lab)
    case 'crLab': {
      const dc = Math.hypot(c.lab[1], c.lab[2]) - Math.hypot(p.lab[1], p.lab[2])
      const dh2 = Math.max(0, (c.lab[1] - p.lab[1]) ** 2 + (c.lab[2] - p.lab[2]) ** 2 - dc * dc)
      return Math.sqrt(x * (c.lab[0] - p.lab[0]) ** 2 + y * dc ** 2 + z * dh2)
    }
    case 'crWeighted':
      return Math.sqrt(
        (x * (r - p.rgba[0]) ** 2 + y * (g - p.rgba[1]) ** 2 + z * (b - p.rgba[2]) ** 2) /
          (x + y + z),
      )
    case 'crHSV':
    case 'crHSL': {
      const a = c.polar,
        k = p.polar,
        hsl = o.space === 'crHSL',
        s = hsl ? 'sl' : 's',
        v = hsl ? 'l' : 'v'
      const dh = a.h === null || k.h === null ? 0 : (arc(a.h, k.h) * Math.min(a[s], k[s])) / 180
      return 2.55 * Math.sqrt((dh * dh + (a[s] - k[s]) ** 2 + (a[v] - k[v]) ** 2) / 3)
    }
    default:
      return rgbDistance(p.rgba, r, g, b, o.space)
  }
}
export const radius = (o: Options, doc: Size) =>
  o.pixels ? o.range : (Math.hypot(doc.width, doc.height) * o.range) / 100
export function spatial(o: Options, r: number, s: Swatch, x: number, y: number) {
  if (!o.localized) return 1
  const d = Math.sqrt((s.x - x) ** 2 + (s.y - y) ** 2)
  if (!r) return Number(!d)
  if (d > r) return 0
  return falloff(d, r * (1 - o.distance / 100), r, o.spatial)
}
export function filter(o: Options, c: Color, a: number) {
  const m = o.mode
  if (o.limit && (m !== 'crAlpha' || o.limit.channel === 'crOpacity')) {
    const v = bin(c, o.limit.channel)
    if (v < o.limit.lo || v > o.limit.hi) return 0
  }
  if (m === 'crAlpha') return band(a, o.alpha, o.curve, o.power)
  if (!a) return 0
  const p = c.polar
  let f = hasHue(m) ? hue(p.h, o) : 1
  if (hasSat(m)) f *= band(o.hsl ? p.sl : p.s, o.sat, o.curve, o.power)
  if (hasTone(m))
    f *= band(
      Math.max(0, Math.min(255, Math.round(light(c, o) * 1e8) / 1e8)),
      o.tone,
      o.curve,
      o.power,
      ['crHighlights', 'crShadows', 'crMidtones'].includes(m) ? o.fuzz / 40 : 1,
    )
  return f
}
export function classifier(o: Options, samples: Swatch[], doc: Size) {
  const list =
    o.mode === 'crAlpha' || (!o.restrict && !requires(o.mode)) ? [] : samples.filter(enabled)
  const use = list.some((v) => !v.exclude) || requires(o.mode)
  const r = radius(o, doc),
    outer = maximum(o),
    inner = (outer * o.inner) / 100
  function prepare(c: Color, a: number, d: Float64Array, weights = new Float64Array(list.length)) {
    const f = filter(o, c, a)
    let pos = use ? 0 : 1,
      neg = 0
    for (let j = 0; j < list.length; j++) {
      const s = list[j]!,
        v = s.weight * falloff(d[j]!, inner, outer, o.curve, o.power)
      weights[j] = v
      if (s.exclude) neg = Math.max(neg, v)
      else pos = Math.max(pos, v)
    }
    return { base: f, match: f * merge(pos, neg), weights }
  }
  function score(p: ReturnType<typeof prepare>, x: number, y: number) {
    if (!o.localized || !list.length || !p.base) return p.match
    let pos = use ? 0 : 1,
      neg = 0
    for (let j = 0; j < list.length; j++) {
      if (!p.weights[j]) continue
      const s = list[j]!,
        v = p.weights[j]! * spatial(o, r, s, x, y)
      if (s.exclude) neg = Math.max(neg, v)
      else pos = Math.max(pos, v)
    }
    return p.base * merge(pos, neg)
  }
  return { list, prepare, score }
}
