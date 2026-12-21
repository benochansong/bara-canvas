import type { BlendMode } from '../../core/layer/blend'
import { evaluator, type Blending, type CoverageView } from './settings'
export type RGB = [number, number, number]
type Fn = (b: number, s: number) => number
export const unit = (x: number) => (x > 1 ? 1 : x > 0 ? x : 0)
const byte = (x: number) => Math.round(unit(x) * 255)
const burn: Fn = (b, s) => (b === 1 ? 1 : s === 0 ? 0 : Math.max(0, 1 - (1 - b) / s))
const dodge: Fn = (b, s) => (b === 0 ? 0 : s === 1 ? 1 : Math.min(1, b / (1 - s)))
const vivid: Fn = (b, s) => (s < 0.5 ? burn(b, 2 * s) : dodge(b, 2 * s - 1))
const hard: Fn = (b, s) => (s <= 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s))
const soft: Fn = (b, s) =>
  s <= 0.5
    ? b - (1 - 2 * s) * b * (1 - b)
    : b + (2 * s - 1) * ((b <= 0.25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b)) - b)
const source: Fn = (_, s) => s
export const separate: Partial<Record<BlendMode, Fn>> = {
  normal: source,
  dissolve: source,
  darken: Math.min,
  multiply: (b, s) => b * s,
  colorBurn: burn,
  linearBurn: (b, s) => Math.max(0, b + s - 1),
  lighten: Math.max,
  screen: (b, s) => b + s - b * s,
  colorDodge: dodge,
  linearDodge: (b, s) => Math.min(1, b + s),
  overlay: (b, s) => hard(s, b),
  softLight: soft,
  hardLight: hard,
  vividLight: vivid,
  linearLight: (b, s) => unit(b + 2 * s - 1),
  pinLight: (b, s) => (s < 0.5 ? Math.min(b, 2 * s) : Math.max(b, 2 * s - 1)),
  hardMix: (b, s) => (vivid(b, s) < 0.5 ? 0 : 1),
  difference: (b, s) => Math.abs(b - s),
  exclusion: (b, s) => b + s - 2 * b * s,
  subtract: (b, s) => Math.max(0, b - s),
  divide: (b, s) => (s === 0 ? 1 : Math.min(1, b / s)),
}
export const lum = ([r, g, b]: RGB) => 0.3 * r + 0.59 * g + 0.11 * b
export const sat = ([r, g, b]: RGB) => Math.max(r, g, b) - Math.min(r, g, b)
export function setSat(c: RGB, s: number): RGB {
  const min = Math.min(...c),
    span = sat(c)
  return span === 0 ? [0, 0, 0] : (c.map((x) => ((x - min) * s) / span) as RGB)
}
export function clipColor(c: RGB): RGB {
  const l = lum(c),
    lo = Math.min(...c),
    hi = Math.max(...c)
  const k = lo < 0 && l > lo ? l / (l - lo) : hi > 1 && hi > l ? (1 - l) / (hi - l) : 1
  return c.map((x) => unit(l + (x - l) * k)) as RGB
}
export function setLum(c: RGB, l: number): RGB {
  const d = l - lum(c)
  return clipColor([c[0] + d, c[1] + d, c[2] + d])
}
function together(mode: BlendMode, b: RGB, s: RGB): RGB {
  switch (mode) {
    case 'darkerColor':
    case 'lighterColor': {
      const delta = s[0] + s[1] + s[2] - (b[0] + b[1] + b[2])
      return (mode === 'darkerColor' ? -delta : delta) > 1e-12 ? s : b
    }
    case 'hue':
      return setLum(setSat(s, sat(b)), lum(b))
    case 'saturation':
      return setLum(setSat(b, sat(s)), lum(b))
    case 'color':
      return setLum(s, lum(b))
    case 'luminosity':
      return setLum(b, lum(s))
    default:
      throw Error('unsupportedFeature')
  }
}
export function blend(mode: BlendMode, b: RGB, s: RGB): RGB {
  const f = separate[mode]
  return f ? [f(b[0], s[0]), f(b[1], s[1]), f(b[2], s[2])] : together(mode, b, s)
}
// The scalar is stable across redraws, device scales and tile origins.
export function noise(x: number, y: number, seed: number) {
  let q = seed ^ Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77)
  q = Math.imul(q ^ (q >>> 16), 0x7feb352d)
  q = Math.imul(q ^ (q >>> 15), 0x846ca68b)
  return ((q ^ (q >>> 16)) >>> 0) / 4294967296
}
export interface PixelPlan {
  mode: BlendMode
  opacity: number
  settings?: Blending
  seed: number
  view?: CoverageView
}
export type Mapping = { a: number; b: number; c: number; d: number; e: number; f: number }
export const origin = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }
export function compositePixels(
  dst: Uint8ClampedArray,
  src: Uint8ClampedArray,
  width: number,
  p: PixelPlan,
  m: Mapping = origin,
  condition = src,
) {
  if (
    src.length !== dst.length ||
    condition.length !== src.length ||
    !width ||
    src.length % (width * 4) ||
    !Number.isFinite(p.opacity)
  )
    throw Error('canvasError')
  const top = evaluator(p.settings, 'thisLayer'),
    below = evaluator(p.settings, 'underlying')
  const mask = p.settings?.rgb,
    fn = separate[p.mode],
    dissolve = p.mode === 'dissolve'
  if (mask && !mask.some(Boolean) && !p.view) return
  const cb: RGB = [0, 0, 0],
    cs: RGB = [0, 0, 0]
  for (let i = 0; i < dst.length; i += 4) {
    const sa = src[i + 3]! / 255,
      ba = dst[i + 3]! / 255
    if (!p.view && !sa) continue
    const a = top ? top(condition[i]!, condition[i + 1]!, condition[i + 2]!) : 1
    const b = below && ba ? 1 - ba + ba * below(dst[i]!, dst[i + 1]!, dst[i + 2]!) : 1
    if (p.view) {
      const value = byte(p.view === 'sourceCoverage' ? a : p.view === 'backCoverage' ? b : a * b)
      dst[i] = dst[i + 1] = dst[i + 2] = value
      dst[i + 3] = 255
      continue
    }
    let alpha = unit(sa * p.opacity * a * b)
    if (!alpha) continue
    if (dissolve) {
      const x = ((i / 4) % width) + 0.5,
        y = Math.floor(i / 4 / width) + 0.5
      if (
        noise(Math.floor(m.a * x + m.c * y + m.e), Math.floor(m.b * x + m.d * y + m.f), p.seed) >=
        alpha
      )
        continue
      alpha = 1
    }
    const ao = alpha + (1 - alpha) * ba
    if (!fn)
      for (let k = 0; k < 3; k++) {
        cb[k] = dst[i + k]! / 255
        cs[k] = src[i + k]! / 255
      }
    const mixed = fn ? undefined : together(p.mode, cb, cs)
    for (let k = 0; k < 3; k++) {
      const j = i + k
      if (mask && !mask[k]) {
        if (!ba) dst[j] = 0
        continue
      }
      const s = src[j]! / 255,
        d = dst[j]! / 255
      const value = fn ? fn(d, s) : mixed![k]!
      dst[j] = byte((alpha * ((1 - ba) * s + ba * value) + (1 - alpha) * ba * d) / ao)
    }
    dst[i + 3] = byte(ao)
  }
}
