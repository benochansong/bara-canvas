import type { Point } from '../../core/types/geometry'
import { type Path, type Part } from './model'
import { nearest, extent, pieces, type Cubic } from './bezier'
import { contains, operands } from './raster'
import { dist } from '../lasso/path'
export type Hit = {
  part: string
  index: number
  point: Point
  d: number
  anchor?: string
  handle?: 'in' | 'out'
  t?: number
  inside?: boolean
}
type Entry = { curve: Cubic; box: ReturnType<typeof extent>; part: Part; index: number }
// A sorted interval index prunes runs of disjoint curves without a grid
// allocation proportional to the document or the size of an off-canvas path.
type Index = { entries: Entry[]; end: Float64Array; rank: Map<Entry, number> }
const index = new WeakMap<Path, Index>()
function segments(p: Path, q: Point, r: number) {
  let v = index.get(p)
  if (!v) {
    const entries = p.parts.flatMap((part) =>
      pieces(part).map((curve, i) => ({ part, curve, box: extent(curve), index: i })),
    )
    const rank = new Map(entries.map((e, i) => [e, i]))
    entries.sort((a, b) => a.box.x - b.box.x)
    let max = -Infinity
    const end = Float64Array.from(entries, (e) => (max = Math.max(max, e.box.x + e.box.width)))
    v = { entries, rank, end }
    index.set(p, v)
  }
  const { entries, end, rank } = v
  let lo = 0,
    hi = entries.length
  while (lo < hi) {
    const i = (lo + hi) >>> 1
    if (end[i]! < q.x - r) lo = i + 1
    else hi = i
  }
  const list: Entry[] = []
  for (let i = lo; i < entries.length && entries[i]!.box.x <= q.x + r; i++) {
    const e = entries[i]!
    if (q.y + r >= e.box.y && q.y - r <= e.box.y + e.box.height && q.x - r <= e.box.x + e.box.width)
      list.push(e)
  }
  return list.sort((a, b) => rank.get(a)! - rank.get(b)!)
}
export function hit(
  p: Path,
  q: Point,
  z: number,
  selected: string[] = [],
  interior = false,
  skip = new Set<string>(),
): Hit | undefined {
  const parts = p.parts.slice().reverse()
  const active = new Set(selected)
  let best: Hit | undefined
  for (const handles of [true, false]) {
    if (handles && !active.size) continue
    for (const part of parts)
      for (let i = 0; i < part.anchors.length; i++) {
        const a = part.anchors[i]!
        if (skip.has(a.id) || (handles && !active.has(a.id))) continue
        for (const k of handles ? (['in', 'out'] as const) : [undefined]) {
          const point = k ? a[k] : a
          if (
            !point ||
            Math.abs(point.x - q.x) * z > 6 ||
            Math.abs(point.y - q.y) * z > 6 ||
            (k && dist(point, a) < 1e-8)
          )
            continue
          const d = dist(point, q)
          if (d * z <= 6 && d < (best?.d ?? Infinity))
            best = { part: part.id, index: i, point, d, anchor: a.id, handle: k }
        }
      }
    if (best) return best
  }
  const r = 5 / z,
    list = segments(p, q, r)
  for (let j = list.length - 1; j >= 0; j--) {
    const { curve, part, index: i } = list[j]!
    if (skip.has(part.anchors[i]!.id) || skip.has(part.anchors[(i + 1) % part.anchors.length]!.id))
      continue
    const n = nearest(curve, q)
    if (n.d <= r && n.d < (best?.d ?? Infinity)) best = { part: part.id, index: i, ...n }
  }
  if (best) return best
  if (interior)
    for (const s of parts)
      if (s.closed && contains(operands({ ...p, parts: [s] }), p.rule, q))
        return { part: s.id, index: 0, inside: true, point: q, d: 0 }
}
