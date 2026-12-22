import { relative, polar, arc } from '../color/polar'
import { falloff, band } from '../range/membership'
import { interpolate } from '../adjust/curves'
import type { Shape, Settings, Op } from './model'
export const clamp = (v: number) => Math.max(0, Math.min(1, v))
export const transfer = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)
export function luminance(
  r: number,
  g: number,
  b: number,
  method: Settings['method'] = 'perceptual',
  a = 255,
) {
  switch (method) {
    case 'red':
      return r / 255
    case 'green':
      return g / 255
    case 'blue':
      return b / 255
    case 'alpha':
      return a / 255
    case 'relative':
      return relative(r, g, b)
    case 'lightness':
      return (Math.max(r, g, b) + Math.min(r, g, b)) / 510
    case 'average':
      return (r + g + b) / 765
    case 'luma':
      return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    default:
      return r === g && g === b ? r / 255 : clamp(transfer(relative(r, g, b)))
  }
}
export function combine(a: number, b: number, op: Op) {
  switch (op) {
    case 'replace':
      return b
    case 'add':
      return Math.max(a, b)
    case 'subtract':
      return Math.min(a, 1 - b)
    case 'intersect':
      return Math.min(a, b)
    case 'multiply':
      return a * b
    case 'screen':
      return 1 - (1 - a) * (1 - b)
    case 'difference':
      return Math.abs(a - b)
  }
}
export const zone = (v: number, i: number, width = 1) =>
  Math.max(0, 1 - Math.abs(v * 10 - i) / width)
export function range(x: number, low: number, high: number, lower: number, upper: number) {
  const a = Math.min(low, high),
    b = Math.max(low, high)
  if (x >= a - 1e-5 && x <= b + 1e-5) return 1
  return x < a ? falloff(a - x, 0, lower) : falloff(x - b, 0, upper)
}
export function evaluate(v: Shape): (l: number) => number {
  const k = v.level
  switch (v.type) {
    case 'highlights':
      return (x) => x ** k
    case 'shadows':
      return (x) => (1 - x) ** k
    case 'midtones':
      return (x) => {
        const p =
          v.center === 0.5
            ? x
            : x < v.center
              ? x / (2 * v.center)
              : 1 - (1 - x) / (2 * (1 - v.center))
        return (4 * p * (1 - p)) ** k
      }
    case 'zone': {
      const selected = new Set(v.zones)
      return (x) => {
        let sum = 0,
          active = 0
        for (let i = 0; i <= 10; i++) {
          const y = zone(x, i, v.zoneWidth)
          sum += y
          if (selected.has(i)) active += y
        }
        return sum ? active / sum : +selected.has(Math.round(x * 10))
      }
    }
    case 'range':
      return (x) => {
        let y = range(x * 255, v.low, v.high, v.lower, v.upper)
        for (const p of v.samples)
          y = combine(
            y,
            range(x * 255, p.low, p.high, p.lower, p.upper),
            p.exclude ? 'subtract' : 'add',
          )
        return y
      }
    case 'curve': {
      const read = interpolate(v.points)
      return (x) => read(x * 255) / 255
    }
  }
}
export function evaluator(v: Settings) {
  const a = evaluate(v),
    b = v.extra && evaluate(v.extra)
  return (l: number) => {
    let n = a(l)
    if (b) {
      const y = b(l)
      n = combine(n, v.negative ? 1 - y : y, v.op)
    }
    n = clamp((n * 255 - v.black) / (v.white - v.black)) ** (1 / v.gamma)
    n = clamp((n - 0.5) * v.contrast + 0.5)
    return (v.invert ? 1 - n : n) * v.density
  }
}
export function lut(v: Settings, size = 256) {
  const f = evaluator(v)
  return Float64Array.from({ length: size }, (_, i) => f(i / (size - 1)))
}
export const rgb = (s: string) =>
  [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as [number, number, number]
export function chroma(v: Settings) {
  const [R, G, B] = rgb(v.tint)
  return (r: number, g: number, b: number) => {
    const soft = v.soft,
      t = v.tolerance
    if (v.color === 'similarity')
      return falloff(Math.hypot(r - R, g - G, b - B) / Math.sqrt(3), t, t + soft)
    if (v.color === 'rgb')
      return Math.min(...[r, g, b].map((n, i) => band(n, [v.rgb[i]!, v.rgbEnd[i]!, soft, soft])))
    const p = polar(r, g, b)
    if (v.color === 'saturation') return band(p.s, [v.sat, v.satEnd, soft, soft])
    return p.h === null ? 0 : falloff(arc(v.hue, p.h), t, t + soft)
  }
}
export function protection(v: Settings, x: number, r: number, g: number, b: number) {
  const h = v.clip ? Math.max(r, g, b) : x * 255
  const s = v.noise ? Math.min(r, g, b) : x * 255
  return (
    (1 - v.protectHigh * falloff(v.highCut - h, 0, v.transition)) *
    (1 - v.protectLow * falloff(s - v.lowCut, 0, v.transition))
  )
}
