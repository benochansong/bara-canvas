import type { Result } from './engine'
import type { View } from './settings'
export type Target = 'crTarget' | 'crOutside' | 'crSelection' | 'crNegative'
export const compare = (v: View) => v === 'crSplit' || v === 'crHorizontal' || v === 'crSide'
export function render(v: Result, mode: View, target: Target) {
  const { rgba, mask, match, influence, spill } = v.preview!
  const c = document.createElement('canvas')
  c.width = v.mask.width
  c.height = v.mask.height
  const g = c.getContext('2d')!,
    p = g.createImageData(c.width, c.height),
    out = p.data
  for (let i = 0; i < mask.length; i++) {
    const j = i * 4,
      m = mask[i]!,
      a = m / 255
    let alpha = rgba[j + 3]!
    if (mode === 'crImage') {
      out[j] = rgba[j]!
      out[j + 1] = rgba[j + 1]!
      out[j + 2] = rgba[j + 2]!
    } else if (mode === 'crMask' || mode === 'crSpill') {
      const k = mode === 'crMask' ? 0.62 * (1 - a) : (spill?.[i] ?? 0) / 255
      out[j] = rgba[j]! * (1 - k) + 255 * k
      out[j + 1] = rgba[j + 1]! * (1 - k) + 40 * k
      out[j + 2] = rgba[j + 2]! * (1 - k) + 68 * k
      alpha = Math.max(alpha, k * 255)
    } else if (mode === 'crWhite' || mode === 'crBlack') {
      const w = (a * alpha) / 255,
        bg = mode === 'crWhite' ? 255 * (1 - w) : 0
      for (let k = 0; k < 3; k++) out[j + k] = rgba[j + k]! * w + bg
      alpha = 255
    } else if (
      mode === 'crTransparent' ||
      (compare(mode) && (target === 'crOutside' || target === 'crTarget'))
    ) {
      for (let k = 0; k < 3; k++) out[j + k] = rgba[j + k]!
      alpha *= compare(mode) && target === 'crOutside' ? 1 - a : a
    } else {
      const value =
        mode === 'crMatch'
          ? match[i]!
          : mode === 'crInfluence'
            ? influence[i]!
            : mode === 'crNegative' || (compare(mode) && target === 'crNegative')
              ? 255 - m
              : m
      out[j] = out[j + 1] = out[j + 2] = value
      alpha = 255
    }
    out[j + 3] = alpha
  }
  g.putImageData(p, 0, 0)
  return c
}
