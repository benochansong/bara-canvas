import type { Features } from './edges'
import { clamp } from './edges'
import type { views } from './settings'
export type View = (typeof views)[number]
export function visualize(t: Features, view: View, color: string) {
  const pixels = new Uint8ClampedArray(t.magnitude.length * 4)
  const rgb = parseInt(color.slice(1), 16)
  for (let i = 0; i < t.magnitude.length; i++) {
    const j = i * 4,
      d = t.direction[i]!
    pixels[j + 3] = 255
    if (view === 'mgOverlay') {
      pixels[j] = rgb >>> 16
      pixels[j + 1] = (rgb >>> 8) & 255
      pixels[j + 2] = rgb & 255
      pixels[j + 3] = t.ridge[i] ? 255 * clamp(t.score[i]! * 2.5) : 0
    } else if (view === 'mgOrientation') {
      for (let k = 0; k < 3; k++)
        pixels[j + k] =
          128 * (1 + Math.cos(2 * d + (k * 2 * Math.PI) / 3)) * clamp(3 * t.magnitude[i]!)
    } else {
      const v =
        view === 'mgLight'
          ? t.luma[i]!
          : view === 'mgCanny'
            ? t.canny[i]!
            : view === 'mgScore'
              ? t.score[i]!
              : view === 'mgColor'
                ? t.color[i]!
                : view === 'mgAlpha'
                  ? t.alpha[i]!
                  : view === 'mgSobel'
                    ? t.light[i]!
                    : t.magnitude[i]!
      pixels[j] = pixels[j + 1] = pixels[j + 2] = 255 * v
    }
  }
  return pixels
}
