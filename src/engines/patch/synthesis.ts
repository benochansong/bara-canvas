import { type Input, type Progress } from './model'
import { clamp, index } from '../healing/model'
import { match, patchIndex, type Field } from './matching'
import { pyramid } from './pyramid'
import { ring, sample } from '../healing/context'

// Exact continuity across a sampled boundary is strong evidence for translating
// a repeating structure. Validate every source pixel before accepting the prior.
function continuation(j: Input, mask: Uint8Array, allowed: Uint8Array) {
  const { box, field: f, radius: r } = j,
    w = f.width
  const taps = sample(ring(Float32Array.from(mask), box.width, 3), 512)
  if (taps.length < 12) return
  const coords = (i: number) => index(f, box.x + (i % box.width), box.y + Math.floor(i / box.width))
  const pts = taps.map(coords)
  if (!pts.every((i) => allowed[i])) return
  for (let d = 1; d <= Math.min(r, Math.max(box.width, box.height) * 2, 512); d++)
    for (const [x, y] of [
      [d, 0],
      [-d, 0],
      [0, d],
      [0, -d],
      [d, d],
      [-d, -d],
      [d, -d],
      [-d, d],
    ] as const) {
      const off = x + y * w
      const ok = (i: number) => !!allowed[i + off] && (i % w) + x >= 0 && (i % w) + x < w
      if (
        !pts.every(
          (i) =>
            ok(i) &&
            f.data[4 * i] === f.data[4 * (i + off)] &&
            f.data[4 * i + 1] === f.data[4 * (i + off) + 1] &&
            f.data[4 * i + 2] === f.data[4 * (i + off) + 2],
        )
      )
        continue
      if (mask.every((v, i) => !v || ok(coords(i)))) return off
    }
}
export function* synthesize(j: Input, mask: Uint8Array) {
  const { box, field: f, o } = j,
    n = mask.length
  const data = new Uint8ClampedArray(n * 4),
    confidence = new Uint8Array(n),
    usage = new Uint16Array(f.width * f.height),
    offsets = new Int32Array(n).fill(-1)
  const levels = pyramid(j, mask)
  const full = levels[levels.length - 1]!
  let field: Field | undefined
  const started = performance.now()
  for (const p of levels) {
    const current = yield* match(p, o, j.radius, field)
    if (current.nodes.length) field = current
  }
  if (!field || field.scale !== 1) throw Error('ptNoPatch')
  const prior = o.edge && o.strength >= 40 ? continuation(j, mask, full.allowed) : undefined
  const searchMs = performance.now() - started,
    vote = performance.now()
  yield { stage: 'ptSynthesis' } as Progress
  const sums = new Float32Array(n * 3),
    weights = new Float32Array(n),
    best = new Float32Array(n),
    second = new Float32Array(n)
  const r = field.radius,
    base = (box.y - f.y) * f.width + box.x - f.x
  for (const m of field.nodes) {
    if (m.source < 0) continue
    const reliability = (1 / (1 + 4 * m.cost)) * Math.min(1, 0.5 + m.count / 12)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const x = m.x + dx + f.x - box.x,
          y = m.y + dy + f.y - box.y,
          i = y * box.width + x
        if (x < 0 || x >= box.width || !mask[i]) continue
        const k = patchIndex(m.source, f.width, dx, dy, m.warp)
        if (!full.allowed[k]) continue
        const w = reliability ** 3 / (1 + ((dx * dx + dy * dy) / (r * r)) * 4)
        for (let c = 0; c < 3; c++) sums[3 * i + c] = sums[3 * i + c]! + w * f.data[4 * k + c]!
        weights[i] = weights[i]! + w
        if (w > best[i]!) {
          best[i] = w
          offsets[i] = k
          second[i] = reliability * clamp(1 - Math.min(0.15, Math.abs(m.second - m.cost)))
        }
      }
  }
  const sizeFactor = 1 / (1 + Math.sqrt(n) / 1800)
  for (let i = 0; i < n; i++) {
    const k = base + (i % box.width) + Math.floor(i / box.width) * f.width
    if (!mask[i]) {
      if (full.allowed[k]) for (let c = 0; c < 4; c++) data[4 * i + c] = f.data[4 * k + c]!
      continue
    }
    if (prior !== undefined) offsets[i] = k + prior
    const j = offsets[i]!
    if (j < 0) continue
    const preserve =
      prior !== undefined
        ? 1
        : clamp((o.texture / 100) * (o.intent === 'ptTexture' ? 1 : 0.8) + o.strength / 600)
    let dispute = 0
    for (let c = 0; c < 3; c++) {
      const v = f.data[4 * j + c]!,
        mean = weights[i] ? sums[3 * i + c]! / weights[i]! : v
      dispute += Math.abs(v - mean) / 765
      data[4 * i + c] = preserve * v + (1 - preserve) * mean
    }
    data[4 * i + 3] = 255
    usage[j] = Math.min(65535, usage[j]! + 1)
    confidence[i] = Math.round(
      255 * (prior !== undefined ? 1 : clamp(second[i]! * sizeFactor * (1 - dispute))),
    )
  }
  for (let i = 0; i < n; i++)
    if (offsets[i]! >= 0)
      confidence[i] = Math.round(confidence[i]! / Math.sqrt(1 + (usage[offsets[i]!]! - 1) * 0.13))
  return {
    manual: { ...box, data },
    confidence,
    usage,
    offsets,
    searchMs,
    voteMs: performance.now() - vote,
    levels: levels.length,
    exact: prior !== undefined,
    guide: field.guide,
    certainty: field.certainty,
  }
}
