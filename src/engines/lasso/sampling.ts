import type { Point } from '../../core/types/geometry'
import { cross, dist, foot, node, valid, type Node } from './path'
export type Reading = Point & {
  time: number
  pressure: number
  tiltX: number
  tiltY: number
  pointerType: string
}
export type Processing = {
  amount: number
  smooth: number
  sample: number
  corner: number
  delay: number
  deviation: number
  simplify: number
}
function turn(a: Point, b: Point, c: Point) {
  const x = b.x - a.x,
    y = b.y - a.y,
    u = c.x - b.x,
    v = c.y - b.y
  return (Math.atan2(Math.abs(x * v - y * u), x * u + y * v) * 180) / Math.PI
}
export class Sampler {
  last: Reading
  prev?: Reading
  filtered: Node
  constructor(first: Reading) {
    this.last = first
    this.filtered = node(first, 'anchor')
  }
  next(p: Reading, o: Processing, z: number, end = false) {
    const dt = Math.max(0.1, p.time - this.last.time),
      d = dist(this.last, p) * z,
      speed = d / dt
    const sharp = this.prev && turn(this.prev, this.last, p) >= o.corner
    if (!end && (d < 1e-6 || (!sharp && d < o.sample * Math.min(2, 0.65 + speed * 0.24)))) return
    const weight =
      sharp || end ? 0 : Math.min(o.delay / (dt + o.delay), (o.amount * 0.009) / (1 + speed * 0.13))
    const result = node(
      { x: p.x + (this.filtered.x - p.x) * weight, y: p.y + (this.filtered.y - p.y) * weight },
      end ? 'anchor' : 'free',
    )
    this.prev = this.last
    this.last = p
    this.filtered = result
    return result
  }
}
// Reject reductions on crossing rings. Cap the sweep for adversarial long spans.
function simple(p: Node[]) {
  const edges = p
    .map((a, i) => {
      const b = p[(i + 1) % p.length]!
      return {
        a,
        b,
        i,
        x: Math.min(a.x, b.x),
        r: Math.max(a.x, b.x),
        y: Math.min(a.y, b.y),
        d: Math.max(a.y, b.y),
      }
    })
    .sort((a, b) => a.x - b.x)
  const live = new Set<(typeof edges)[number]>()
  let budget = 3000000
  for (const e of edges) {
    for (const f of live) {
      if (--budget < 0) return false
      if (f.r < e.x) {
        live.delete(f)
        continue
      }
      const gap = Math.abs(e.i - f.i)
      if (gap === 1 || gap === p.length - 1 || f.d < e.y || e.d < f.y) continue
      if (
        cross(e.a, e.b, f.a) * cross(e.a, e.b, f.b) <= 0 &&
        cross(f.a, f.b, e.a) * cross(f.a, f.b, e.b) <= 0
      )
        return false
    }
    live.add(e)
  }
  return true
}
export function processPath(points: Node[], o: Processing) {
  if (points.length < 3 || (!o.smooth && !o.simplify) || !simple(points)) return points
  const keep = new Uint8Array(points.length)
  const p = points.map((v, i) => {
    const a = points[i - 1],
      b = points[i + 1]
    if (
      !a ||
      !b ||
      (v.k !== 'smooth' && (v.k !== 'free' || b.k === 'line' || turn(a, v, b) >= o.corner))
    ) {
      keep[i] = 1
      return v
    }
    if (v.k === 'smooth') keep[i] = 1
    const x = (a.x + b.x) / 2 - v.x,
      y = (a.y + b.y) / 2 - v.y
    const w = Math.min(o.smooth / 100, o.deviation / (Math.hypot(x, y) || 1))
    return w ? { ...v, x: v.x + x * w, y: v.y + y * w } : v
  })
  if (o.simplify) {
    const stack: number[] = []
    for (let i = 1, a = 0; i < p.length; i++)
      if (keep[i]) {
        if (i > a + 1) stack.push(a, i)
        a = i
      }
    let budget = 4000000
    while (stack.length) {
      const b = stack.pop()!,
        a = stack.pop()!
      let m = -1,
        d = o.simplify
      for (let i = a + 1; i < b; i++) {
        if (--budget < 0) return points
        const v = p[i]!,
          offset = dist(v, foot(v, p[a]!, p[b]!))
        if (offset > d) {
          d = offset
          m = i
        }
      }
      if (m !== -1) {
        keep[m] = 1
        stack.push(a, m, m, b)
      }
    }
  }
  const result = o.simplify ? p.filter((_, i) => keep[i]) : p
  return valid(result) && simple(result) ? result : points
}
