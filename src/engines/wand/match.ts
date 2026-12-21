import { luminance } from '../magnetic/edges'
import { de00, de76, lab, rgbDistance, type Sample } from '../color/space'
import { effective, tolerance, type Settings } from './settings'
export function matcher(samples: Sample[], o: Settings) {
  const m = effective(o),
    t = tolerance(o)
  const test = (r: number, g: number, b: number, a: number) => {
    if (o.alpha === 'cwClear') return a === 0 ? 0 : Infinity
    if (o.alpha === 'cwOpaque') return a === 255 ? 0 : Infinity
    if (o.alpha === 'cwSemi') return a >= o.minimum && a <= o.maximum ? 0 : Infinity
    let best = Infinity
    for (const s of samples) {
      const alpha = Math.abs(a - s.rgba[3])
      if (m === 'cwAlpha') {
        best = Math.min(best, alpha)
        continue
      }
      if (o.alpha === 'cwInclude' && alpha * o.alphaWeight > o.alphaTolerance) continue
      if (!a || !s.rgba[3]) {
        if (!a && !s.rgba[3]) return 0
        continue
      }
      const diff =
        m === 'mgLight'
          ? Math.abs(luminance(r, g, b) - s.y)
          : m === 'cw76'
            ? de76(s.lab, lab(r, g, b))
            : m === 'cw00'
              ? de00(s.lab, lab(r, g, b))
              : rgbDistance(s.rgba, r, g, b, m)
      best = Math.min(diff, best)
      if (!best) break
    }
    return best
  }
  const matches = (d: number) =>
    Number.isFinite(d) && (d <= t + 1e-10 || (t === 255 && m === 'cwEuclidean'))
  return { test, matches }
}
