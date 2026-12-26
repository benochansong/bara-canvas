import { type Color } from '../math'
import { mix as blend, ramp } from '../mix'
import { add, sub, pt, length } from '../../../engines/transform/matrix'
import { split, evaluate, mix, times, type Cubic } from '../../../engines/vector/bezier'
import type { Point, Size } from '../../types/geometry'
import type { Mesh, Node } from './model'
export const at = (m: Mesh, x: number, y: number) => m.nodes[y * m.cols + x]!
export function grid(rows: number, cols: number, colors: Color[]): Mesh {
  const w = 1 / (cols - 1),
    h = 1 / (rows - 1)
  const nodes = Array.from({ length: rows * cols }, (_, i): Node => {
    const x = (i % cols) * w,
      y = Math.floor(i / cols) * h
    return {
      x,
      y,
      id: crypto.randomUUID(),
      mode: 'Smooth',
      locked: false,
      left: pt(-w / 3, 0),
      right: pt(w / 3, 0),
      up: pt(0, -h / 3),
      down: pt(0, h / 3),
      color: ramp(colors, 0.64 * x + 0.36 * y, 'oklab'),
    }
  })
  return { rows, cols, nodes }
}
export const edge = (a: Node, b: Node, vertical = false): Cubic => [
  a,
  add(a, vertical ? a.down : a.right),
  add(b, vertical ? b.up : b.left),
  b,
]
export function patch(m: Mesh, x: number, y: number) {
  const a = at(m, x, y),
    b = at(m, x + 1, y),
    c = at(m, x, y + 1),
    d = at(m, x + 1, y + 1)
  const top = edge(a, b),
    bottom = edge(c, d),
    left = edge(a, c, true),
    right = edge(b, d, true)
  const point = (u: number, v: number) => {
    if (v === 0) return evaluate(top, u)
    if (v === 1) return evaluate(bottom, u)
    if (u === 0) return evaluate(left, v)
    if (u === 1) return evaluate(right, v)
    return sub(
      add(
        mix(evaluate(top, u), evaluate(bottom, u), v),
        mix(evaluate(left, v), evaluate(right, v), u),
      ),
      mix(mix(a, b, u), mix(c, d, u), v),
    )
  }
  const color = (u: number, v: number) =>
    blend(blend(a.color, b.color, u), blend(c.color, d.color, u), v)
  return { point, color, edges: [top, bottom, left, right] }
}
export function handle(n: Node, key: 'up' | 'down' | 'left' | 'right', v: Point) {
  if (n.locked) return n
  const opposite = ({ left: 'right', right: 'left', up: 'down', down: 'up' } as const)[key]
  const other =
    n.mode === 'Symmetric'
      ? times(v, -1)
      : n.mode === 'Smooth' && length(v) > 0
        ? times(v, -length(n[opposite]) / length(v))
        : n[opposite]
  return { ...n, [key]: v, [opposite]: other }
}
const cross = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
export function validMesh(m: Mesh) {
  if (
    m.nodes.length !== m.rows * m.cols ||
    new Set(m.nodes.map((n) => n.x + ',' + n.y)).size !== m.nodes.length
  )
    return false
  const rim: [Point, Point][] = []
  for (let y = 0; y < m.rows - 1; y++)
    for (let x = 0; x < m.cols - 1; x++) {
      const { point } = patch(m, x, y)
      const n = 6
      let prior: Point[] = []
      for (let i = 0; i <= n; i++) {
        const row = Array.from({ length: n + 1 }, (_, j) => point(j / n, i / n))
        for (let j = 1; j <= n; j++) {
          if (i) {
            const a = prior[j - 1]!,
              b = prior[j]!,
              c = row[j - 1]!,
              d = row[j]!
            if (cross(a, b, c) <= 1e-11 || cross(b, d, c) <= 1e-11) return false
            if (!x && j === 1) rim.push([a, c])
            if (x === m.cols - 2 && j === n) rim.push([b, d])
          }
          if ((!y && !i) || (y === m.rows - 2 && i === n)) rim.push([row[j - 1]!, row[j]!])
        }
        prior = row
      }
    }
  return !rim.some(([a, b], i) =>
    rim.some(
      ([c, d], j) =>
        j < i && cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0,
    ),
  )
}
// Recover the two interior controls of an isoparametric cubic.
function controls(fn: (t: number) => Point) {
  const a = fn(0),
    d = fn(1)
  const u = sub(sub(times(fn(1 / 3), 27), times(a, 8)), d),
    v = sub(sub(times(fn(2 / 3), 27), a), times(d, 8))
  return [
    sub(times(sub(times(u, 2), v), 1 / 18), a),
    sub(times(sub(times(v, 2), u), 1 / 18), d),
  ] as const
}
export function resize(m: Mesh, vertical: boolean, index: number, remove = false) {
  const size = vertical ? m.rows : m.cols,
    lines = vertical ? m.cols : m.rows
  if (size === (remove ? 2 : 16) || index < 0 || index >= size - Number(!remove))
    throw Error('mesh')
  const items = m.nodes.map((p) => ({ ...p })),
    next = { ...m, nodes: items }
  const get = (i: number, j: number) => (vertical ? at(next, j, i) : at(next, i, j))
  const inserted: Node[] = []
  for (let j = 0; j < lines; j++) {
    const a = get(index, j)
    if (a.locked) throw Error('locked')
    if (remove) continue
    const b = get(index + 1, j)
    if (b.locked) throw Error('locked')
    const [l, r] = split(edge(a, b, vertical), 0.5),
      mid = l[3]
    a[vertical ? 'down' : 'right'] = sub(l[1], a)
    b[vertical ? 'up' : 'left'] = sub(r[2], b)
    const node = {
      ...a,
      x: mid.x,
      y: mid.y,
      id: crypto.randomUUID(),
      color: blend(a.color, b.color, 0.5),
    }
    node[vertical ? 'up' : 'left'] = sub(l[2], mid)
    node[vertical ? 'down' : 'right'] = sub(r[1], mid)
    inserted.push(node)
    if (j) {
      const p = vertical ? patch(m, j - 1, index) : patch(m, index, j - 1)
      const [u, v] = controls((t) => (vertical ? p.point(t, 0.5) : p.point(0.5, t)))
      inserted[j - 1]![vertical ? 'right' : 'down'] = u
      node[vertical ? 'left' : 'up'] = v
    }
  }
  const rows = m.rows + (vertical ? (remove ? -1 : 1) : 0),
    cols = m.cols + (vertical ? 0 : remove ? -1 : 1)
  const nodes = Array.from({ length: rows * cols }, (_, k) => {
    const x = k % cols,
      y = Math.floor(k / cols),
      i = vertical ? y : x,
      j = vertical ? x : y
    return !remove && i === index + 1
      ? inserted[j]!
      : get(remove ? i + Number(i >= index) : i - Number(i > index), j)
  })
  const out = { rows, cols, nodes }
  if (!validMesh(out)) throw Error('fold')
  return out
}
type Vertex = Point & { c: Color }
type Triangle = { a: Vertex; b: Vertex; c: Vertex; d: number }
// During drags, only patches touching changed nodes need new vertices.
const parts = new WeakMap<Node, { b: Node; c: Node; d: Node; n: number; triangles: Triangle[] }>()
const cache = new WeakMap<Mesh, Map<number, Triangle[]>>()
function tessellate(m: Mesh, s: Size) {
  const patches = Array.from({ length: (m.rows - 1) * (m.cols - 1) }, (_, i) =>
    patch(m, i % (m.cols - 1), Math.floor(i / (m.cols - 1))),
  )
  let bend = 0
  for (const p of patches)
    for (const [a, b, c, d] of p.edges)
      bend = Math.max(bend, length(sub(mix(a, d, 1 / 3), b)), length(sub(mix(a, d, 2 / 3), c)))
  const subdivisions = Math.min(
    Math.floor(192 / Math.max(m.rows - 1, m.cols - 1)),
    Math.max(8, Math.ceil(Math.sqrt(bend * Math.max(s.width, s.height) * 4))),
  )
  const old = cache.get(m)?.get(subdivisions)
  if (old) return old
  const triangles: Triangle[] = []
  function add(a: Vertex, b: Vertex, c: Vertex) {
    const area = cross(a, b, c)
    if (area <= 0) throw Error('fold')
    triangles.push({ a, b, c, d: 1 / area })
  }
  for (const [index, p] of patches.entries()) {
    const u = index % (m.cols - 1),
      v = Math.floor(index / (m.cols - 1))
    const a = at(m, u, v),
      b = at(m, u + 1, v),
      c = at(m, u, v + 1),
      d = at(m, u + 1, v + 1)
    const reuse = parts.get(a)
    if (reuse && reuse.b === b && reuse.c === c && reuse.d === d && reuse.n === subdivisions) {
      for (const tri of reuse.triangles) triangles.push(tri)
      continue
    }
    const start = triangles.length
    let prior: Vertex[] = []
    for (let y = 0; y <= subdivisions; y++) {
      const row: Vertex[] = []
      for (let x = 0; x <= subdivisions; x++) {
        const u = x / subdivisions,
          v = y / subdivisions
        row.push({ ...p.point(u, v), c: p.color(u, v) })
        if (x && y) {
          add(prior[x - 1]!, prior[x]!, row[x - 1]!)
          add(prior[x]!, row[x]!, row[x - 1]!)
        }
      }
      prior = row
    }
    parts.set(a, { b, c, d, n: subdivisions, triangles: triangles.slice(start) })
  }
  cache.set(m, new Map([[subdivisions, triangles]]))
  return triangles
}
export function meshSampler(m: Mesh, s: Size) {
  const n = 48,
    bins = Array.from({ length: n * n }, () => [] as Triangle[])
  const bin = (v: number) => Math.max(0, Math.min(n - 1, Math.floor(n * v)))
  let references = 0
  for (const t of tessellate(m, s)) {
    const { a, b, c } = t
    for (let j = bin(Math.min(a.y, b.y, c.y)); j <= bin(Math.max(a.y, b.y, c.y)); j++)
      for (let i = bin(Math.min(a.x, b.x, c.x)); i <= bin(Math.max(a.x, b.x, c.x)); i++) {
        if (++references > 2000000) throw Error('mesh complexity')
        bins[j * n + i]!.push(t)
      }
  }
  return (p: Point): Color => {
    for (const { a, b, c, d } of bins[bin(p.y) * n + bin(p.x)]!) {
      const u = cross(b, c, p) * d
      if (u < -1e-8) continue
      const v = cross(c, a, p) * d,
        w = 1 - u - v
      if (v < -1e-8 || w < -1e-8) continue
      const x = u * a.c.a,
        y = v * b.c.a,
        z = w * c.c.a,
        alpha = x + y + z
      const f = (i: 0 | 1 | 2) => (alpha ? (a.c.v[i] * x + b.c.v[i] * y + c.c.v[i] * z) / alpha : 0)
      return { v: [f(0), f(1), f(2)], a: Math.min(1, Math.max(0, alpha)) }
    }
    return { v: [0, 0, 0], a: 0 }
  }
}
