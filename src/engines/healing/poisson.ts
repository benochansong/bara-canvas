import type { Stage } from './model'
// Solve the four-neighbour Dirichlet problem for each linear RGB channel. The guidance
// field already contains signed texture and the estimated illumination across the hole.
export function* poisson(
  w: number,
  mask: Float32Array,
  known: Float32Array,
  guide: Float32Array,
  valid: Uint8Array,
  limit = 160,
  tolerance = 0.00008,
  abort = () => false,
): Generator<
  Stage,
  { pixels: Float32Array; iterations: number; residual: number; fallback: boolean }
> {
  const n = mask.length
  const pixels = guide.slice(),
    rhs = new Float32Array(guide.length)
  const unknown: number[] = []
  const degrees = new Uint8Array(n),
    links = new Int32Array(n * 4)
  let fixed = 0
  for (let i = 0; i < n; i++) {
    if (!mask[i]) continue
    unknown.push(i)
    const x = i % w
    for (const j of [x ? i - 1 : -1, x + 1 < w ? i + 1 : -1, i - w, i + w]) {
      if (j < 0 || j >= n || (!mask[j] && !valid[j])) continue
      if (!mask[j]) fixed++
      const pos = i * 4 + degrees[i]!
      links[pos] = j
      degrees[i] = degrees[i]! + 1
      for (let k = 0; k < 3; k++) {
        const p = i * 3 + k,
          q = j * 3 + k
        rhs[p] = rhs[p]! + guide[p]! - guide[q]! + (mask[j] ? 0 : known[q]!)
      }
    }
  }
  const failed = (iterations: number, residual: number) => ({
    pixels: guide,
    iterations,
    residual,
    fallback: true,
  })
  if (!fixed || unknown.some((i) => !degrees[i])) return failed(0, 1)
  let residual = 0
  const relax = unknown.length > 100 ? 1.72 : 1.25
  for (let step = 1; step <= limit; step++) {
    if (abort()) throw Error('hlCancelled')
    residual = 0
    for (const i of unknown) {
      const d = degrees[i]!
      for (let k = 0; k < 3; k++) {
        const pos = i * 3 + k
        let sum = rhs[pos]!
        for (let j = 0; j < d; j++) {
          const v = links[i * 4 + j]!
          if (mask[v]) sum += pixels[3 * v + k]!
        }
        const delta = sum / d - pixels[pos]!
        if (!Number.isFinite(delta)) return failed(step, 1)
        residual = Math.max(residual, Math.abs(delta))
        pixels[pos] = pixels[pos]! + relax * delta
      }
    }
    if (residual < tolerance) return { pixels, iterations: step, residual, fallback: false }
    if (step % 4 === 0 || unknown.length > 20000) yield 'hlBlend'
  }
  return failed(limit, residual)
}
