import { clamp, offset, valid, type Candidate, type Region, type Stage } from './model'
import { feature, sample, stats, type Feature, type Context } from './context'
export function error(a: Feature, b: Feature) {
  const color = (Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b)) / 3
  const grad = clamp(2 * Math.hypot(a.gx - b.gx, a.gy - b.gy))
  const direction =
    Math.min(a.energy, b.energy) > 0.015
      ? clamp((1 - (a.gx * b.gx + a.gy * b.gy) / (a.energy * b.energy)) * 0.5)
      : 0
  return {
    color,
    light: Math.abs(a.y - b.y),
    grad,
    direction,
    detail: clamp(5 * Math.abs(a.detail - b.detail)),
  }
}
export function* search(
  r: Region,
  c: Context,
): Generator<
  Stage,
  { matches: Candidate[]; evaluated: number; pool: number; evaluationMs: number }
> {
  const { field, settings: o, search: limit } = r
  if (r.manual)
    return {
      matches: [{ dx: 0, dy: 0, score: 0, texture: 1, confidence: 1 }],
      evaluated: 0,
      pool: 1,
      evaluationMs: 0,
    }
  const fast = o.quality === 'hlFast',
    high = o.quality === 'hlHigh',
    near = o.method === 'hlProximity'
  const seeds = sample(c.inside, high ? 100 : 40)
  const range = Math.max(2, Math.sqrt(c.inside.length)),
    max = high ? 580 : fast ? 76 : 255
  let evaluated = 0,
    evaluationMs = 0
  const scales = fast ? [1] : range < 9 ? [2, 1] : [4, 2, 1]
  let best: Candidate[] = []
  const complex = c.stats.detail > 0.015 || c.stats.energy > 0.045
  const bound =
    o.radius === 'hlAuto' && !complex ? Math.min(limit, Math.ceil(range * 2 + 8)) : limit
  const uniform = c.stats.colorVariance < 1e-7 && c.stats.energy < 0.0001
  for (const scale of scales) {
    const indices = sample(c.points, scale > 1 ? 48 : fast ? 80 : high ? 500 : 210)
    const refs = indices.map((i) => feature(field, offset(r, i, field), scale, c.permitted)!)
    const proposals: Candidate[] = []
    const seen = new Set<string>()
    function score(dx: number, dy: number) {
      const d = Math.hypot(dx, dy),
        key = dx + '/' + dy
      if (!d || d > limit || seen.has(key) || seen.size >= max) return
      seen.add(key)
      evaluated++
      for (const i of seeds) {
        const j = offset(r, i, field, dx, dy)
        if (!valid(field, j) || !c.permitted(j)) return
      }
      const start = performance.now()
      let color = 0,
        light = 0,
        grad = 0,
        dir = 0,
        detail = 0
      const found: Feature[] = []
      for (let k = 0; k < indices.length; k++) {
        const j = offset(r, indices[k]!, field, dx, dy)
        const f = feature(field, j, scale, c.permitted)
        if (!f) continue
        found.push(f)
        const e = error(refs[k]!, f)
        color += e.color
        light += e.light
        grad += e.grad
        dir += e.direction
        detail += e.detail
      }
      evaluationMs += performance.now() - start
      const n = found.length,
        ratio = n / indices.length
      if (n < 3 || ratio < 0.58) return
      const local = stats(found),
        a = c.stats
      const texture = clamp(
        (0.45 * detail) / n +
          (0.25 * grad) / n +
          1.3 * Math.abs(a.sd - local.sd) +
          1.5 * Math.abs(a.detail - local.detail) +
          0.7 * Math.abs(a.energy - local.energy),
      )
      const boundary = (0.32 * color + 0.22 * light + 0.35 * grad + 0.11 * dir) / n
      const cost =
        (near ? 0.45 : 0.62) * boundary +
        (near ? 0.12 : 0.3) * texture +
        ((near ? 0.36 : 0.035) * d) / limit +
        0.3 * (1 - ratio) +
        0.07 * Math.abs(local.y - a.y)
      const confidence = clamp(
        ((1 - cost * 2.3) * Math.sqrt(ratio) * (0.8 + 0.2 * Math.min(1, n / 32))) /
          (1 + range / 5000),
      )
      proposals.push({ dx, dy, score: cost, texture: 1 - texture, confidence })
    }
    // Probe short shifts first, then extend over the requested disk with capped radial sampling.
    if (best.length && !uniform) {
      for (const b of best.slice(0, high ? 13 : 7)) {
        for (let y = -2; y <= 2; y++)
          for (let x = -2; x <= 2; x++) score(b.dx + x * scale, b.dy + y * scale)
      }
    }
    const dirs = high ? 32 : fast ? 8 : 16
    const levels = high ? 14 : fast ? 8 : 10
    for (let j = 0; j < levels; j++) {
      const dist = Math.max(
        1,
        Math.round(
          j === 0
            ? range * 1.21
            : j === 1
              ? range * 1.55
              : Math.max(range * 0.6, (bound * (j - 1)) / (levels - 2)),
        ),
      )
      for (let i = 0; i < dirs; i++) {
        const a = (2 * Math.PI * i) / dirs
        score(Math.round(dist * Math.cos(a)), Math.round(dist * Math.sin(a)))
      }
      if (j % 2 === 1) yield 'hlSearch'
      if (uniform && j >= 1 && proposals.filter((v) => v.confidence > 0.8).length >= 6) break
    }
    if (
      bound < limit &&
      (!proposals.length || Math.max(...proposals.map((v) => v.confidence)) < 0.8)
    )
      for (let j = 1; j <= 4; j++)
        for (let i = 0; i < dirs; i++) {
          const a = (2 * Math.PI * i) / dirs,
            d = bound + ((limit - bound) * j) / 4
          score(Math.round(d * Math.cos(a)), Math.round(d * Math.sin(a)))
        }
    best = proposals.sort((a, b) => a.score - b.score)
    yield 'hlMatch'
  }
  // Verify every pixel of finalists. Sparse probes alone cannot rule out thin, curved overlaps.
  const matches: Candidate[] = []
  const count = o.compare ? o.count : 1
  for (const b of best.slice(0, 40)) {
    if (matches.some((m) => Math.hypot(b.dx - m.dx, b.dy - m.dy) < Math.max(2, range * 0.25)))
      continue
    let ok = true
    for (const i of c.inside) {
      const j = offset(r, i, field, b.dx, b.dy)
      if (!valid(field, j) || !c.permitted(j)) {
        ok = false
        break
      }
    }
    if (ok)
      matches.push({
        ...b,
        confidence:
          b.confidence * (1 - Math.min(0.18, Math.abs(b.score - (best[2]?.score ?? b.score)))),
      })
    if (matches.length >= count) break
    yield 'hlMatch'
  }
  if (!matches.length) throw Error('hlNone')
  return { matches, evaluated, evaluationMs, pool: best.length }
}
