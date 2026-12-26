import type { Point } from '../../core/types/geometry'
import { pt, add, sub, length, bounds, project, type Matrix } from '../transform/matrix'
import { anchor, xy, type Part, type Anchor } from './model'
export type Cubic = [Point, Point, Point, Point]
const dist = (a: Point, b: Point) => length(sub(a, b))
export const times = (p: Point, s: number) => pt(p.x * s, p.y * s)
const clamp = (t: number) => Math.max(0, Math.min(1, t))
export const mix = (a: Point, b: Point, t: number) => add(a, times(sub(b, a), t))
export const cubic = (a: Anchor, b: Anchor): Cubic => [a, a.out ?? a, b.in ?? b, b]
export const linear = ([a, b, c, d]: Cubic) => dist(a, b) + dist(c, d) < 1e-10
export function split([a, b, c, d]: Cubic, t: number): [Cubic, Cubic] {
  t = clamp(t)
  const p = mix(a, b, t),
    q = mix(b, c, t),
    r = mix(c, d, t),
    u = mix(p, q, t),
    v = mix(q, r, t),
    m = mix(u, v, t)
  return [
    [a, p, u, m],
    [m, v, r, d],
  ]
}
export function evaluate([a, b, c, d]: Cubic, t: number) {
  t = clamp(t)
  const s = 1 - t
  return add(
    add(times(a, s ** 3), times(b, 3 * t * s * s)),
    add(times(c, 3 * t * t * s), times(d, t ** 3)),
  )
}
export function tangent([a, b, c, d]: Cubic, t: number) {
  t = clamp(t)
  const s = 1 - t
  return times(
    add(add(times(sub(b, a), s * s), times(sub(c, b), 2 * s * t)), times(sub(d, c), t * t)),
    3,
  )
}
export function curvature(curve: Cubic, t: number) {
  const [a, b, c, d] = curve,
    v = tangent(curve, t),
    u = times(mix(sub(add(a, c), times(b, 2)), sub(add(b, d), times(c, 2)), clamp(t)), 6)
  return length(v) < 1e-10 ? 0 : (v.x * u.y - v.y * u.x) / length(v) ** 3
}
export function extent(curve: Cubic) {
  const points = [curve[0], curve[3]]
  for (const axis of ['x', 'y'] as const) {
    const [p, q, r, s] = curve.map((p) => p[axis]) as [number, number, number, number]
    const a = s - p + 3 * (q - r),
      b = 2 * (p - 2 * q + r),
      c = q - p,
      k = Math.sqrt(b * b - 4 * a * c)
    for (const t of Math.abs(a) < 1e-12 ? [-c / b] : [(-b + k) / (2 * a), (-b - k) / (2 * a)])
      if (t > 0 && t < 1) points.push(evaluate(curve, t))
  }
  return bounds(points)
}
function toLine(p: Point, a: Point, b: Point) {
  const u = sub(b, a),
    v = sub(p, a)
  const t = clamp((u.x * v.x + u.y * v.y) / (u.x * u.x + u.y * u.y || 1))
  return dist(p, mix(a, b, t))
}
export function flatten(c: Cubic, tolerance = 0.15) {
  const out = [c[0]]
  function visit(curve: Cubic, n: number) {
    const [a, b, c, d] = curve
    if (n > 15 || Math.max(toLine(b, a, d), toLine(c, a, d)) <= Math.max(tolerance, 1e-6)) {
      out.push(d)
      return
    }
    const [p, q] = split(curve, 0.5)
    visit(p, n + 1)
    visit(q, n + 1)
  }
  visit(c, 0)
  return out
}
export function arcLength(c: Cubic, tolerance = 0.01) {
  const pts = flatten(c, tolerance)
  return pts.slice(1).reduce((n, p, i) => n + dist(pts[i]!, p), 0)
}
export function nearest(c: Cubic, p: Point) {
  let t = 0,
    d = Infinity
  const score = (u: number) => dist(evaluate(c, u), p)
  // Refine each coarse minimum so a looping cubic can contribute multiple candidates.
  const samples = 24,
    values = Array.from({ length: samples + 1 }, (_, i) => score(i / samples))
  for (let i = 0; i <= samples; i++) {
    if (values[i]! > (values[i - 1] ?? Infinity) || values[i]! > (values[i + 1] ?? Infinity))
      continue
    let a = clamp((i - 1) / samples),
      b = clamp((i + 1) / samples)
    for (let j = 0; j < 48; j++) {
      const l = (2 * a + b) / 3,
        r = (a + 2 * b) / 3
      if (score(l) < score(r)) b = r
      else a = l
    }
    for (const u of [i / samples, (a + b) / 2]) {
      const v = score(u)
      if (v < d) {
        t = u
        d = v
      }
    }
  }
  return { t, d, point: evaluate(c, t) }
}
export function pieces(s: Part) {
  const a = s.anchors
  return a.slice(0, s.closed ? a.length : -1).map((p, i) => cubic(p, a[(i + 1) % a.length]!))
}
export function insert(s: Part, i: number, t: number): Part {
  if (t <= 1e-7 || t >= 1 - 1e-7) return s
  const list = s.anchors.slice(),
    j = (i + 1) % list.length,
    a = list[i]!,
    b = list[j]!,
    c = cubic(a, b)
  const [left, right] = split(c, t)
  const node = anchor(left[3])
  if (!linear(c)) {
    list[i] = { ...a, out: left[1], kind: a.kind === 'symmetric' ? 'smooth' : a.kind }
    list[j] = { ...b, in: right[2], kind: b.kind === 'symmetric' ? 'smooth' : b.kind }
    node.in = left[2]
    node.out = right[1]
    node.kind = 'smooth'
  }
  list.splice(i + 1, 0, node)
  return { ...s, anchors: list }
}
export const reverse = (s: Part): Part => ({
  ...s,
  anchors: s.anchors
    .slice()
    .reverse()
    .map((a) => ({ ...a, in: a.out, out: a.in })),
})
export function handle(a: Anchor, key: 'in' | 'out', p: Point | null, independent = false): Anchor {
  const other = key === 'in' ? 'out' : 'in',
    kind = !p || independent ? 'corner' : a.kind
  const result = { ...a, kind, [key]: p && xy(p) }
  if (p && kind !== 'corner') {
    const v = sub(a, p),
      r = length(v),
      n = kind === 'symmetric' ? r : a[other] ? dist(a, a[other]!) : r
    result[other] = r ? add(a, times(v, n / r)) : xy(a)
  }
  return result
}
export function convert(a: Anchor, kind: Anchor['kind']): Anchor {
  if (kind === 'corner') return { ...a, kind, in: null, out: null }
  const k = a.out ? 'out' : 'in'
  return handle({ ...a, kind }, k, a[k] ?? add(a, pt(-12, 0)))
}
export function auto(s: Part, strength = 1): Part {
  const list = s.anchors,
    n = list.length
  return {
    ...s,
    anchors: list.map((a, i) => {
      if (a.kind === 'corner') return a
      const prev = list[(i + n - 1) % n]!,
        next = list[(i + 1) % n]!,
        first = !s.closed && !i,
        last = !s.closed && i === n - 1
      const l = dist(a, prev),
        r = dist(a, next)
      const dir = add(
        first ? pt(0, 0) : times(sub(a, prev), 1 / (l || 1)),
        last ? pt(0, 0) : times(sub(next, a), 1 / (r || 1)),
      )
      const k = strength / (3 * Math.max(1, length(dir)))
      return {
        ...a,
        in: first ? null : sub(a, times(dir, l * k)),
        out: last ? null : add(a, times(dir, r * k)),
        kind: 'smooth' as const,
      }
    }),
  }
}
export function remove(s: Part, ids: Set<string>, preserve = false): Part {
  const list = s.anchors.slice()
  for (const id of ids) {
    const i = list.findIndex((a) => a.id === id),
      n = list.length
    if (i < 0) continue
    if (preserve && n > 2 && (s.closed || (i > 0 && i < n - 1))) {
      const left = (i + n - 1) % n,
        right = (i + 1) % n,
        a = list[left]!,
        b = list[right]!,
        m = list[i]!
      const r = m.in && m.out ? dist(m, m.in) / (dist(m, m.in) + dist(m, m.out) || 1) : 0.5
      const t = Math.max(0.02, Math.min(0.98, r))
      if (a.out) list[left] = { ...a, out: mix(a, a.out, 1 / t), kind: 'corner' }
      if (b.in) list[right] = { ...b, in: mix(b, b.in, 1 / (1 - t)), kind: 'corner' }
    }
    list.splice(i, 1)
  }
  return { ...s, anchors: list, closed: s.closed && list.length >= 3 }
}
const cache = new WeakMap<Anchor, WeakMap<Anchor, Map<string, Point[]>>>()
export function outline(s: Part, m: Matrix, tolerance = 0.12) {
  const key = m.join(',') + '/' + tolerance,
    list = s.anchors
  const points: Point[] = []
  for (let i = 0; i < list.length - (s.closed ? 0 : 1); i++) {
    const a = list[i]!,
      b = list[(i + 1) % list.length]!
    let next = cache.get(a)
    if (!next) {
      next = new WeakMap()
      cache.set(a, next)
    }
    let rows = next.get(b)
    if (!rows) {
      rows = new Map()
      next.set(b, rows)
    }
    let edge = rows.get(key)
    if (!edge) {
      const c = cubic(a, b)
      edge = linear(c)
        ? [project(m, a)]
        : flatten(c.map((p) => project(m, p)) as Cubic, tolerance).slice(0, -1)
      if (rows.size >= 3) rows.clear()
      rows.set(key, edge)
    }
    points.push(...edge)
    if (points.length > 300000) throw Error('tooLarge')
  }
  if (!s.closed && list.length) points.push(project(m, list.at(-1)!))
  return points
}
