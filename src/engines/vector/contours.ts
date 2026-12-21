import type { Point } from '../../core/types/geometry'
import { at, type Mask } from '../selection/mask'
import { pt, sub, add, length, identity } from '../transform/matrix'
import { dist, foot } from '../lasso/path'
import { type Part, type Path, anchor, component, path } from './model'
import { outline, auto, times, mix } from './bezier'
import { contains, operands } from './raster'

type Edge = { a: Point; b: Point }
const key = (p: Point) => Math.round(p.x * 1e6) + ',' + Math.round(p.y * 1e6)
const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x
function fail(): never {
  throw Error('vxUnsupported')
}
function loops(edges: Edge[], touch = false) {
  const graph = new Map<string, Edge[]>()
  for (const e of edges) {
    const k = key(e.a),
      prev = graph.get(k) ?? []
    if (!touch && prev.length) fail()
    prev.push(e)
    graph.set(k, prev)
  }
  const result: Point[][] = []
  while (graph.size) {
    const start = graph.keys().next().value!,
      list: Point[] = []
    let node = start,
      prev: Point | undefined
    do {
      const candidates = graph.get(node)
      if (!candidates?.length) fail()
      // At a diagonal raster contact follow the right-hand edge of the same island.
      const dir = prev
      const i =
        dir && candidates.length > 1
          ? candidates.findIndex((e) => cross(dir, sub(e.b, e.a)) > 0)
          : 0
      const e = candidates.splice(Math.max(i, 0), 1)[0]!
      if (!candidates.length) graph.delete(node)
      list.push(e.a)
      prev = sub(e.b, e.a)
      node = key(e.b)
    } while (node !== start)
    if (list.length >= 3) result.push(list)
    if (result.length > 2048) fail()
  }
  return result
}
// Planar arrangement of flattened curve edges. Classify each atomic span by
// the filled region on its two sides. No pixel mask is used to build a merge.
export function merge(p: Path, tolerance = 0.15): Path {
  if (!p.parts.length || p.parts.some((s) => !s.closed)) fail()
  if (p.parts.length === 1) return p
  const ops = operands(p, identity, tolerance)
  const segments = ops
    .flatMap((o) =>
      o.loops.flatMap((a) => a.map((v, i) => ({ a: v, b: a[(i + 1) % a.length]!, cuts: [0, 1] }))),
    )
    .filter((e) => dist(e.a, e.b) > 1e-7)
  if (segments.length > 2400) fail()
  let total = 0
  for (let i = 0; i < segments.length; i++)
    for (let j = i + 1; j < segments.length; j++) {
      const a = segments[i]!,
        b = segments[j]!,
        u = sub(a.b, a.a),
        v = sub(b.b, b.a),
        w = sub(b.a, a.a),
        det = cross(u, v)
      if (Math.abs(det) < 1e-10) {
        if (Math.abs(cross(w, u)) < 1e-8)
          for (const [s, t] of [
            [a, b],
            [b, a],
          ] as const) {
            const d = sub(t.b, t.a)
            for (const q of [s.a, s.b]) {
              const x = Math.abs(d.x) > Math.abs(d.y) ? (q.x - t.a.x) / d.x : (q.y - t.a.y) / d.y
              if (x > 0 && x < 1) t.cuts.push(x)
            }
          }
        continue
      }
      const x = cross(w, v) / det,
        y = cross(w, u) / det
      if (x >= 0 && x <= 1 && y >= 0 && y <= 1) {
        a.cuts.push(x)
        b.cuts.push(y)
        if (++total > 16000) fail()
      }
    }
  const edges = new Map<string, Edge>()
  for (const s of segments) {
    s.cuts.sort((a, b) => a - b)
    for (let i = 1; i < s.cuts.length; i++) {
      const a = mix(s.a, s.b, s.cuts[i - 1]!),
        b = mix(s.a, s.b, s.cuts[i]!),
        d = sub(b, a),
        m = mix(a, b, 0.5)
      if (length(d) < 1e-6) continue
      const n = times(pt(-d.y, d.x), Math.min(0.01, 1e-5 / length(d)))
      const pos = contains(ops, p.rule, add(m, n)),
        neg = contains(ops, p.rule, sub(m, n))
      if (pos === neg) continue
      const e = pos ? { a, b } : { a: b, b: a }
      edges.set(key(e.a) + '>' + key(e.b), e)
    }
  }
  const result = loops([...edges.values()])
  if (!result.length) fail()
  return {
    ...p,
    parts: result.map((loop) =>
      component(
        loop.map((p) => anchor(p)),
        true,
      ),
    ),
    revision: p.revision + 1,
    rule: 'nonzero',
  }
}
export type Trace = {
  tolerance: number
  threshold: number
  smooth: number
  corners: boolean
  minimum: number
  holes: boolean
}
export const traceDefaults: Trace = {
  tolerance: 1,
  threshold: 128,
  smooth: 35,
  corners: true,
  minimum: 2,
  holes: true,
}
function simplify(poly: Point[], threshold: number) {
  const last = poly.length - 1,
    keep = new Set([0, last]),
    queue = [[0, last]]
  while (queue.length) {
    const [i, j] = queue.pop() as [number, number]
    let best = threshold,
      index = 0
    for (let k = i + 1; k < j; k++) {
      const a = poly[k]!,
        d = dist(a, foot(a, poly[i]!, poly[j]!))
      if (d > best) {
        best = d
        index = k
      }
    }
    if (index) {
      keep.add(index)
      queue.push([i, index], [index, j])
    }
  }
  return poly.filter((_, i) => keep.has(i))
}
export function trace(mask: Mask, o: Trace, name: string) {
  const edges: Edge[] = []
  const solid = (x: number, y: number) => at(mask, x, y) >= o.threshold
  const { x, y, width, height } = mask.box
  for (let j = y; j < y + height; j++)
    for (let i = x; i < x + width; i++) {
      if (!solid(i, j)) continue
      if (!solid(i, j - 1)) edges.push({ a: pt(i, j), b: pt(i + 1, j) })
      if (!solid(i + 1, j)) edges.push({ a: pt(i + 1, j), b: pt(i + 1, j + 1) })
      if (!solid(i, j + 1)) edges.push({ a: pt(i + 1, j + 1), b: pt(i, j + 1) })
      if (!solid(i - 1, j)) edges.push({ a: pt(i, j + 1), b: pt(i, j) })
      if (edges.length > 300000) throw Error('tooLarge')
    }
  let error = 0,
    total = 0
  const parts: Part[] = []
  for (const loop of loops(edges, true)) {
    const area = loop.reduce((n, a, i) => n + cross(a, loop[(i + 1) % loop.length]!), 0) / 2
    if (Math.abs(area) < o.minimum || (area < 0 && !o.holes)) continue
    const corners = loop.filter(
      (a, i) =>
        Math.abs(
          cross(
            sub(a, loop[(i + loop.length - 1) % loop.length]!),
            sub(loop[(i + 1) % loop.length]!, a),
          ),
        ) > 1e-8,
    )
    const simple = simplify([...corners, corners[0]!], o.tolerance).slice(0, -1)
    const list = simple.length >= 3 ? simple : corners
    if (list.length < 3) continue
    total += list.length
    if (total > 50000) throw Error('tooLarge')
    const part = auto(
      component(
        list.map((p, i) => {
          const a = sub(p, list[(i + list.length - 1) % list.length]!),
            b = sub(list[(i + 1) % list.length]!, p)
          const sharp = a.x * b.x + a.y * b.y < 0.5 * length(a) * length(b)
          return anchor(p, !o.smooth || (o.corners && sharp) ? 'corner' : 'smooth')
        }),
        true,
      ),
      o.smooth / 100,
    )
    const outlinePoints = outline(part, identity, 0.05)
    const stride = Math.max(1, Math.ceil((loop.length * outlinePoints.length) / 2e6))
    for (let i = 0; i < loop.length; i += stride) {
      const p = loop[i]!
      let best = Infinity,
        prev = outlinePoints.at(-1)!
      for (const q of outlinePoints) {
        best = Math.min(best, dist(p, foot(p, prev, q)))
        prev = q
      }
      error = Math.max(error, best)
    }
    parts.push(part)
  }
  if (!parts.length) throw Error('vxNeed')
  return { path: path(name, parts), error }
}
