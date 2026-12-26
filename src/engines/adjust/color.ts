import { transform as lutTransform } from '../../core/chroma/lut/sample'
import { colorTransform, exposureTable } from '../../core/chroma/grade/pipeline'
import { compile as replacement } from '../../core/chroma/theme/replace'
import { mapPixel } from '../../core/chroma/gradient/curve'
import { jitter } from '../../core/chroma/gradient/render'
import { noise, setLum, lum, unit, type RGB } from '../blend/math'
import { polar, arc, rgb, wrap } from '../color/polar'
import { linear, fromHex } from '../color/space'
import { encode, luminance } from '../healing/model'
import type { Adjustment, Band, Stop } from './model'
import { clamp, interpolate, levels } from './curves'

export type Transform = (r: number, g: number, b: number, x: number, y: number) => RGB
export const luma = (r: number, g: number, b: number) =>
  r === g && g === b ? r : luminance(r, g, b)
export const smooth = (v: number) => unit(v) ** 2 * (3 - 2 * unit(v))
export function membership(h: number, p: Band) {
  const d = wrap(h - p.center + 180) - 180
  const gap = Math.abs(d) - (d < 0 ? p.left : p.right)
  return gap <= 0 ? 1 : 1 - smooth(gap / Math.max(0.001, d < 0 ? p.softLeft : p.softRight))
}
const family = (h: number, i: number) => smooth(1 - arc(h, i * 60) / 60)
const adjust = (v: number, t: number) => v + ((t > 0 ? 100 - v : v) * clamp(t, -100, 100)) / 100
function tint(h: number, s: number, l: number): RGB {
  const [r, g, b] = rgb(h, clamp(s, 0, 100), clamp(l, 0, 100), true)
  return [r, g, b]
}
export function gradient(stops: Stop[], physical: boolean) {
  const colors = stops.map((p) =>
    fromHex(p.color)
      .slice(0, 3)
      .map((n) => (physical ? linear(n) : n)),
  )
  return (value: number): RGB => {
    let i = 0
    while (i < colors.length - 2 && value > stops[i + 1]!.x) i++
    const s = stops[i]!,
      mid = s.mid / 100
    const u = unit((value - s.x) / (stops[i + 1]!.x - s.x)),
      t = u < mid ? (0.5 * u) / mid : 0.5 + (0.5 * (u - mid)) / (1 - mid)
    return colors[i]!.map((a, k) => {
      const v = a + (colors[i + 1]![k]! - a) * t
      return physical ? encode(v) : v
    }) as RGB
  }
}
const preserve = (original: RGB, result: RGB, keep: boolean): RGB =>
  keep
    ? (setLum(result.map((v) => v / 255) as RGB, lum(original) / 255).map((v) => v * 255) as RGB)
    : (result.map((v) => clamp(v)) as RGB)
type Curve = (v: number) => number
const tables = new Map<string, Float32Array>()
function lut(key: string, create: () => Curve) {
  const hit = tables.get(key)
  if (hit) return hit
  const fn = create()
  const table = Float32Array.from({ length: 256 }, (_, i) => clamp(fn(i)))
  if (tables.size >= 192) tables.delete(tables.keys().next().value!)
  tables.set(key, table)
  return table
}
export function lookup(a: Adjustment) {
  let fn: Curve
  switch (a.kind) {
    case 'grade': {
      const lut = exposureTable(a)
      return lut ? [lut, lut, lut] : undefined
    }
    case 'levels':
      return a.channels
        .slice(1)
        .map((ch) =>
          lut(
            'l' + JSON.stringify([ch, a.channels[0]]),
            () => (v) => levels(levels(v, ch), a.channels[0]!),
          ),
        )
    case 'curves':
      return a.channels.slice(1).map((ch) =>
        lut('c' + JSON.stringify([ch, a.channels[0]]), () => {
          const master = interpolate(a.channels[0]!),
            component = interpolate(ch)
          return (v) => master(component(v))
        }),
      )
    case 'invert':
      fn = (v) => 255 - v
      break
    case 'posterize':
      fn = (v) => (255 * Math.round((v / 255) * (a.steps - 1))) / (a.steps - 1)
      break
    case 'exposure':
      fn = (v) => encode(unit(linear(v) * 2 ** a.ev + a.offset) ** (1 / a.gamma))
      break
    case 'brightnessContrast': {
      const k = a.contrast >= 0 ? 1 / (1 - 0.009 * a.contrast) : 1 + a.contrast / 100
      fn = (v) => 127.5 + (v + a.brightness - 127.5) * k
      break
    }
    default:
      return
  }
  const t = lut(JSON.stringify(a), () => fn)
  return [t, t, t]
}
export function compile(a: Adjustment): Transform {
  const table = lookup(a)
  if (table) return (r, g, b) => [table[0]![r]!, table[1]![g]!, table[2]![b]!]
  switch (a.kind) {
    case 'threshold':
      return (r, g, b) => {
        const v = luma(r, g, b) >= a.cut ? 255 : 0
        return [v, v, v]
      }
    case 'lut': {
      const fn = lutTransform(a)
      return (r, g, b) => fn([r / 255, g / 255, b / 255]).map((x) => x * 255) as RGB
    }
    case 'grade': {
      const fn = colorTransform(a)
      return (r, g, b) => fn([r / 255, g / 255, b / 255]).map((n) => 255 * n) as RGB
    }
    case 'colorReplace':
      return replacement(a)
    case 'gradientMap': {
      if (a.chromaGradient) {
        const g = a.chromaGradient,
          f = mapPixel(g)
        return (r, gc, b, x, y) =>
          f([r / 255, gc / 255, b / 255]).map((v, i) => clamp(255 * v + jitter(g, x, y, i))) as RGB
      }
      const map = gradient(a.stops, a.linear)
      return (r, g, b, x, y) => {
        const value = luma(r, g, b) / 255
        const c = map((a.reverse ? 1 - value : value) * 100)
        if (a.dither) {
          const jitter = noise(x, y, 314159) - 0.5
          for (let i = 0; i < 3; i++) c[i] = clamp(c[i]! + jitter)
        }
        return c
      }
    }
    case 'channelMixer':
      return (r, g, b) => {
        const c = a.rows.map((v) =>
          clamp((v.red * r + v.green * g + v.blue * b + v.constant * 255) / 100),
        ) as RGB
        return a.mono ? [c[0], c[0], c[0]] : c
      }
    case 'photoFilter': {
      const ink = fromHex(a.color)
      return (r, g, b) => {
        const c: RGB = [r, g, b]
        return preserve(
          c,
          c.map((v, i) => v + ((ink[i]! - v) * a.density) / 100) as RGB,
          a.preserve,
        )
      }
    }
    case 'colorBalance':
      return (r, g, b) => {
        const y = luma(r, g, b) / 255
        const weights = [(1 - y) ** 2, 2 * y * (1 - y), y * y]
        const gain = (key: 'red' | 'green' | 'blue') =>
          a.bands.reduce((s, p, i) => s + p[key] * weights[i]!, 0) * 1.275
        return preserve(
          [r, g, b],
          [r + gain('red'), g + gain('green'), b + gain('blue')],
          a.preserve,
        )
      }
    case 'vibrance':
      return (r, g, b) => {
        const { h, sl, l } = polar(r, g, b)
        if (h === null) return [r, g, b]
        const skin = smooth(1 - arc(h, 29) / 43) * smooth(sl / 15) * smooth((100 - sl) / 28)
        const amount = a.vibrance * (1 - sl / 100) * (1 - (a.skin / 100) * skin) * smooth(sl / 8)
        return tint(h, adjust(adjust(sl, amount), a.saturation), l)
      }
    case 'hueSaturation':
      return (r, g, b) => {
        const { h, sl, l } = polar(r, g, b)
        const master = a.bands[0]!
        let { hue, saturation, lightness } = master
        if (a.colorize) return tint(wrap(hue), Math.max(0, saturation), adjust(l, lightness))
        if (h !== null)
          for (let i = 1; i < 7; i++) {
            const p = a.bands[i]!,
              w = membership(h, p) * smooth(sl / 8)
            hue += w * p.hue
            saturation += w * p.saturation
            lightness += w * p.lightness
          }
        return tint(
          wrap((h ?? 0) + hue),
          h === null ? 0 : adjust(sl, saturation),
          adjust(l, lightness),
        )
      }
    case 'blackWhite':
      return (r, g, b) => {
        const { h, sl } = polar(r, g, b)
        const offset = h === null ? 0 : a.weights.reduce((s, w, i) => s + w * family(h, i), 0)
        const v = clamp(luma(r, g, b) + offset * sl * 0.0255)
        return a.tint ? tint(a.hue, a.saturation, v / 2.55) : [v, v, v]
      }
    case 'selectiveColor':
      return (r, g, b) => {
        const { h, sl } = polar(r, g, b),
          y = luma(r, g, b) / 255
        const white = smooth((y - 0.5) * 2),
          black = smooth((0.5 - y) * 2)
        const c: RGB = [r, g, b]
        for (let i = 0; i < 9; i++) {
          const p = a.bands[i]!
          if (!(p.cyan || p.magenta || p.yellow || p.black)) continue
          const w =
            i === 6
              ? white
              : i === 7
                ? 1 - white - black
                : i === 8
                  ? black
                  : h === null
                    ? 0
                    : (family(h, i) * sl) / 100
          const ink = [p.cyan, p.magenta, p.yellow]
          for (let j = 0; j < 3; j++) {
            const delta = (ink[j]! + p.black) / 100
            const original = j === 0 ? r : j === 1 ? g : b
            const scale = a.relative ? (delta < 0 ? 255 - original : original) : 255
            c[j] = c[j]! - w * delta * scale
          }
        }
        return c.map((v) => clamp(v)) as RGB
      }
    default:
      throw Error('unsupportedFeature')
  }
}
