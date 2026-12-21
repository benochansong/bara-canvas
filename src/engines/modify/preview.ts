import { at, type Mask } from '../selection/mask'
import type { View } from './settings'
import type { Pixels } from '../magnetic/edges'
const added = [66, 230, 164],
  removed = [255, 99, 122],
  same = [255, 255, 255],
  dark = [23, 26, 32]
export const difference = (old: number, next: number, edge: boolean) =>
  next > old ? added : next < old ? removed : edge ? same : dark
export function boundary(m: Mask, x: number, y: number, cut: number) {
  return (
    at(m, x, y) >= cut &&
    (at(m, x - 1, y) < cut ||
      at(m, x + 1, y) < cut ||
      at(m, x, y - 1) < cut ||
      at(m, x, y + 1) < cut)
  )
}
export function pixel(
  data: Uint8ClampedArray,
  i: number,
  src: Pixels,
  scale: number,
  x: number,
  y: number,
  view: View,
  cut: number,
  old?: Mask,
  m?: Mask,
  guide?: Mask,
) {
  const u = Math.min(src.width - 1, Math.floor(x / scale)),
    v = Math.min(src.height - 1, Math.floor(y / scale)),
    a = src.data,
    j = (v * src.width + u) * 4
  const value = m ? at(m, x, y) : 255
  if (view === 'moDifference' || view === 'moBoundary') {
    const edge = !!m && boundary(m, x, y, cut)
    data.set(
      view === 'moDifference'
        ? difference(old ? at(old, x, y) : 0, value, edge)
        : edge
          ? same
          : dark,
      i,
    )
    data[i + 3] = 255
    return
  }
  if (view === 'moBW' || view === 'moTrimap') {
    data[i] = data[i + 1] = data[i + 2] = view === 'moTrimap' && guide ? at(guide, x, y) : value
    data[i + 3] = 255
    return
  }
  const red = view === 'moRed' || view === 'moOriginal',
    matte = view === 'moWhiteBg' || view === 'moBlackBg'
  const alpha = (a[j + 3]! / 255) * (matte || view === 'moTransparent' ? value / 255 : 1)
  const tint = red ? 0.58 * (1 - value / 255) : 0
  for (let k = 0; k < 3; k++) {
    const rgb = a[j + k]!
    data[i + k] = matte
      ? rgb * alpha + (view === 'moWhiteBg' ? 255 : 0) * (1 - alpha)
      : rgb * (1 - tint) + tint * (k === 0 ? 255 : 38)
  }
  data[i + 3] = matte ? 255 : 255 * (alpha + (1 - alpha) * tint)
}
