import type { Bounds, Point, Size } from '../../core/types/geometry'
import type { Layer } from '../../core/layer/model'

export type Matrix = [number, number, number, number, number, number, number, number, number]
export type Quad = [Point, Point, Point, Point]
export const zero = { x: 0, y: 0 }
export const unit = { width: 1, height: 1 }
export const identity: Matrix = [1, 0, 0, 0, 1, 0, 0, 0, 1]
export const pt = (x: number, y: number) => ({ x, y })
export const add = (a: Point, b: Point) => pt(a.x + b.x, a.y + b.y)
export const sub = (a: Point, b: Point) => pt(a.x - b.x, a.y - b.y)
export const length = (a: Point) => Math.hypot(a.x, a.y)
export const angle = (a: Point) => (Math.atan2(a.y, a.x) * 180) / Math.PI
export const translate = (x: number, y: number): Matrix => [1, 0, x, 0, 1, y, 0, 0, 1]
export const scale = (x: number, y = x): Matrix => [x, 0, 0, 0, y, 0, 0, 0, 1]
export function rotate(degrees: number): Matrix {
  const r = (degrees * Math.PI) / 180,
    c = Math.cos(r),
    s = Math.sin(r)
  return [c, -s, 0, s, c, 0, 0, 0, 1]
}
export const shear = (x: number, y: number): Matrix => [1, x, 0, y, 1, 0, 0, 0, 1]
export function guard(ok: unknown): asserts ok {
  if (!ok) throw Error('badTransform')
}
export function mul(a: Matrix, b: Matrix): Matrix {
  return a.map((_, i) => {
    const j = i - (i % 3),
      k = i % 3
    return a[j]! * b[k]! + a[j + 1]! * b[k + 3]! + a[j + 2]! * b[k + 6]!
  }) as Matrix
}
export const around = (p: Point, m: Matrix) =>
  mul(translate(p.x, p.y), mul(m, translate(-p.x, -p.y)))
export function inverse([a, b, c, d, e, f, g, h, i]: Matrix): Matrix {
  const r = [
    e * i - f * h,
    c * h - b * i,
    b * f - c * e,
    f * g - d * i,
    a * i - c * g,
    c * d - a * f,
    d * h - e * g,
    b * g - a * h,
    a * e - b * d,
  ]
  const det = a * r[0]! + b * r[3]! + c * r[6]!
  guard(Number.isFinite(det) && Math.abs(det) > 1e-14)
  return r.map((v) => v / det) as Matrix
}
export function project(m: Matrix, { x, y }: Point) {
  const w = x * m[6] + y * m[7] + m[8]
  guard(Math.abs(w) > 1e-10)
  const p = pt((m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w)
  guard(Number.isFinite(p.x) && Number.isFinite(p.y))
  return p
}
export function rect(s: Size, p: Point = zero): Quad {
  return [
    pt(p.x, p.y),
    pt(p.x + s.width, p.y),
    pt(p.x + s.width, p.y + s.height),
    pt(p.x, p.y + s.height),
  ]
}
export const mapQuad = (m: Matrix, q: Quad) => q.map((p) => project(m, p)) as Quad
export function bounds(points: Point[]): Bounds {
  let x = Infinity,
    y = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const a of points) {
    x = Math.min(x, a.x)
    y = Math.min(y, a.y)
    right = Math.max(right, a.x)
    bottom = Math.max(bottom, a.y)
  }
  return { x, y, width: right - x, height: bottom - y }
}
export function validateQuad(q: Quad) {
  let sign = 0
  for (let i = 0; i < 4; i++) {
    const a = q[i]!,
      b = q[(i + 1) % 4]!,
      c = q[(i + 2) % 4]!
    const d = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
    guard(
      Math.abs(a.x) <= 1e8 &&
        Math.abs(a.y) <= 1e8 &&
        Math.hypot(b.x - a.x, b.y - a.y) >= 0.001 &&
        Math.abs(d) > 1e-6 &&
        (!sign || Math.sign(d) === sign),
    )
    sign = Math.sign(d)
  }
  return sign
}
// Unit square to convex quadrilateral, solved in homogeneous coordinates.
export function basis(q: Quad): Matrix {
  validateQuad(q)
  const [a, b, c, d] = q
  const r = sub(b, c),
    s = sub(d, c),
    t = add(sub(a, b), sub(c, d))
  const det = r.x * s.y - s.x * r.y
  const g = (t.x * s.y - s.x * t.y) / det,
    h = (r.x * t.y - t.x * r.y) / det
  return [
    b.x - a.x + g * b.x,
    d.x - a.x + h * d.x,
    a.x,
    b.y - a.y + g * b.y,
    d.y - a.y + h * d.y,
    a.y,
    g,
    h,
    1,
  ]
}
export function homography(from: Quad, to: Quad) {
  guard(validateQuad(from) === validateQuad(to))
  return mul(basis(to), inverse(basis(from)))
}
export function matrix(l: Layer): Matrix {
  const [a, b, c, d, e, f] = l.transform,
    [g, h] = l.projection ?? [0, 0]
  return mul(translate(l.x, l.y), [a, c, e, b, d, f, g, h, 1])
}
export function normalized(m: Matrix, s: Size) {
  guard(Math.abs(m[8]) > 1e-10)
  const n = m.map((v) => v / m[8]) as Matrix
  guard(
    n.every((v) => Math.abs(v) <= 1e9) && rect(s).every((p) => 1 + p.x * n[6] + p.y * n[7] > 1e-6),
  )
  inverse(n)
  const q = mapQuad(n, rect(s))
  validateQuad(q)
  for (let i = 0; i < 4; i++)
    guard(length(sub(q[i]!, q[(i + 1) % 4]!)) <= (i % 2 ? s.height : s.width) * 10000)
  return n
}
export const corners = (l: Layer) => mapQuad(matrix(l), rect(l))
export const clean = (n: number) => (Math.abs(n - Math.round(n)) < 1e-11 ? Math.round(n) : n)
export function transformed(
  l: Layer,
  m: Matrix,
  pivot = l.pivot ? project(m, l.pivot) : undefined,
): Layer {
  const n = normalized(mul(m, matrix(l)), l)
  const [a, c, x, b, d, y, g, h] = n
  const layer: Layer = {
    ...l,
    x: clean(x),
    y: clean(y),
    transform: [clean(a - x * g), clean(b - y * g), clean(c - x * h), clean(d - y * h), 0, 0],
    projection: Math.abs(g) + Math.abs(h) > 1e-14 ? [g, h] : undefined,
    pivot,
    transformVersion: 1,
    transformRevision: (l.transformRevision ?? 0) + 1,
    modifiedAt: Date.now(),
    thumbnailRevision: l.thumbnailRevision + 1,
  }
  guard(!pivot || Math.max(Math.abs(pivot.x), Math.abs(pivot.y)) <= 1e8)
  return layer
}
export function decompose(q: Quad) {
  const x = sub(q[1], q[0]),
    y = sub(q[3], q[0])
  const det = x.x * y.y - y.x * x.y
  return {
    width: length(x),
    height: length(y),
    rotation: angle(x),
    skew: (Math.atan((x.x * y.x + x.y * y.y) / det) * 180) / Math.PI,
    reflected: det < 0,
  }
}
export const reference = (q: Quad, index = 4) =>
  project(basis(q), pt((index % 3) / 2, Math.floor(index / 3) / 2))
export const handles = [0, 1, 2, 5, 8, 7, 6, 3] as const
export function manipulate(
  q: Quad,
  handle: number,
  p: Point,
  mode: 'scale' | 'skew' | 'distort' | 'perspective',
  locked: boolean,
  center?: Point,
) {
  const i = handles.indexOf(handle as (typeof handles)[number])
  const from = reference(q, handle)
  if (mode === 'distort' || mode === 'perspective') {
    const to = structuredClone(q),
      v = sub(p, from)
    if (i % 2) {
      for (const j of [(i - 1) / 2, ((i + 1) / 2) % 4]) to[j] = add(q[j]!, v)
    } else {
      const j = i / 2
      to[j] = p
      if (mode === 'perspective') {
        const horiz = Math.abs(v.x) >= Math.abs(v.y),
          k = j ^ (horiz ? 1 : 3)
        to[k] = add(q[k]!, horiz ? pt(-v.x, 0) : pt(0, -v.y))
        to[j] = add(q[j]!, horiz ? pt(v.x, 0) : pt(0, v.y))
      }
    }
    return homography(q, to)
  }
  const base = basis(q),
    inv = inverse(base)
  const a = project(inv, from),
    b = project(inv, p),
    fixed = project(inv, center ?? reference(q, 8 - handle))
  const d = sub(a, fixed),
    delta = sub(b, a)
  let m: Matrix
  if (mode === 'skew') {
    const horizontal =
      handle === 1 || handle === 7 || (i % 2 === 0 && Math.abs(delta.x) > Math.abs(delta.y))
    m = horizontal ? shear(delta.x / d.y, 0) : shear(0, delta.y / d.x)
    guard(m.every((n) => Math.abs(n) <= 50))
  } else {
    const sx = Math.abs(d.x) < 1e-8 || handle === 1 || handle === 7 ? 1 : 1 + delta.x / d.x
    const sy = Math.abs(d.y) < 1e-8 || handle === 3 || handle === 5 ? 1 : 1 + delta.y / d.y
    m =
      locked && i % 2 === 0 ? scale(Math.abs(sx - 1) >= Math.abs(sy - 1) ? sx : sy) : scale(sx, sy)
  }
  return mul(base, mul(around(fixed, m), inv))
}
