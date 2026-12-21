import { morph } from './morph'
import { nearest } from './distance'
import type { Matte, MatteOptions } from './settings'
import type { Pixels } from '../magnetic/edges'
import { at, type Mask } from '../selection/mask'
const clip = (v: number) => Math.max(0, Math.min(255, v))
// The sampled Canvas surface contains straight sRGB, independently of GPU storage.
export function correct(
  src: Pixels,
  op: Matte,
  o: MatteOptions,
  selection?: Mask,
  premultiplied = false,
) {
  const { width: w, height: h, data: a } = src
  if (w * h > 33554432) throw Error('tooLarge')
  const data = a.slice(),
    n = w * h,
    defringe = op === 'moDefringe'
  const solid = new Uint8Array(n)
  for (let i = 0; i < n; i++) if (a[4 * i + 3]! >= o.foreground) solid[i] = 255
  const core = morph(solid, w, o.width, false, 'moDisk', 'moZero')
  const white = op === 'moWhite' ? 255 : 0
  let changed = 0,
    missing = 0,
    skipped = 0
  nearest(
    w,
    h,
    (i) => !!core[i],
    (i, d, j) => {
      const k = i * 4,
        alpha = a[k + 3]!
      if (!alpha || alpha < o.minimum || core[i] || (!defringe && alpha === 255)) return
      const weight = o.onlySelection ? (selection ? at(selection, i % w, (i / w) | 0) / 255 : 0) : 1
      if (!weight || !o.strength) return
      if (j < 0 || d > o.sample ** 2) {
        missing++
        return
      }
      if (o.edge && d > (2 * o.width + 0.5) ** 2) return
      const f = alpha / 255,
        g = a[4 * j + 3]! / 255
      let original = 0,
        error = 0
      for (let c = 0; c < 3; c++) {
        const observed = clip(a[k + c]! / (premultiplied ? f : 1))
        const ref = clip(a[4 * j + c]! / (premultiplied ? g : 1))
        original += (observed - ref) ** 2
        error += (observed - (f * ref + (1 - f) * white)) ** 2
      }
      // Require positive evidence for a known matte, not just partial coverage.
      if (!defringe && (error + 9 >= original || error > 3 * 35 ** 2)) {
        skipped++
        return
      }
      const amount = (weight * o.strength) / 100
      const opacity = defringe && !o.alpha ? Math.max(f, f + (g - f) * amount) : f
      let diff = false
      for (let c = 0; c < 3; c++) {
        const observed = clip(a[k + c]! / (premultiplied ? f : 1))
        const target = defringe
          ? clip(a[4 * j + c]! / (premultiplied ? g : 1))
          : clip((observed - (1 - f) * white) / f)
        data[k + c] = Math.round(
          (observed + (target - observed) * amount) * (premultiplied ? opacity : 1),
        )
        if (data[k + c] !== a[k + c]) diff = true
      }
      data[k + 3] = Math.round(opacity * 255)
      if (diff || data[k + 3] !== alpha) changed++
    },
  )
  return { width: w, height: h, data, changed, missing, skipped }
}
