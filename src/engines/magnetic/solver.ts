import type { Point } from '../../core/types/geometry'
import type { Tracking } from './settings'
import type { Features } from './edges'
import { clamp } from './edges'
import { dist, node, type Node } from '../lasso/path'
import type { Span } from './model'

export class MinHeap {
  ids: Int32Array
  position: Int32Array
  length = 0
  constructor(readonly values: Float64Array) {
    this.ids = new Int32Array(values.length + 1)
    this.position = new Int32Array(values.length)
  }
  less(a: number, b: number) {
    const v = this.values
    return v[a]! < v[b]! || (v[a] === v[b] && a < b)
  }
  set(i: number, k: number) {
    this.ids[i] = k
    this.position[k] = i
  }
  decrease(k: number) {
    let i = this.position[k] || ++this.length
    while (i > 1 && this.less(k, this.ids[i >> 1]!)) {
      this.set(i, this.ids[i >> 1]!)
      i >>= 1
    }
    this.set(i, k)
  }
  take() {
    const first = this.ids[1]!,
      last = this.ids[this.length--]!
    this.position[first] = 0
    if (this.length) {
      let i = 1
      while (2 * i <= this.length) {
        let j = i * 2
        if (j < this.length && this.less(this.ids[j + 1]!, this.ids[j]!)) j++
        if (!this.less(this.ids[j]!, last)) break
        this.set(i, this.ids[j]!)
        i = j
      }
      this.set(i, last)
    }
    return first
  }
}
export function index(m: Features, p: Point) {
  const { x, y, width: w, height: h } = m.box
  return clamp(Math.floor(p.y - y), h - 1) * w + clamp(Math.floor(p.x - x), w - 1)
}
export function refined(m: Features, i: number) {
  const { width: w, x, y } = m.box,
    u = i % w,
    v = Math.floor(i / w)
  const p = { x: x + u + 0.5, y: y + v + 0.5 }
  if (!m.ridge[i]) return p
  const d = m.direction[i]!,
    a = Math.cos(d),
    b = Math.sin(d)
  const dx = Math.round(a),
    dy = Math.round(b),
    step = dy * w + dx
  if (u === 0 || u === w - 1 || !v || v === m.box.height - 1) return p
  const left = m.magnitude[i - step]!,
    right = m.magnitude[i + step]!,
    mid = m.magnitude[i]!,
    den = 2 * mid - left - right
  if (den > 1e-6) {
    const t = Math.max(-0.5, Math.min(0.5, (0.5 * (right - left)) / den))
    p.x += dx * t
    p.y += dy * t
  }
  return p
}
export function snap(m: Features, p: Point, r: number, o: Tracking, prior?: Point) {
  const { width: w, x, y, height: h } = m.box
  let best = 0,
    id = -1,
    q = p
  const strength = o.sensitivity / 100,
    stability = o.stability / 100
  const l = Math.max(0, Math.floor(p.x - r - x - 1)),
    top = Math.max(0, Math.floor(p.y - r - y - 1))
  const end = Math.min(w, Math.ceil(p.x + r - x + 1)),
    bottom = Math.min(h, Math.ceil(p.y + r - y + 1))
  for (let j = top; j < bottom; j++)
    for (let u = l; u < end; u++) {
      const i = j * w + u,
        score = m.score[i]!
      if (!score || !m.ridge[i]) continue
      const candidate = refined(m, i),
        d = dist(candidate, p)
      if (d > r) continue
      let turn = 0
      if (prior) {
        const ax = candidate.x - prior.x,
          ay = candidate.y - prior.y,
          n = Math.hypot(ax, ay),
          theta = m.direction[i]!
        if (n > 2) turn = Math.abs(ax * Math.cos(theta) + ay * Math.sin(theta)) / n
      }
      const value =
        score * (0.55 + strength) - (d / r) * (1.1 - 0.45 * strength) - turn * 0.23 * stability
      if (value > best) {
        q = candidate
        best = value
        id = i
      }
    }
  return { point: q, id: id < 0 ? index(m, p) : id, confidence: id < 0 ? 0 : m.score[id]! }
}
export function arcCost(m: Features, i: number, j: number, dx: number, dy: number, o: Tracking) {
  const len = dx && dy ? Math.SQRT2 : 1,
    theta = m.direction[j]!,
    s = m.score[j]!
  const alignment = s
    ? 1 - Math.min(1, Math.abs(dy * Math.cos(theta) - dx * Math.sin(theta)) / len)
    : 0
  const bend = s && m.score[i] ? 1 - Math.abs(Math.cos(theta - m.direction[i]!)) : 0
  return (
    len *
    ((m.cost[i]! + m.cost[j]!) * 0.5 +
      alignment * s * o.direction * 0.018 +
      bend * o.stability * 0.004)
  )
}
// Indexed heap with decrease-key. Expand the goal too so the frontier is reusable.
export class SearchTree {
  distances: Float64Array
  previous: Int32Array
  settled: Uint8Array
  queue: MinHeap
  visited = 0
  constructor(
    readonly w: number,
    readonly h: number,
    readonly start: number,
    readonly cost: (a: number, b: number, x: number, y: number) => number,
  ) {
    const n = w * h
    this.distances = new Float64Array(n).fill(Infinity)
    this.previous = new Int32Array(n).fill(-1)
    this.settled = new Uint8Array(n)
    this.queue = new MinHeap(this.distances)
    this.distances[start] = 0
    this.queue.decrease(start)
  }
  expand(goal: number, budget = Infinity) {
    const { queue: q, distances: d, settled, previous, w, h } = this
    while (!settled[goal] && q.length && budget-- > 0) {
      const i = q.take(),
        x = i % w,
        y = (i / w) | 0
      settled[i] = 1
      this.visited++
      for (let dy = y ? -1 : 0; dy <= (y === h - 1 ? 0 : 1); dy++)
        for (let dx = x ? -1 : 0; dx <= (x === w - 1 ? 0 : 1); dx++) {
          const j = i + dy * w + dx
          if (settled[j]) continue
          const alt = d[i]! + this.cost(i, j, dx, dy)
          if (alt < d[j]!) {
            d[j] = alt
            previous[j] = i
            q.decrease(j)
          }
        }
    }
    return !!settled[goal]
  }
  path(goal: number) {
    if (!this.settled[goal]) return []
    const ids: number[] = []
    for (let i = goal; i !== -1; i = this.previous[i]!) ids.push(i)
    return ids.reverse()
  }
}
export function trace(
  m: Features,
  tree: SearchTree,
  start: Point,
  goal: number,
  end: Point,
  o: Tracking,
): Span {
  const ids = tree.path(goal),
    points: Node[] = [node(start, 'anchor')]
  let total = 0,
    gap = 0,
    run = 0
  for (const [j, i] of ids.entries()) {
    const f = m.score[i]!
    total += f
    if (f < o.weak) {
      run +=
        j && Math.abs(i - ids[j - 1]!) !== 1 && Math.abs(i - ids[j - 1]!) !== m.box.width
          ? Math.SQRT2
          : 1
      gap = Math.max(run, gap)
    } else run = 0
    if (j && j < ids.length - 1) {
      const p = refined(m, i)
      if (dist(p, points.at(-1)!) > 1e-6) points.push(node(p, 'free'))
    }
  }
  const confidence = total / Math.max(1, ids.length)
  const limited = gap > o.gap || confidence < o.weak
  if (!ids.length || gap > o.gap) points.length = 1
  if (dist(start, end) > 1e-6) points.push(node(end, 'anchor'))
  return { points, cost: tree.distances[goal]!, confidence, gap, visited: tree.visited, limited }
}
export const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
export class LiveWire {
  tree?: SearchTree
  map?: Features
  key = ''
  async solve(
    m: Features,
    a: Node,
    b: Point,
    goal: number,
    o: Tracking,
    signal: AbortSignal,
  ): Promise<Span> {
    const start = index(m, a),
      key = [start, o.direction, o.stability].join(':')
    if (!this.tree || this.map !== m || this.key !== key) {
      this.map = m
      this.key = key
      this.tree = new SearchTree(m.box.width, m.box.height, start, (i, j, x, y) =>
        arcCost(m, i, j, x, y, o),
      )
    }
    const tree = this.tree,
      deadline = performance.now() + 1200
    while (!tree.expand(goal, 8192)) {
      signal.throwIfAborted()
      if (!tree.queue.length || performance.now() > deadline)
        return {
          points: [a, node(b, 'anchor')],
          confidence: 0,
          visited: tree.visited,
          cost: Infinity,
          gap: dist(a, b),
          limited: true,
        }
      await tick()
    }
    return trace(m, tree, a, goal, b, o)
  }
}
