import type { Point, Bounds } from '../../core/types/geometry'
import { intersects, intersection, expand } from '../render/regions'
import { edge, span, alphaAt, type Item, type ObjectBounds } from './bounds'
import { sub, pt, length, type Quad } from '../transform/matrix'
export type Axis = 'x' | 'y'
type Feature = { value: number; f: number; target: ObjectBounds }
function compare(a: Feature, b: Feature) {
  return a.value - b.value || a.target.order - b.target.order || a.f - b.f
}
function lower(v: Feature[], value: number) {
  let i = 0,
    j = v.length
  while (i < j) {
    const mid = (i + j) >> 1
    if (v[mid]!.value < value) i = mid + 1
    else j = mid
  }
  return i
}
export class SpatialIndex {
  readonly axes: { x: Feature[]; y: Feature[] } = { x: [], y: [] }
  readonly boxes = new Map<string, ObjectBounds>()
  private cells = new Map<string, Set<string>>()
  private large = new Set<string>()
  constructor(
    items: ObjectBounds[] = [],
    readonly side = 192,
  ) {
    for (const item of items) this.insert(item, false)
    for (const axis of Object.values(this.axes)) axis.sort(compare)
  }
  private keys(b: Bounds) {
    const x = Math.floor(b.x / this.side),
      y = Math.floor(b.y / this.side),
      r = Math.floor((b.x + b.width) / this.side),
      end = Math.floor((b.y + b.height) / this.side)
    if ((r - x + 1) * (end - y + 1) > 256) return
    const cells: string[] = []
    for (let i = x; i <= r; i++) for (let j = y; j <= end; j++) cells.push(i + ',' + j)
    return cells
  }
  private insert(item: ObjectBounds, sorted: boolean) {
    this.boxes.set(item.id, item)
    for (const k of ['x', 'y'] as const)
      for (const f of [0, 0.5, 1]) {
        const value = edge(item.box, k, f),
          v = this.axes[k],
          entry = { value, f, target: item }
        if (sorted) v.splice(lower(v, value), 0, entry)
        else v.push(entry)
      }
    const keys = this.keys(item.box)
    if (!keys) this.large.add(item.id)
    else
      for (const cell of keys) {
        if (!this.cells.has(cell)) this.cells.set(cell, new Set())
        this.cells.get(cell)!.add(item.id)
      }
  }
  update(id: string, next?: ObjectBounds) {
    const old = this.boxes.get(id)
    if (old) {
      this.boxes.delete(id)
      this.large.delete(id)
      for (const cell of this.keys(old.box) ?? []) {
        const set = this.cells.get(cell)!
        set.delete(id)
        if (!set.size) this.cells.delete(cell)
      }
      for (const k of ['x', 'y'] as const)
        this.axes[k] = this.axes[k].filter((v) => v.target !== old)
    }
    if (next) this.insert(next, true)
  }
  axis(k: Axis, n: number, t: number) {
    const v = this.axes[k],
      start = lower(v, n - t)
    const out: Feature[] = []
    for (let i = start; i < v.length && v[i]!.value <= n + t; i++) out.push(v[i]!)
    return out
  }
  query(b: Bounds) {
    const keys = this.keys(b)
    if (!keys) return Array.from(this.boxes.values()).filter((v) => intersects(b, v.box))
    const ids = new Set(this.large)
    for (const cell of keys) for (const id of this.cells.get(cell) ?? []) ids.add(id)
    return Array.from(ids, (id) => this.boxes.get(id)!).filter((v) => intersects(b, v.box))
  }
}
export function clearance(a: Bounds, b: Bounds, k: Axis) {
  const w = span(k)
  return Math.max(b[k] - a[k] - a[w], a[k] - b[k] - b[w])
}
export function separates(a: Quad, b: Quad) {
  for (const quad of [a, b])
    for (const [i, p] of quad.entries()) {
      const d = sub(quad[(i + 1) % 4]!, p),
        size = length(d)
      if (size < 1e-10) continue
      const project = (v: Point) => (v.y * d.x - v.x * d.y) / size
      const x = a.map(project),
        y = b.map(project)
      if (Math.max(...x) <= Math.min(...y) + 1e-9 || Math.max(...y) <= Math.min(...x) + 1e-9)
        return true
    }
  return false
}
function pixelOverlap(a: Item, b: Item, threshold: number) {
  const shared = intersection(a.box, b.box)
  const x = Math.floor(shared.x),
    y = Math.floor(shared.y)
  if (shared.width * shared.height > 16000000) throw Error('tooLarge')
  const left = a.members.map(alphaAt),
    right = b.members.map(alphaAt)
  for (let j = y; j < shared.y + shared.height; j++)
    for (let i = x; i < shared.x + shared.width; i++) {
      const q = pt(i + 0.5, j + 0.5)
      if (left.some((read) => read(q) >= threshold) && right.some((read) => read(q) >= threshold))
        return true
    }
  return false
}
export function collisions(
  items: Item[],
  gap = 0,
  mode: 'box' | 'quad' | 'alpha' = 'box',
  threshold = 1,
) {
  const index = new SpatialIndex(items),
    ids = new Set<string>()
  let count = 0
  for (const a of items) {
    for (const other of index.query(expand(a.box, gap))) {
      const b = other as Item
      if (b.order <= a.order) continue
      const dx = clearance(a.box, b.box, 'x'),
        dy = clearance(a.box, b.box, 'y')
      if (dx >= 0 || dy >= 0) {
        if (Math.hypot(Math.max(0, dx), Math.max(0, dy)) >= gap) continue
      } else if (
        (mode === 'quad' && separates(a.quad, b.quad)) ||
        (mode === 'alpha' && !pixelOverlap(a, b, threshold))
      )
        continue
      count++
      for (const item of [a, b]) for (const r of item.roots) ids.add(r.id)
    }
  }
  return { ids: [...ids], count }
}
