import type { Point } from '../../core/types/geometry'
import { dist, foot, node, type Node } from '../lasso/path'
import { pin, type Anchor, type Span, type Wire } from './model'
import type { Tracking } from './settings'

export function add(w: Wire, s: Span, kind: Anchor['kind'], o: Tracking, closing = false): Wire {
  const anchors = w.magnetic.anchors.slice(),
    points = w.points.slice()
  const end = s.points.at(-1)
  if (!end) return w
  const from = points.length ? 1 : 0
  if (points.length && dist(end, points.at(-1)!) < 1e-6 && !closing) return w
  for (const p of s.points.slice(from, closing ? -1 : undefined)) points.push(p)
  if (closing) {
    anchors[0] = { ...anchors[0]!, mode: o.mode, confidence: s.confidence }
  } else anchors.push(pin(points.length - 1, anchors.length ? kind : 'start', o.mode, s.confidence))
  return { closed: closing, points, magnetic: { ...w.magnetic, anchors, settings: o } }
}
export function straight(start: Node | undefined, end: Point, via: Node[] = []): Span {
  return {
    points: [...(start ? [start] : []), ...via, node(end, 'anchor')],
    confidence: 1,
    cost: 0,
    limited: false,
    gap: 0,
    visited: 0,
  }
}
export function automatic(previous: Span | undefined, next: Span, o: Tracking, motion: number) {
  if (
    !o.auto ||
    !previous ||
    previous.limited ||
    next.limited ||
    motion < 3 ||
    o.mode !== 'mgTrack' ||
    next.confidence < o.weak
  )
    return
  const spacing = Math.round(8 + (0.01 * (100 - o.frequency)) ** 1.4 * 92)
  let length = 0,
    bend = 0
  for (let i = 1; i < Math.min(previous.points.length, next.points.length - 4); i++) {
    const p = next.points[i]!
    if (dist(p, previous.points[i]!) > 1.25) break
    length += dist(p, next.points[i - 1]!)
    if (i >= 6 && i % 3 === 0) {
      const a = next.points[i - 6]!,
        b = next.points[i - 3]!
      const cosine =
        ((b.x - a.x) * (p.x - b.x) + (b.y - a.y) * (p.y - b.y)) /
        Math.max(0.001, dist(a, b) * dist(b, p))
      bend = Math.max(bend, Math.min(1, 1 - cosine))
    }
    const interval = Math.max(8, spacing * (1 - 0.32 * bend))
    if (length >= interval && motion >= interval * 0.55) {
      const points = next.points.slice(0, i + 1)
      points[i] = node(p, 'anchor')
      return { ...next, points }
    }
  }
}
export function hitAnchor(w: Wire, p: Point, r: number) {
  let id = -1
  for (const [i, a] of w.magnetic.anchors.entries()) {
    const d = dist(p, w.points[a.index]!)
    if (d <= r) {
      r = d
      id = i
    }
  }
  return id
}
export function hitSegment(w: Wire, p: Point, r: number) {
  let index = -1,
    end = -1,
    point = p,
    k = 1
  const anchors = w.magnetic.anchors
  for (let i = 1; i < w.points.length + (w.closed ? 1 : 0); i++) {
    if (anchors[k] && anchors[k]!.index < i) k++
    const q = foot(p, w.points[i - 1]!, w.points[i % w.points.length]!),
      d = dist(q, p)
    if (d < r) {
      index = i
      point = q
      end = k % anchors.length
      r = d
    }
  }
  return { index, end, point }
}
export function patch(w: Wire, i: number, change: Partial<Anchor>): Wire {
  const anchors = w.magnetic.anchors.map((a, j) => (i === j ? { ...a, ...change } : a))
  return { ...w, magnetic: { ...w.magnetic, anchors } }
}
export function insert(w: Wire, h: ReturnType<typeof hitSegment>): Wire {
  if (h.index < 1 || w.magnetic.anchors[h.end]?.fixed) return w
  const points = w.points.slice(),
    anchors = w.magnetic.anchors.map((a) => ({ ...a }))
  const k = [h.index - 1, h.index % points.length].find((i) => dist(points[i]!, h.point) < 0.001)
  if (k !== undefined && anchors.some((a) => a.index === k)) return w
  if (k === undefined) {
    points.splice(h.index, 0, node(h.point, 'anchor'))
    for (const a of anchors) if (a.index >= h.index) a.index++
  } else points[k] = node(h.point, 'anchor')
  anchors.splice(h.end || anchors.length, 0, pin(k ?? h.index, 'corrected', anchors[h.end]!.mode))
  return { ...w, points, magnetic: { ...w.magnetic, anchors } }
}
type Part = { anchor: Anchor; point: Node; via: Node[] }
export function unpack(w: Wire): Part[] {
  const a = w.magnetic.anchors
  return a.map((v, i) => ({
    anchor: v,
    point: w.points[v.index]!,
    via: i
      ? w.points.slice(a[i - 1]!.index + 1, v.index)
      : w.closed
        ? w.points.slice(a.at(-1)!.index + 1)
        : [],
  }))
}
export function pack(w: Wire, runs: Part[]): Wire {
  const points: Node[] = [],
    anchors: Anchor[] = []
  for (const [i, v] of runs.entries()) {
    if (i) for (const p of v.via) points.push(p)
    anchors.push({ ...v.anchor, index: points.length, kind: i ? v.anchor.kind : 'start' })
    points.push(v.point)
  }
  if (w.closed) for (const p of runs[0]!.via) points.push(p)
  return { ...w, points, magnetic: { ...w.magnetic, anchors } }
}
export type Change = 'move' | 'delete' | 'redo' | 'line' | 'free'
export type Route = (a: Node, b: Node) => Promise<Span>
export async function correct(
  w: Wire,
  id: number,
  action: Change,
  solve: Route,
  point?: Point,
  via: Node[] = [],
) {
  const runs = unpack(w),
    p = runs[id]
  if (!p) return w
  const shift = action === 'move' || action === 'delete'
  const after = runs[(id + 1) % runs.length]
  if (p.anchor.fixed || (shift && (p.anchor.locked || after?.anchor.fixed))) throw Error('mgLocked')
  if (action === 'move' && point) {
    p.point = node(point, 'anchor')
    if (id) p.anchor = { ...p.anchor, kind: 'corrected' }
  }
  if (action === 'delete') {
    if (runs.length <= (w.closed ? 3 : 1)) throw Error('lpInvalid')
    runs.splice(id, 1)
    if (id === 0 && !w.closed) runs[0]!.via = []
  }
  for (const i of action === 'move' ? [id, (id + 1) % runs.length] : [id % runs.length]) {
    if (i === 0 && !w.closed) continue
    const run = runs[i]!,
      prev = runs[(i + runs.length - 1) % runs.length]!
    if (action === 'line' || action === 'free' || (shift && run.anchor.mode !== 'mgTrack')) {
      if (action === 'free') {
        run.via = via
        run.anchor = { ...run.anchor, mode: 'lpFree', confidence: 1 }
      } else if (action === 'line' || action === 'delete') {
        run.via = []
        run.anchor = { ...run.anchor, mode: 'lpPoly', confidence: 1 }
      }
      continue
    }
    const span = await solve(prev.point, run.point)
    run.via = span.points.slice(1, -1)
    run.anchor = { ...run.anchor, confidence: span.confidence, mode: 'mgTrack' }
  }
  return pack(w, runs)
}
