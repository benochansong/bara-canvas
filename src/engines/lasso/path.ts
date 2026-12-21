import type { Meta } from '../magnetic/model'
import type { Bounds, Point } from '../../core/types/geometry'
import { angleSnap } from '../alignment/path'
import { angle, sub, pt, length, project, type Matrix } from '../transform/matrix'

// k describes the incoming edge. A freehand run terminates at an anchor.
export type Node = Point & { k: 'line' | 'free' | 'anchor' | 'smooth' }
export type Rule = 'evenodd' | 'nonzero'
export type Outline = { points: Node[]; closed: boolean; magnetic?: Meta }
export type EdgeOptions = { aa: boolean; radius: number; rule: Rule }
export type SavedPath = EdgeOptions &
  Outline & {
    version: 1
    id: string
    name: string
    created: number
    revision: number
    original: Bounds
  }
export const maxPoints = 100000
export const node = (p: Point, k: Node['k'] = 'line'): Node => ({ x: p.x, y: p.y, k })
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export function box(points: Point[]) {
  let x = Infinity,
    y = Infinity,
    r = -Infinity,
    b = -Infinity
  for (const p of points) {
    x = Math.min(x, p.x)
    y = Math.min(y, p.y)
    r = Math.max(r, p.x)
    b = Math.max(b, p.y)
  }
  return { x, y, width: r - x, height: b - y }
}
export function reframePath(v: SavedPath, m: Matrix): SavedPath {
  return { ...v, revision: v.revision + 1, points: v.points.map((p) => node(project(m, p), p.k)) }
}
export const within = (a: Point, b: Point, zoom: number, tolerance: number) =>
  dist(a, b) * zoom <= tolerance
export function constrain(a: Point, p: Point, step: number) {
  const d = sub(p, a),
    r = (angleSnap(angle(d), step) * Math.PI) / 180,
    l = length(d)
  return pt(a.x + Math.cos(r) * l, a.y + Math.sin(r) * l)
}
export const finite = (p: Point) =>
  !!p &&
  Number.isFinite(p.x) &&
  Number.isFinite(p.y) &&
  Math.abs(p.x) <= 1e7 &&
  Math.abs(p.y) <= 1e7
export const cross = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
export function valid(points: Point[]) {
  if (points.length < 3 || points.length > maxPoints || !points.every(finite)) return false
  const a = points[0]!,
    b = points.find((p) => dist(a, p) > 1e-7)
  return !!b && points.some((c) => Math.abs(cross(a, b, c)) > 1e-8)
}
export function clean(p: Node[]) {
  const out: Node[] = []
  for (const v of p) if (!out.length || dist(out.at(-1)!, v) > 1e-7) out.push(v)
  if (out.length > 1 && dist(out[0]!, out.at(-1)!) <= 1e-7) out.pop()
  return out
}
export function foot(p: Point, a: Point, b: Point) {
  const x = b.x - a.x,
    y = b.y - a.y
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1)))
  return pt(a.x + x * t, a.y + y * t)
}
export function hit(points: Node[], p: Point, t: number, closed = true, edgesOnly = false) {
  let point = -1,
    edge = -1,
    q = p,
    min = t
  if (!edgesOnly)
    points.forEach((a, i) => {
      const d = dist(a, p)
      if (d <= min) {
        point = i
        min = d
      }
    })
  if (point < 0)
    points.forEach((a, i) => {
      if (!closed && i === points.length - 1) return
      const f = foot(p, a, points[(i + 1) % points.length]!),
        d = dist(f, p)
      if (d <= min) {
        edge = i
        q = f
        min = d
      }
    })
  return { point, edge, q }
}
export function velocity(v: number, size: number, margin: number, max: number) {
  const ramp = (x: number) => Math.min(1, Math.max(0, 1 - x / margin)) ** 2
  return max * (ramp(v) - ramp(size - v))
}
export function shift(points: Node[], indices: number[], delta: Point) {
  const ids = new Set(indices)
  return points.map((p, i) => (ids.has(i) ? { ...p, x: p.x + delta.x, y: p.y + delta.y } : p))
}
export function spliceEdge(points: Node[], i: number, run: Node[], end: Node['k']) {
  const out = points.slice(),
    j = (i + 1) % points.length
  out[j] = node(out[j]!, end)
  return [...out.slice(0, i + 1), ...run, ...out.slice(i + 1)]
}
// A run spans samples between explicit anchors. The closing edge may wrap to point zero.
export function runIndices(points: Node[], i: number) {
  let a = i,
    b = i + 1
  while (a > 0 && points[a]!.k === 'free') a--
  while (b < points.length - 1 && points[b]!.k === 'free') b++
  if (b - a >= points.length - 1) return [i, (i + 1) % points.length]
  return Array.from({ length: b - a + 1 }, (_, j) => (a + j) % points.length)
}
export function collapse(points: Node[], pick: number[]) {
  if (pick.length <= 2) return points
  return [...points.slice(0, pick[0]! + 1), ...points.slice(pick[0]! + pick.length - 1)]
}
export function segment(points: Node[], i: number, kind: 'line' | 'free' | 'smooth') {
  const a = points[i]!,
    b = points[(i + 1) % points.length]!
  if (kind === 'line') return spliceEdge(points, i, [], 'line')
  const prev = points[(i + points.length - 1) % points.length]!,
    next = points[(i + 2) % points.length]!
  const run = Array.from({ length: 7 }, (_, j) => {
    const t = (j + 1) / 8,
      u = 1 - t
    const at = (d: 'x' | 'y') =>
      kind === 'free'
        ? u * a[d] + t * b[d]
        : u * u * (1 + 2 * t) * a[d] +
          t * t * (1 + 2 * u) * b[d] +
          0.5 * t * u * (u * (b[d] - prev[d]) - t * (next[d] - a[d]))
    return node(pt(at('x'), at('y')), 'free')
  })
  return spliceEdge(points, i, run, 'anchor')
}
export const emptyPath = (): Outline => ({ points: [], closed: false })
export class History {
  before: Outline[] = []
  after: Outline[] = []
  value: Outline = emptyPath()
  push(next: Outline) {
    if (next.points.length > maxPoints) throw Error('lpLimit')
    this.before.push(this.value)
    let n = 0
    for (let i = this.before.length - 1; i >= 0; i--)
      if ((n += this.before[i]!.points.length) > 500000 || this.before.length - i > 128) {
        this.before.splice(0, i + 1)
        break
      }
    this.value = next
    this.after = []
  }
  travel(redo = false) {
    const next = (redo ? this.after : this.before).pop()
    if (next) {
      ;(redo ? this.before : this.after).push(this.value)
      this.value = next
    }
  }
}
