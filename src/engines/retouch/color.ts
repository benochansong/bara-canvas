import { linear, encode, luminance } from '../healing/model'
import { separate } from '../blend/math'
import { rgb } from '../brush/settings'
import { polar, arc } from '../color/polar'
import { falloff } from '../range/membership'
import { amount, type Adjustment } from './model'

// Interpolate in float before the single final byte quantization.
const curve = Float32Array.from({ length: 16385 }, (_, i) => encode(i / 16384))
const stops = Float32Array.from({ length: 8193 }, (_, i) => 2 ** (i / 1024 - 4))
function interpolate(lut: Float32Array, x: number) {
  const i = x | 0
  return lut[i]! + (x - i) * (lut[i + 1]! - lut[i]!)
}
export function transfer(v: number) {
  return v <= 0 ? 0 : v >= 1 ? 255 : interpolate(curve, v * 16384)
}
export function tone(s: Adjustment, t: number) {
  const c = s.center / 100,
    w = s.width / 100
  switch (s.range) {
    case 'rtShadows':
      return falloff(t, c - w * 0.8, c + w * 0.1)
    case 'rtHighlights':
      return 1 - falloff(t, c - w * 0.1, c + w * 0.8)
    case 'rtMidtones':
      return falloff(Math.abs(t - c), 0, w)
    case 'rtAll':
      return 1
  }
}
const brightness = (r: number, g: number, b: number) =>
  encode(luminance(linear[r]!, linear[g]!, linear[b]!)) / 255
function reference(hex: string) {
  const [r, g, b] = rgb(hex)
  return {
    h: polar(r, g, b).h,
    c: (Math.max(r, g, b) - Math.min(r, g, b)) / 255,
    y: brightness(r, g, b),
  }
}
// Color Range geometry. Explicit swatches replace the warm starting band.
export function protection(s: Adjustment) {
  const points = (s.samples.length ? s.samples : ['#c5886a', '#724634', '#eab599']).map(reference)
  return (r: number, g: number, b: number) => {
    const h = polar(r, g, b).h,
      c = (Math.max(r, g, b) - Math.min(r, g, b)) / 255,
      y = brightness(r, g, b)
    let weight = 0
    for (const p of points) {
      const d = h === null || p.h === null ? (h === p.h ? 0 : 1) : arc(h, p.h) / s.hueRange
      weight = Math.max(
        weight,
        falloff(
          Math.max(
            d,
            (100 * Math.abs(p.c - c)) / s.chromaRange,
            (100 * Math.abs(p.y - y)) / s.lumaRange,
          ),
          0.16,
          1,
        ),
      )
    }
    return (weight * s.skinStrength) / 100
  }
}

export function gain(s: Adjustment, y: number, peak: number, ev: number) {
  const f = ev >= 4 ? 16 : ev <= -4 ? 1 / 16 : interpolate(stops, 4096 + 1024 * ev)
  if (!s.protect || !s.protection) return f
  // A rational shoulder and toe keep the endpoints ordered at fixed EV.
  const safe =
    ev >= 0
      ? s.highlights
        ? f / (1 + (f - 1) * peak)
        : f
      : s.shadows
        ? 1 / (1 + ((1 / f - 1) * y) / (y + 0.055))
        : f
  return f + ((safe - f) * s.protection) / 100
}

// Preserve straight alpha. Read all channels before writing so the tile compositor
// can use the same buffer for input and output.
export function operator(s: Adjustment, opacity = 1, gray = false, overlay = false) {
  const guard = s.skin ? protection(s) : undefined
  const sponge = s.tool === 'rtSponge',
    increase = s.mode === 'rtSaturate',
    sign = s.tool === 'rtBurn' ? -1 : 1
  const dose = (amount(s) * opacity) / 100
  const soft = overlay ? separate.overlay! : separate.softLight!
  return (out: Uint8ClampedArray, src: Uint8ClampedArray, i: number, coverage: number) => {
    if (!src[i + 3] || !coverage || !dose) return false
    const R = src[i]!,
      G = src[i + 1]!,
      B = src[i + 2]!
    const r = linear[R]!,
      g = linear[G]!,
      b = linear[B]!
    const hi = Math.max(r, g, b),
      lo = Math.min(r, g, b),
      y = luminance(r, g, b)
    let k = dose * coverage
    if (guard) k *= 1 - guard(R, G, B)
    if (!k) return false
    let scale: number,
      offset = 0
    if (sponge) {
      if (hi === lo) return false
      // Maximum chroma on this ray inside the linear RGB cube.
      const center = s.preserve ? y : (hi + lo) / 2
      if (increase) {
        const c = Math.max((hi - center) / (1 - center), (center - lo) / center)
        if (c >= s.limit / 100) return false
        if (s.vibrance) k *= 1 - (s.vivid / 100) * (1 - (1 - c) ** 2)
        if (s.saturated) k *= falloff(c, 0.7, 1)
        scale = Math.min(1 + k, s.limit / (100 * c))
      } else scale = 1 - k
      offset = center * (1 - scale)
    } else {
      const t = transfer(y) / 255
      k *= tone(s, t)
      if (s.texture && s.protect) k *= 1 - ((0.5 * s.protection) / 100) * falloff(t, 0, 0.18)
      if (!k) return false
      if (gray) {
        const f = gain(s, y, hi, sign * k)
        const neutral = 0.5 + (0.5 * (f - 1)) / Math.max(1, f)
        out[i] = 255 * soft(R / 255, neutral)
        out[i + 1] = 255 * soft(G / 255, neutral)
        out[i + 2] = 255 * soft(B / 255, neutral)
        return R !== out[i] || G !== out[i + 1] || B !== out[i + 2]
      }
      scale = gain(s, y, s.hue ? hi : y, sign * k)
      if (s.chroma) {
        // Change only the neutral component while retaining channel differences.
        offset = Math.min(1 - hi, Math.max(-lo, (scale - 1) * y))
        scale = 1
      } else if (s.gamut && s.hue && hi * scale > 1) {
        scale = 1 / hi
      }
    }
    out[i] = transfer(r * scale + offset)
    out[i + 1] = transfer(g * scale + offset)
    out[i + 2] = transfer(b * scale + offset)
    return R !== out[i] || G !== out[i + 1] || B !== out[i + 2]
  }
}
