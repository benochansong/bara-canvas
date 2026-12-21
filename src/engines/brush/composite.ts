import { separate, lum, type RGB } from '../blend/math'
import { rgb, type Ink, type Settings } from './settings'
export const accumulate = (previous: number, dab: number) => previous + (1 - previous) * dab
export function paint(s: Settings, ink: Ink, locked: boolean, mask: boolean) {
  const bytes = rgb(ink.hex),
    color: RGB = [bytes[0] / 255, bytes[1] / 255, bytes[2] / 255]
  const mix = separate[s.mode]!,
    gray = lum(color),
    cap = (s.opacity * ink.alpha) / 10000
  return (
    dst: Uint8ClampedArray,
    src: Uint8ClampedArray,
    i: number,
    weight: number,
    source: RGB = color,
  ) => {
    const a = weight * cap
    if (!a) return false
    if (mask) {
      const v = src[i]! / 255
      dst[i] = Math.round(255 * (v + (mix(v, gray) - v) * a))
      return dst[i] !== src[i]
    }
    const b = src[i + 3]! / 255
    if (locked && !b) return false
    const output = locked ? b : a + b * (1 - a)
    const alpha = Math.round(255 * output)
    if (!alpha) return false
    dst[i + 3] = alpha
    let changed = alpha !== src[i + 3]
    for (let k = 0; k < 3; k++) {
      const v = src[i + k]! / 255,
        c = source[k]!
      const blended = mix(v, c)
      // Blend only where source and backdrop overlap. Store straight RGB.
      const result = locked
        ? v + (blended - v) * a
        : (a * ((1 - b) * c + b * blended) + (1 - a) * b * v) / output
      dst[i + k] = Math.round(result * 255)
      if (dst[i + k] !== src[i + k]) changed = true
    }
    return changed
  }
}
