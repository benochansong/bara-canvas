import { add, sub, pt, angle, length, guard } from '../transform/matrix'
import { along, direction, dist, rad } from '../precision/math'
import type { Point } from '../../core/types/geometry'
export const angleDelta = (a: number, b: number) => ((((a - b) % 360) + 540) % 360) - 180
export const angleSnap = (a: number, step: number) => Math.round(a / step) * step
export type PathKind = 'line' | 'polyline' | 'arc' | 'ellipse' | 'bezier'
export type PathSpec = {
  kind: PathKind
  points: Point[]
  center: Point
  radius: number
  ry: number
  start: number
  end: number
  closed: boolean
  tolerance: number
}
export function curve(s: PathSpec) {
  const { points, kind, center, radius, ry, tolerance } = s
  guard(points.length <= 256 && tolerance >= 0.001 && Number.isFinite(tolerance))
  const arc = kind === 'arc' || kind === 'ellipse'
  const closed = arc ? Math.abs(s.end - s.start) === 360 : kind !== 'line' && s.closed
  const out: Point[] = []
  const append = (p: Point) => {
    guard(
      Number.isFinite(p.x + p.y) &&
        Math.max(Math.abs(p.x), Math.abs(p.y)) <= 1e8 &&
        out.length < 65536,
    )
    if (!out.length || dist(p, out.at(-1)!) > 1e-9) out.push(p)
  }
  if (arc || kind === 'bezier') {
    if (arc)
      guard(
        radius > 0 &&
          (kind === 'arc' || ry > 0) &&
          s.end !== s.start &&
          Math.abs(s.end - s.start) <= 360,
      )
    else guard(points.length === 4)
    function at(t: number) {
      if (arc) {
        const d = direction(s.start + t * (s.end - s.start))
        return add(center, pt(radius * d.x, (kind === 'ellipse' ? ry : radius) * d.y))
      }
      const u = 1 - t,
        weights = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
      return points.reduce((v, p, i) => along(v, p, weights[i]!), pt(0, 0))
    }
    function refine(a: number, b: number, p: Point, q: Point, depth: number) {
      const mid = at((a + b) / 2)
      // Quarter samples detect both halves of an S curve and cusps on a collinear cubic.
      const deviation = (t: number, v: Point) => dist(along(p, sub(q, p), t), v)
      if (
        depth < 18 &&
        Math.max(
          deviation(0.5, mid),
          deviation(0.25, at((3 * a + b) / 4)),
          deviation(0.75, at((a + 3 * b) / 4)),
        ) > tolerance
      ) {
        refine(a, (a + b) / 2, p, mid, depth + 1)
        refine((a + b) / 2, b, mid, q, depth + 1)
      } else append(q)
    }
    append(at(0))
    refine(0, 1, at(0), at(1), 0)
  } else for (const p of kind === 'line' ? points.slice(0, 2) : points) append(p)
  if (closed && out.length) append(out[0]!)
  return pathTable(out, closed)
}
export function pathTable(points: Point[], closed = false) {
  const rows: { a: Point; b: Point; unit: Point; start: number; end: number }[] = []
  let total = 0
  points.slice(1).forEach((b, i) => {
    const a = points[i]!,
      d = dist(a, b)
    if (d < 1e-9) return
    rows.push({ a, b, unit: pt((b.x - a.x) / d, (b.y - a.y) / d), start: total, end: total + d })
    total += d
  })
  guard(total > 0 && Number.isFinite(total))
  function sample(d: number, reverse = false) {
    const n = reverse ? total - d : d
    const value = closed ? ((n % total) + total) % total : Math.max(0, Math.min(total, n))
    let l = 0,
      r = rows.length - 1
    while (l < r) {
      const mid = (l + r) >> 1
      if (rows[mid]!.end < value) l = mid + 1
      else r = mid
    }
    const { a, unit, start } = rows[l]!,
      tangent = reverse ? pt(-unit.x, -unit.y) : unit
    return {
      point: along(a, unit, value - start),
      tangent,
      normal: pt(-tangent.y, tangent.x),
      degrees: angle(tangent),
    }
  }
  function closest(p: Point) {
    let result = { point: points[0]!, distance: Infinity, offset: 0 }
    for (const { a, unit, start, end } of rows) {
      const v = sub(p, a),
        t = Math.min(end - start, Math.max(0, v.x * unit.x + v.y * unit.y)),
        q = along(a, unit, t)
      const distance = length(sub(q, p))
      if (distance < result.distance) result = { point: q, distance, offset: start + t }
    }
    return result
  }
  return { points, rows, total, closed, sample, closest }
}
export function distributePath(
  path: ReturnType<typeof pathTable>,
  count: number,
  start: number,
  end: number,
  spacing: number,
  offset: number,
  reverse: boolean,
) {
  const span = path.total - start - end
  const full = path.closed && end === 0 && start === 0
  const step = spacing || span / Math.max(1, full ? count : count - 1)
  guard(
    start >= 0 &&
      end >= 0 &&
      span > 0 &&
      step > 0 &&
      step * (count - 1) <= span + 1e-9 &&
      (!full || step * (count - 1) < span - 1e-9),
  )
  return Array.from({ length: count }, (_, i) => {
    const v = path.sample(start + i * step, reverse)
    return { ...v, point: along(v.point, v.normal, offset) }
  })
}
export type Orbit = {
  center: Point
  radius: number
  start: number
  end: number
  clockwise: boolean
  distribution: 'equal' | 'arcLength' | 'fixedAngle' | 'fixedLength'
  step: number
}
export function orbit(o: Orbit, n: number) {
  const span = Math.abs(o.end - o.start)
  guard(n >= 1 && o.radius > 0 && span <= 360 && span > 0)
  const step =
    o.distribution === 'fixedAngle'
      ? o.step
      : o.distribution === 'fixedLength'
        ? o.step / o.radius / rad(1)
        : span / Math.max(1, n - (span === 360 ? 0 : 1))
  guard(step > 0 && step * (n - 1) < 360 - 1e-9 && step * (n - 1) <= span + 1e-9)
  return Array.from({ length: n }, (_, i) => {
    const degrees = o.start + (o.clockwise ? 1 : -1) * step * i
    return { point: along(o.center, direction(degrees), o.radius), degrees }
  })
}
