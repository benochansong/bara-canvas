import { features, trimap, unit, u8, normal, type Input } from './features'
import { matcher, gamma, light } from './sampling'
import type { Config } from './settings'
import type { gradients } from '../refine/analysis'
export function solve(input: Input, s: Config, texture?: ReturnType<typeof gradients>) {
  const { src, prior, protect, zone, focus } = input,
    { width: w, height: h, data: d } = src,
    n = prior.length
  const start = performance.now(),
    g = features(input, s, texture),
    built = performance.now(),
    t = trimap(input, s, g),
    classified = performance.now()
  const alpha = Float32Array.from(prior, (v) => v / 255),
    confidence = new Float32Array(n),
    match = matcher(input, s, t, g)
  const selectedF = new Int32Array(n).fill(-1),
    selectedB = new Int32Array(n).fill(-1)
  let missing = 0
  // Fast estimates on a half-resolution lattice, retaining the full grid for locks and final filtering.
  const fast = s.quality === 'mtFast'
  for (let i = 0; i < n; i++) {
    const label = t.labels[i]!
    if (label !== 128) {
      alpha[i] = label / 255
      confidence[i] = 1
      continue
    }
    if (protect[i] || (zone && !zone[i]) || (focus && !focus[i])) continue
    if (!d[i * 4 + 3]) {
      alpha[i] = 0
      continue
    }
    if (fast && ((i % w) % 2 || Math.floor(i / w) % 2) && !t.hair[i] && !input.unknown[i]) continue
    const v = match(i)
    if (!v) {
      missing++
      continue
    }
    selectedF[i] = v.front
    selectedB[i] = v.back
    const a = alpha[i]!,
      fine = t.hair[i]! / 255,
      delta = v.alpha - a
    let c = v.confidence
    if (a === 0 && delta > 0) {
      const connectivity = unit(1.5 - Math.max(0, t.dist[i]!) / (s.radius + s.length))
      const support = unit((s.detail + (s.fur * s.furRecovery) / 180) / 100)
      c *= support * (1 - (s.suppress / 100) * (1 - connectivity) * (1 - fine))
    }
    if (v.alpha > 0 && v.alpha < 1) c *= s.transparency / 100
    confidence[i] = c
    const value = unit(v.alpha + (v.alpha * (1 - v.alpha) * s.opacity) / 50)
    const amount = (unit(c * 1.16) * s.strength) / 100
    alpha[i] = unit(a + (value - a) * amount)
  }
  if (fast)
    for (let i = 0; i < n; i++) {
      if (
        confidence[i] ||
        t.labels[i] !== 128 ||
        protect[i] ||
        (zone && !zone[i]) ||
        (focus && !focus[i])
      )
        continue
      const j = i - ((i % w) % 2) - w * (Math.floor(i / w) % 2)
      if (selectedF[j] !== -1 && Math.abs(prior[i]! - prior[j]!) < 16) {
        alpha[i] = alpha[j]!
        confidence[i] = confidence[j]! * 0.85
        selectedF[i] = selectedF[j]!
        selectedB[i] = selectedB[j]!
      }
    }
  const initial = alpha.slice(),
    temp = new Float32Array(n)
  // Joint bilateral passes favor propagation tangent to the edge.
  for (let pass = 0; pass < (s.quality === 'mtHigh' ? 2 : 1) && s.smooth; pass++) {
    temp.set(alpha)
    for (let i = 0; i < n; i++) {
      if (t.labels[i] !== 128 || !confidence[i] || protect[i]) continue
      const [nx, ny] = normal(g.angle[i]!),
        x = i % w,
        y = Math.floor(i / w)
      let sum = 0,
        total = 0
      for (let v = -1; v <= 1; v++)
        for (let u = -1; u <= 1; u++) {
          if ((!u && !v) || x + u < 0 || x + u >= w || y + v < 0 || y + v >= h) continue
          const j = i + u + w * v
          let diff = 0
          for (let c = 0; c < 4; c++) diff += (d[4 * i + c]! - d[4 * j + c]!) ** 2
          const k =
            (0.05 + confidence[j]!) /
            (1 + diff / (220 + 5 * s.soft) + ((6 * g.coherence[i]!) / 255) * (nx * u + ny * v) ** 2)
          sum += temp[j]! * k
          total += k
        }
      const a = temp[i]!,
        amount =
          ((s.smooth / 100) *
            (1 - ((s.preserve / 100) * t.hair[i]!) / 255) *
            unit(total / 2) *
            (0.95 - s.soft / 250) *
            s.strength) /
          100
      if (total) alpha[i] = unit(a + (sum / total - a) * amount)
    }
  }
  for (let i = 0; i < n; i++) {
    if (input.fg[i] || input.bg[i]) continue
    const k = (zone ? zone[i]! / 255 : 1) * (focus ? focus[i]! / 255 : 1)
    if (protect[i] || !k) alpha[i] = prior[i]! / 255
    else if (k < 1) alpha[i] = prior[i]! / 255 + (alpha[i]! - prior[i]! / 255) * k
  }
  return {
    alpha,
    initial,
    confidence,
    front: selectedF,
    back: selectedB,
    t,
    g,
    missing,
    time: {
      features: built - start,
      trimap: classified - built,
      solve: performance.now() - classified,
    },
  }
}
export type Result = ReturnType<typeof solve>
export function colorizer(p: Input, r: Result, s: Config) {
  const d = p.src.data,
    manual = [1, 3, 5].map((i) => parseInt(s.bg.slice(i, i + 2), 16))
  return (i: number, out: Uint8ClampedArray, j: number) => {
    const fi = r.front[i]!,
      bi = r.back[i]!,
      a = r.alpha[i]!,
      c = r.confidence[i]!
    if (fi < 0 || bi < 0 || !c || a < 0.016 || p.protect[i]) return 0
    const x = i * 4,
      f = 4 * fi,
      b = 4 * bi
    let diff = 0
    for (let k = 0; k < 3; k++) diff += (d[b + k]! - manual[k]!) ** 2
    const luma = (u: number) => (0.2126 * d[u]! + 0.7152 * d[u + 1]! + 0.0722 * d[u + 2]!) / 255
    const bg = luma(b),
      src = luma(x),
      dist = Math.abs(r.t.dist[i]!)
    const match = s.auto ? 1 : unit(1 - Math.sqrt(diff) / (12 + 3.8 * s.similarity))
    const skin =
      s.skin &&
      d[f]! > 90 &&
      d[f]! > d[f + 1]! &&
      d[f + 1]! > d[f + 2]! &&
      d[f]! - d[f + 2]! > 23 &&
      d[f]! - d[f + 1]! < 89
    const halo =
      s.halo === 'mtWhite'
        ? unit((bg - 0.7) * 4)
        : s.halo === 'mtBlack'
          ? unit((0.3 - bg) * 4)
          : s.halo === 'mtTint'
            ? match
            : s.halo === 'mtDefringe'
              ? 1
              : 0
    const spill =
      s.spill && dist <= s.width
        ? match * (s.spillAmount / 100) * unit((1 - a) * (1.4 + (3 * s.similarity) / 100))
        : 0
    const fringe =
      dist <= s.haloWidth
        ? ((halo * s.haloStrength) / 100) * (1 - ((r.t.hair[i]! / 255) * s.guard) / 100)
        : 0
    const weight =
      unit(c * (s.color / 100 + spill + fringe)) *
      (skin ? 0.63 : 1) *
      (s.original ? unit((1 - a) * 8) : 1) *
      (s.highlights && src > 0.96 ? 0.45 : s.shadows && src < 0.04 ? 0.45 : 1) *
      (p.zone ? p.zone[i]! / 255 : 1)
    if (!weight) return 0
    // Tikhonov regularization toward a trusted foreground color at low alpha.
    const lambda = 0.0005 + 0.028 * (1 - c) + 0.015 * (1 - a) ** 2
    for (let k = 0; k < 3; k++) {
      const old = d[x + k]!,
        hint = light[d[f + k]!]!,
        base = light[d[b + k]!]!,
        obs = light[old]!
      const value = (a * (obs - (1 - a) * base) + lambda * hint) / (a * a + lambda)
      const target = gamma(unit(Math.min(hint + 0.28, Math.max(hint - 0.28, value))))
      out[j + k] = old + (target - old) * weight
    }
    if (s.luma) {
      const change = src * 255 - (0.2126 * out[j]! + 0.7152 * out[j + 1]! + 0.0722 * out[j + 2]!)
      for (let k = 0; k < 3; k++) out[j + k] = out[j + k]! + change
    }
    const change = Math.max(...[0, 1, 2].map((k) => Math.abs(out[j + k]! - d[x + k]!)))
    if (change) out[j + 3] = 255
    if (!s.keepAlpha && fringe && a < 0.5) r.alpha[i] = unit(a * (1 - fringe * (1 - c) * 0.2))
    return u8(change / 100)
  }
}
