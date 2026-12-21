import type { Point, Bounds, Size } from '../../core/types/geometry'
import { node, dist, type Node } from '../lasso/path'
import { Atlas, Cache, windowBox, type Read } from './atlas'
import { index, LiveWire, snap } from './solver'
import type { Span } from './model'
import type { Tracking } from './settings'
import { visualize, type View } from './preview'
export type Query = {
  doc: Size
  revision: number
  o: Tracking
  radius: number
  start?: Node
  end: Point
  exact?: boolean
  preview?: { box: Bounds; view: View; color: string }
}
export type Stats = {
  ms: number
  hits: number
  misses: number
  bytes: number
  peak: number
  visited: number
  reused: boolean
  scale: number
}
export type Frame = { box: Bounds; scale: number; pixels: Uint8ClampedArray }
export type Result = Span & { stats: Stats; target: Point; region: Bounds; frame?: Frame }
const scaled = (p: Point, n: number) => ({ x: p.x / n, y: p.y / n })
export function resolution(length: number, r: number) {
  let n = 1
  while (length / n > 176 || r / n > 100) n *= 2
  return n
}
export function region(size: Size, a: Point, b: Point, r: number) {
  const pad = Math.max(15, Math.ceil(r) + 6)
  const x = Math.round(a.x / 64) * 64,
    y = Math.round(a.y / 64) * 64
  const d = Math.max(Math.abs(x - b.x), Math.abs(y - b.y)) + pad
  const half = d <= 96 ? 96 : d <= 160 ? 160 : Math.ceil(d / 64) * 64
  if (half > 192)
    return windowBox(
      size,
      Math.min(a.x, b.x) - pad,
      Math.min(a.y, b.y) - pad,
      Math.abs(a.x - b.x) + 2 * pad,
      Math.abs(a.y - b.y) + 2 * pad,
    )
  return windowBox(size, x - half, y - half, 2 * half, 2 * half)
}
export class Engine {
  cache = new Cache()
  live = new LiveWire()
  clear() {
    this.cache.clear()
    this.live = new LiveWire()
  }
  async run(q: Query, read: Read, signal: AbortSignal): Promise<Result> {
    const { doc, revision, o, start, end, preview } = q
    const now = performance.now(),
      cache = this.cache
    const radius = Math.min(q.radius, Math.hypot(doc.width, doc.height))
    const length = start ? dist(start, end) : 0
    const level = resolution(length, radius)
    let area: Bounds = { x: 0, y: 0, ...doc },
      frame: Frame | undefined,
      scale = level,
      reused = false
    const atlas = (step: number) => new Atlas(doc, step, o, cache, read)
    const local = async (
      first: Node | undefined,
      p: Point,
      step: number,
      r: number,
      exact = false,
    ): Promise<Span> => {
      const a = atlas(step),
        cursor = scaled(p, step),
        root = first ? scaled(first, step) : undefined
      const box = region(a.size, root ?? cursor, cursor, r / step)
      area = {
        x: box.x * step,
        y: box.y * step,
        width: box.width * step,
        height: box.height * step,
      }
      const map = await a.read(box, revision, signal)
      const target = exact
        ? { point: cursor, id: index(map, cursor), confidence: map.score[index(map, cursor)]! }
        : snap(map, cursor, r / step, o, root)
      const finish = node(target.point, 'anchor')
      if (!root)
        return {
          points: [finish],
          confidence: target.confidence,
          visited: 0,
          cost: 0,
          limited: target.confidence < o.weak,
          gap: 0,
        }
      const before = this.live.tree
      const result = await this.live.solve(map, node(root, 'anchor'), finish, target.id, o, signal)
      reused = before === this.live.tree
      return result
    }
    let path: Span
    if (preview) {
      const b = preview.box
      scale = 1
      while (Math.max(b.width, b.height) / scale > 512) scale *= 2
      const a = atlas(scale),
        box = windowBox(a.size, b.x / scale, b.y / scale, b.width / scale, b.height / scale)
      const map = await a.read(box, revision, signal)
      frame = { box, scale, pixels: visualize(map, preview.view, preview.color) }
      path = { points: [], visited: 0, confidence: 0, limited: false, cost: 0, gap: 0 }
    } else {
      path = await local(start, end, level, radius, q.exact)
      if (level > 1) {
        const rough = path.points.map((p) => node(scaled(p, 1 / level), 'anchor'))
        const points: Node[] = start ? [start] : []
        let a = start,
          confidence = 0,
          gap = 0,
          visited = path.visited,
          cost = 0,
          limited = false,
          n = 0
        const narrow = Math.min(40, Math.max(3, Math.min(radius, level * 3)))
        // Verify each section at source resolution. Coarse vertices are only waypoints.
        const run = async (p: Point, last: boolean) => {
          signal.throwIfAborted()
          const part = await local(a, p, 1, narrow, last && q.exact)
          points.push(...part.points.slice(a ? 1 : 0))
          a = part.points.at(-1)
          n++
          confidence += part.confidence
          gap = Math.max(gap, part.gap)
          cost += part.cost
          visited += part.visited
          limited ||= part.limited
        }
        const deadline = performance.now() + 3500
        let previous = start
        if (start)
          for (const p of rough.slice(1, -1)) {
            if (previous && dist(previous, p) < 104) continue
            if (performance.now() > deadline) break
            await run(p, false)
            previous = p
          }
        const target = rough.at(-1) ?? end
        if (a && dist(a, target) > 180) {
          const from = a,
            pieces = Math.ceil(dist(a, target) / 110)
          for (let i = 1; i < pieces; i++) {
            if (performance.now() > deadline) break
            await run(
              {
                x: from.x + ((target.x - from.x) * i) / pieces,
                y: from.y + ((target.y - from.y) * i) / pieces,
              },
              false,
            )
          }
        }
        if (a && dist(a, target) > 200) {
          points.push(node(end, 'anchor'))
          limited = true
          gap = dist(a, end)
        } else await run(q.exact ? end : target, true)
        path = { points, confidence: confidence / Math.max(1, n), gap, visited, cost, limited }
      }
    }
    return {
      ...path,
      target: path.points.at(-1) ?? end,
      region: area,
      frame,
      stats: {
        ms: performance.now() - now,
        hits: cache.hits,
        misses: cache.misses,
        bytes: cache.bytes,
        peak: cache.peak,
        visited: path.visited,
        reused,
        scale,
      },
    }
  }
}
