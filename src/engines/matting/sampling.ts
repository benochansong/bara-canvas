import { linear } from '../color/space'
import { unit, normal, search, type Trimap, type Features, type Input } from './features'
import type { Config } from './settings'
export const light = Float32Array.from({ length: 256 }, (_, i) => linear(i))
export const gamma = (v: number) =>
  Math.round(255 * unit(v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055))
export function projection(d: Uint8ClampedArray, i: number, f: number, b: number) {
  let dot = 0,
    norm = 0,
    e = 0
  for (let c = 0; c < 3; c++) {
    const base = light[d[b * 4 + c]!]!,
      v = light[d[i * 4 + c]!]! - base,
      t = light[d[f * 4 + c]!]! - base
    dot += v * t
    norm += t * t
    e += v * v
  }
  const a = unit(dot / (norm + 1e-9)),
    err = Math.max(0, e + a * (a * norm - 2 * dot))
  return { a, err, norm }
}
type Sample = { idx: number; penalty: number; weight: number }
export function matcher(p: Input, s: Config, t: Trimap, g: Features) {
  const {
    src: { width: w, height: h, data: d },
  } = p
  const max = search(s),
    cap = Math.min(
      8,
      (s.quality === 'mtFast' ? 1 : s.quality === 'mtBalanced' ? 2 : 4) +
        Math.round(s.density / (s.quality === 'mtFast' ? 100 : 35)),
    )
  function candidates(i: number, front: boolean, dx: number, dy: number) {
    const table = front ? t.front : t.back,
      arr: Sample[] = [],
      x = i % w,
      y = (i / w) | 0
    function insert(j: number) {
      if (j < 0 || arr.some((a) => a.idx === j) || arr.length >= cap) return
      const u = (j % w) - x,
        v = ((j / w) | 0) - y,
        r = Math.sqrt(u * u + v * v)
      if (r > max || !d[4 * j + 3]) return
      const hint = (front ? p.fg : p.bg)[j] ? 1 : 0,
        along = Math.abs(u * dx + v * dy) / (r + 1),
        c = g.coherence[i]! / 255
      let diff = 0
      for (let k = 0; k < 3; k++) diff += Math.abs(d[4 * j + k]! - d[4 * i + k]!) / 765
      const weight = unit(d[j * 4 + 3]! / 255 + hint * 0.25)
      arr.push({
        idx: j,
        penalty:
          0.003 * (r / max) ** 2 +
          0.0005 * c * (1 - along) +
          0.00015 * diff +
          (0.0004 * g.fine[j]!) / 255 -
          0.0012 * hint +
          0.002 * (1 - weight),
        weight,
      })
    }
    insert(table[i]!)
    for (let k = 0; k < 16 && arr.length < cap; k++) {
      const step =
        k < 4
          ? 2
          : k < 8
            ? Math.max(3, Math.floor(s.length / 2))
            : k < 12
              ? s.length
              : Math.min(max, s.radius + 6)
      const u = x + Math.round([dy, -dy, dx, -dx][k % 4]! * step),
        v = y + Math.round([-dx, dx, dy, -dy][k % 4]! * step)
      if (u >= 0 && u < w && v >= 0 && v < h) insert(table[u + w * v]!)
    }
    return arr
  }
  return (i: number) => {
    const [dx, dy] = normal(g.angle[i]!),
      fs = candidates(i, true, dx, dy),
      bs = candidates(i, false, dx, dy)
    if (!fs.length || !bs.length) return
    let best = Infinity,
      alpha = 0,
      confidence = 0,
      front = -1,
      back = -1,
      n = 0,
      sum = 0,
      sum2 = 0
    const prior = p.prior[i]! / 255
    for (const f of fs)
      for (const b of bs) {
        const { norm, a, err } = projection(d, i, f.idx, b.idx)
        const sep = unit((Math.sqrt(norm) - 0.018) / 0.18)
        if (!sep) continue
        const score = err + f.penalty + b.penalty + 0.00065 * (a - prior) ** 2 + 0.0009 * (1 - sep)
        const support = sep / (1 + err * 340)
        n += support
        sum += a * support
        sum2 += a * a * support
        if (score >= best) continue
        best = score
        alpha = a
        front = f.idx
        back = b.idx
        confidence = support * f.weight * b.weight
      }
    if (!n) return
    const spread = Math.sqrt(Math.max(0, sum2 / n - (sum / n) ** 2))
    confidence *= unit(0.79 + 0.07 * Math.min(fs.length, bs.length)) / (1 + spread * 3)
    return { alpha, confidence, front, back }
  }
}
