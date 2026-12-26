import { type Look, type Options, type Range, type ScopeSource } from './model'
import { rgb, roi, weight, type Tile } from './engine'
import { gamutMatrix, mark, signal } from './signal'
import { pixels, invert } from '../../../engines/selection/mask'
import { plan, step } from '../../../engines/modify/settings'
import { process } from '../../../engines/modify/pipeline'
export type MaskSpec = {
  look: Look
  range?: Range
  grow: number
  feather: number
  smooth: number
  inverse: boolean
  luma: boolean
}
export function maskBuilder(s: ScopeSource, o: Options, spec: MaskSpec) {
  const { width: w, height: h } = s,
    m = gamutMatrix(o),
    values = new Uint8Array(w * h)
  return {
    push({ data, y, coverage }: Tile) {
      for (let i = 0; i < data.length; i += 4) {
        const j = i / 4,
          k = y * w + j,
          x = j % w,
          a = data[i + 3]! / 255,
          t = weight(a, (coverage?.[j] ?? 255) / 255, o)
        if (!t || !roi(s.region, (x + 0.5) / w, (Math.floor(k / w) + 0.5) / h, h)) continue
        const r = signal(rgb(data, i), a, o, m)
        if (spec.look.overlay !== 'None' && !mark(r, x / Math.max(w - 1, 1), spec.look, spec.range))
          continue
        values[k] = Math.round(255 * t * (spec.luma ? r.channels.Y : 1))
      }
    },
    finish() {
      let mask = pixels(s, { x: 0, y: 0, width: w, height: h }, (x, y) => values[y * w + x]!)
      const steps = []
      if (spec.grow)
        steps.push(step(spec.grow > 0 ? 'moExpand' : 'moContract', { r: Math.abs(spec.grow) }))
      if (spec.smooth) steps.push(step('moSmooth', { r: spec.smooth }))
      if (spec.feather) steps.push(step('moFeather', { r: spec.feather }))
      if (steps.length && mask.count) mask = process(mask, plan(steps)).mask
      return spec.inverse ? invert(mask) : mask
    },
  }
}
