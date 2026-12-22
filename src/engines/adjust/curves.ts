import type { Level, Point } from './model'
export const clamp = (x: number, lo = 0, hi = 255) => Math.max(lo, Math.min(x, hi))
export function levels(v: number, p: Level) {
  return (
    p.low +
    (p.high - p.low) * clamp((v - p.black) / Math.max(1, p.white - p.black), 0, 1) ** (1 / p.gamma)
  )
}
export function setPoint(points: Point[], index: number, x: number, y: number) {
  const out = points.slice()
  if (index < 0) {
    const found = points.findIndex((p) => Math.abs(p.x - x) < 1)
    if (found < 0 && out.length < 64)
      return [...out, { x: clamp(x, 1, 254), y: clamp(y) }].sort((a, b) => a.x - b.x)
    if (found < 0) return points
    index = found
  }
  const prev = points[index - 1],
    next = points[index + 1]
  out[index] = {
    x: prev && next ? clamp(x, prev.x + 1, next.x - 1) : points[index]!.x,
    y: clamp(y),
  }
  return out
}
export const removePoint = (points: Point[], index: number) =>
  index > 0 && index < points.length - 1 ? points.filter((_, i) => i !== index) : points

// Piecewise Hermite, weighted harmonic mean slopes. Extrema have flat tangents.
export function interpolate(points: Point[]) {
  const widths = points.slice(1).map((p, i) => p.x - points[i]!.x)
  const slopes = widths.map((w, i) => (points[i + 1]!.y - points[i]!.y) / w)
  const tangent = points.map((_, i) => {
    if (i === 0) return slopes[0]!
    if (i === slopes.length) return slopes.at(-1)!
    const a = slopes[i - 1]!,
      b = slopes[i]!
    if (a * b <= 0) return 0
    const p = 2 * widths[i]! + widths[i - 1]!,
      q = widths[i]! + 2 * widths[i - 1]!
    return (p + q) / (p / a + q / b)
  })
  return (x: number) => {
    let i = 0
    while (i < points.length - 2 && x > points[i + 1]!.x) i++
    const a = points[i]!,
      b = points[i + 1]!,
      w = widths[i]!,
      t = clamp((x - a.x) / w, 0, 1),
      s = 1 - t
    return clamp(
      a.y * s * s * (1 + 2 * t) +
        b.y * t * t * (1 + 2 * s) +
        w * t * s * (s * tangent[i]! - t * tangent[i + 1]!),
    )
  }
}
export const sCurve = (sign = 1) => [
  { x: 0, y: 0 },
  { x: 64, y: 64 - 18 * sign },
  { x: 192, y: 192 + 18 * sign },
  { x: 255, y: 255 },
]
