import { clamp, coords, color, hue, type Color } from '../math'
import { fromHex } from '../text'
import { falloff } from '../../../engines/range/membership'
import { nearest } from './cluster'
import { warm } from './engine'
import type { Sample, Settings } from './settings'
export const views = [
  'Original',
  'Highlight',
  'Isolate',
  'Dim',
  'Grayscale',
  'Coverage',
  'Distance',
  'Clusters',
  'Shadows',
  'Midtones',
  'Highlights',
  'Low saturation',
  'High saturation',
  'Temperature',
  'Selection',
] as const
export const mapping = {
  view: 'Original' as (typeof views)[number],
  tolerance: 0.06,
  softness: 0.02,
  opacity: 0.7,
  tint: '#00d0ff',
  split: 0,
}
export type Mapping = typeof mapping
export type Target = { selected: Color[]; all: Color[]; map: Mapping }
export function locate(
  block: Sample,
  width: number,
  o: Settings,
  { selected, all, map: m }: Target,
  preview = false,
) {
  const data = block.data,
    mask = new Uint8Array(data.length / 4)
  if (preview && m.view === 'Original') return mask
  const clusters = m.view === 'Clusters' && preview
  const centers = (clusters ? all : selected).map((c) => coords(c, 'oklab'))
  const tint = fromHex(m.tint).v.map((x) => 255 * x),
    view = m.view
  const composite = ['White', 'Black', 'Custom'].includes(o.alpha)
  const ground = fromHex(
    o.alpha === 'White' ? '#fff' : o.alpha === 'Black' ? '#000' : o.background,
  ).v
  for (let j = 0, i = 0; i < data.length; i += 4, j++) {
    const alpha = data[i + 3]! / 255,
      area = (block.coverage?.[j] ?? 255) / 255
    const factor = area * (composite ? 1 : o.alpha === 'Weighted' ? alpha : Number(alpha > 0))
    const r = data[i]!,
      g = data[i + 1]!,
      b = data[i + 2]!
    const c = color([r / 255, g / 255, b / 255])
    if (composite)
      for (const k of [0, 1, 2] as const)
        c.v[k] = Math.round(255 * (alpha * c.v[k] + (1 - alpha) * ground[k])) / 255
    const v = coords(c, 'oklab'),
      [L, A, B] = v,
      C = Math.hypot(A, B)
    const { index, best } = nearest(v, centers),
      d = Math.sqrt(best)
    const saturation = o.measure === 'HSV' ? coords(c, 'hsv')[1] / 100 : C / 0.32
    const w =
      view === 'Shadows'
        ? Number(L < o.shadows)
        : view === 'Midtones'
          ? Number(L >= o.shadows && L < o.highlights)
          : view === 'Highlights'
            ? Number(L >= o.highlights)
            : view === 'Low saturation'
              ? Number(saturation < 0.25)
              : view === 'High saturation'
                ? Number(saturation >= 0.65)
                : centers.length
                  ? falloff(d, m.tolerance, m.tolerance + m.softness)
                  : 0
    const strength = clamp(w * factor)
    mask[j] = Math.round(strength * 255)
    if (!preview || view === 'Original' || j % width < m.split * width) continue
    const gray = 0.2126 * r + 0.7152 * g + 0.0722 * b
    let mix = m.opacity,
      output = tint,
      a = alpha
    if (view === 'Coverage' || view === 'Distance' || view === 'Selection') {
      const q =
        255 * (view === 'Coverage' ? strength : view === 'Selection' ? area : factor * clamp(1 - d))
      output = [q, q, q]
      a = 1
      mix = 1
    } else if (view === 'Isolate') {
      mix = 0
      a = strength
    } else if (view === 'Dim' || view === 'Grayscale') {
      mix *= 1 - strength
      output = view === 'Dim' ? [0, 0, 0] : [gray, gray, gray]
    } else if (view === 'Temperature') {
      output =
        C < 0.023
          ? [gray, gray, gray]
          : warm(hue((Math.atan2(B, A) * 180) / Math.PI))
            ? [255, 130, 24]
            : [50, 157, 255]
      mix *= factor
    } else if (clusters && all[index]) {
      output = all[index]!.v.map((x) => 255 * x)
      mix *= factor
    } else mix *= strength
    for (let k = 0; k < 3; k++) data[i + k] = data[i + k]! * (1 - mix) + mix * output[k]!
    data[i + 3] = 255 * a
  }
  return mask
}
