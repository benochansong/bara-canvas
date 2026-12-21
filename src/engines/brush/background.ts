import type { Point, Bounds, Size } from '../../core/types/geometry'
import type { Pixels } from '../magnetic/edges'
import { sampleBox, sampleColor } from '../color/sample'
import { describe, type RGBA } from '../color/space'
import { matcher } from '../wand/match'
import { defaults } from '../wand/settings'
import { scanline } from '../wand/fill'
import type { Drawing } from './drawing'
import { rgb, type Ink } from './settings'
type Reader = (b: Bounds) => Pixels
type Tip = { sample: (x: number, y: number) => number }
export type Gate = (
  p: Point,
  b: Bounds,
  tip: Tip,
) => Generator<void, ((x: number, y: number) => number) | undefined>
export const rgba = (v: Ink): RGBA => [...rgb(v.hex), Math.round(v.alpha * 2.55)]
function distance(s: Drawing, c: RGBA, t: number) {
  const v = t * 2.55
  return matcher([describe(c)], {
    ...defaults,
    metric: s.metric,
    tolerance: v,
    alphaTolerance: v,
    de76: t,
  })
}
export function matches(s: Drawing, c: RGBA, ink: Ink) {
  if (!c[3]) return false
  const color = rgba(ink)
  if (s.exact) return color.every((n, i) => c[i] === n)
  const fn = distance(s, color, s.tolerance)
  return fn.matches(fn.test(...c))
}
export function protection(s: Drawing, fg: Ink) {
  const guard = distance(s, rgba(fg), s.guard)
  return (r: number, g: number, b: number, a: number) =>
    a && s.protect && guard.matches(guard.test(r, g, b, a)) ? s.amount / 100 : 0
}
export function background(doc: Size, s: Drawing, fg: Ink, bg: Ink, read: Reader): Gate {
  const protect = protection(s, fg)
  let once: RGBA | undefined
  return function* (p, b, tip) {
    if (p.x < 0 || p.y < 0 || p.x >= doc.width || p.y >= doc.height) return
    const seed =
      s.sampling === 'drSwatch'
        ? rgba(bg)
        : (once ?? sampleColor(read(sampleBox(doc, p, s.sample)), 'cwWeighted'))
    if (s.sampling === 'drOnce') once = seed
    if (!seed[3]) return
    const match = distance(s, seed, s.tolerance)
    const x = Math.floor(b.x),
      y = Math.floor(b.y),
      w = Math.ceil(b.x + b.width) - x,
      h = Math.ceil(b.y + b.height) - y
    const values = new Uint8Array(w * h)
    const flags = s.limit === 'drConnected' ? new Uint8Array(values.length) : undefined
    const edge = s.limit === 'drEdges'
    // Read bounded strips with a halo so local edge detection has no strip seams.
    for (let top = 0; top < h; top += 32) {
      const end = Math.min(h, top + 32),
        start = edge ? Math.max(0, top - 1) : top
      const { data } = read({
        x,
        y: y + start,
        width: w,
        height: Math.min(h, end + Number(edge)) - start,
      })
      for (let j = top; j < end; j++)
        for (let i = 0; i < w; i++) {
          const k = 4 * ((j - start) * w + i),
            a = data[k + 3]!
          if (!a || !tip.sample(i + x + 0.5 - p.x, j + y + 0.5 - p.y)) continue
          const r = data[k]!,
            g = data[k + 1]!,
            blue = data[k + 2]!
          const d = match.test(r, g, blue, a)
          if (!match.matches(d)) continue
          let v = 1 - protect(r, g, blue, a)
          if (!v) continue
          if (edge) {
            let gradient = 0
            const delta = (q: number) =>
              Math.max(
                Math.abs(a - data[q + 3]!),
                Math.abs(r - data[q]!),
                Math.abs(g - data[q + 1]!),
                Math.abs(blue - data[q + 2]!),
              )
            if (i) gradient = Math.max(gradient, delta(k - 4))
            if (i < w - 1) gradient = Math.max(gradient, delta(k + 4))
            if (j) gradient = Math.max(gradient, delta(k - w * 4))
            if (j < h - 1) gradient = Math.max(gradient, delta(k + w * 4))
            const contrast = Math.min(1, gradient / 64)
            const limit = s.tolerance * (s.metric === 'cw76' ? 1 : 2.55)
            v *= 1 - contrast * Math.min(1, (d / Math.max(1, limit)) * 2)
          }
          values[j * w + i] = Math.round(v * 255)
          if (flags) flags[j * w + i] = 1
        }
      yield
    }
    if (flags) scanline(flags, w, false, (Math.floor(p.y) - y) * w + Math.floor(p.x) - x)
    return (u, v) => {
      if (u < x || v < y || u >= x + w || v >= y + h) return 0
      const i = (v - y) * w + u - x
      return flags && flags[i] !== 255 ? 0 : values[i]! / 255
    }
  }
}
