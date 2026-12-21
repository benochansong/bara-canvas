import type { Features } from './features'
type Arc = { to: number; cap: number; back: number }
export class Network {
  readonly edges: Arc[][]
  constructor(n: number) {
    this.edges = Array.from({ length: n }, () => [])
  }
  add(u: number, v: number, c: number, reverse = 0) {
    if (!Number.isFinite(c + reverse) || Math.min(c, reverse) < 0 || u === v)
      throw Error('capacity')
    const a = this.edges[u]!,
      b = this.edges[v]!
    a.push({ to: v, cap: c, back: b.length })
    b.push({ to: u, cap: reverse, back: a.length - 1 })
  }
  cut(source: number, sink: number) {
    if (source === sink || !this.edges[source] || !this.edges[sink]) throw Error('terminals')
    const g = this.edges,
      n = g.length,
      level = new Int32Array(n),
      next = new Int32Array(n),
      queue = new Int32Array(n)
    const path = new Int32Array(n),
      flow = new Float64Array(n)
    let value = 0
    for (;;) {
      level.fill(-1)
      level[source] = 0
      queue[0] = source
      let end = 1
      for (let i = 0; i < end; i++) {
        const u = queue[i]!
        for (const e of g[u]!)
          if (e.cap > 1e-9 && level[e.to] === -1) {
            queue[end++] = e.to
            level[e.to] = level[u]! + 1
          }
      }
      if (level[sink] === -1) return { value, side: level.map((x) => Number(x >= 0)) }
      next.fill(0)
      path[0] = source
      flow[0] = Infinity
      let depth = 0
      while (depth >= 0) {
        const u = path[depth]!
        if (u === sink) {
          const delta = flow[depth]!
          value += delta
          for (let j = 0; j < depth; j++) {
            const a = path[j]!,
              e = g[a]![next[a]!]!
            e.cap -= delta
            g[e.to]![e.back]!.cap += delta
          }
          depth = 0
          continue
        }
        const list = g[u]!
        while (next[u]! < list.length) {
          const e = list[next[u]!]!
          if (e.cap > 1e-9 && level[e.to] === level[u]! + 1) break
          next[u]!++
        }
        const e = list[next[u]!]
        if (!e) {
          depth--
          if (depth >= 0) next[path[depth]!]!++
          continue
        }
        path[depth + 1] = e.to
        flow[depth + 1] = Math.min(flow[depth]!, e.cap)
        depth++
      }
    }
  }
}
export function slic(f: Features, step: number, compact: number, iterations: number) {
  const { width: w, height: h, colors: c } = f,
    n = w * h
  const centers: { x: number; y: number; l: number; a: number; b: number; alpha: number }[] = []
  for (let y = 0; y < h; y += step)
    for (let x = 0; x < w; x += step) {
      const cx = Math.min(w - 1, x + (step >> 1)),
        cy = Math.min(h - 1, y + (step >> 1))
      let i = cy * w + cx
      for (let v = Math.max(0, cy - 1); v <= Math.min(h - 1, cy + 1); v++)
        for (let u = Math.max(0, cx - 1); u <= Math.min(w - 1, cx + 1); u++)
          if (f.edge[v * w + u]! < f.edge[i]!) i = v * w + u
      centers.push({
        x: i % w,
        y: Math.floor(i / w),
        l: c[i * 4]!,
        a: c[i * 4 + 1]!,
        b: c[i * 4 + 2]!,
        alpha: c[i * 4 + 3]!,
      })
    }
  const best = new Float32Array(n),
    labels = new Int32Array(n),
    scale = (compact / step) ** 2
  for (let t = 0; t < iterations; t++) {
    best.fill(Infinity)
    for (const [id, p] of centers.entries()) {
      for (let y = Math.max(0, Math.floor(p.y - step)); y <= Math.min(h - 1, p.y + step); y++)
        for (let x = Math.max(0, Math.floor(p.x - step)); x <= Math.min(w - 1, p.x + step); x++) {
          const i = y * w + x,
            j = 4 * i,
            spatial = (x - p.x) ** 2 + (y - p.y) ** 2
          const v =
            (c[j]! - p.l) ** 2 +
            (c[j + 1]! - p.a) ** 2 +
            (c[j + 2]! - p.b) ** 2 +
            10000 * (c[j + 3]! - p.alpha) ** 2 +
            scale * spatial * (1 + f.edge[i]!)
          if (v < best[i]!) {
            best[i] = v
            labels[i] = id
          }
        }
    }
    const sums = new Float64Array(centers.length * 7)
    for (let i = 0; i < n; i++) {
      const k = labels[i]! * 7
      sums[k]!++
      sums[k + 1]! += i % w
      sums[k + 2]! += Math.floor(i / w)
      for (let j = 0; j < 4; j++) sums[k + 3 + j]! += c[i * 4 + j]!
    }
    for (const [id, p] of centers.entries()) {
      const k = id * 7,
        count = sums[k]!
      if (!count) continue
      p.x = sums[k + 1]! / count
      p.y = sums[k + 2]! / count
      p.l = sums[k + 3]! / count
      p.a = sums[k + 4]! / count
      p.b = sums[k + 5]! / count
      p.alpha = sums[k + 6]! / count
    }
  }
  // Split disconnected labels; merge only tiny components into a touching label.
  const ids = new Int32Array(n).fill(-1),
    q = new Int32Array(n)
  let count = 0
  for (let i = 0; i < n; i++) {
    if (ids[i] !== -1) continue
    q[0] = i
    ids[i] = count
    let m = 1,
      adj = -1
    for (let j = 0; j < m; j++) {
      const u = q[j]!
      for (const v of [u - w, u + w, u % w ? u - 1 : -1, u % w === w - 1 ? -1 : u + 1]) {
        if (v < 0 || v >= n) continue
        if (ids[v]! >= 0 && ids[v] !== count) adj = ids[v]!
        if (ids[v] === -1 && labels[v] === labels[i]) {
          ids[v] = count
          q[m++] = v
        }
      }
    }
    if (adj >= 0 && m < step * step * 0.12) {
      for (let j = 0; j < m; j++) ids[q[j]!] = adj
    } else count++
  }
  return { ids, count }
}
type Boundary = { length: number; sum: number; max: number }
export function regions(f: Features, s: ReturnType<typeof slic>) {
  const { width: w, colors: c } = f
  const nodes = Array.from({ length: s.count }, () => ({
    size: 0,
    l: 0,
    a: 0,
    b: 0,
    texture: 0,
    light: 0,
    variance: 0,
    left: w,
    right: 0,
    top: f.height,
    bottom: 0,
    neighbors: new Map<number, Boundary>(),
  }))
  for (let i = 0; i < s.ids.length; i++) {
    const id = s.ids[i]!,
      p = nodes[id]!,
      x = i % w,
      y = Math.floor(i / w),
      j = i * 4
    p.size++
    p.l += c[j]!
    p.a += c[j + 1]!
    p.b += c[j + 2]!
    p.variance += c[j]! ** 2
    p.texture += f.tex[i]!
    p.light += f.light[i]!
    p.left = Math.min(p.left, x)
    p.right = Math.max(p.right, x)
    p.top = Math.min(p.top, y)
    p.bottom = Math.max(p.bottom, y)
    for (const k of [x ? i - 1 : -1, i - w]) {
      const to = s.ids[k]
      if (to === undefined || to === id) continue
      let b = p.neighbors.get(to)
      if (!b) {
        b = { length: 0, sum: 0, max: 0 }
        p.neighbors.set(to, b)
        nodes[to]!.neighbors.set(id, b)
      }
      const v = Math.max(f.edge[i]!, f.edge[k]!)
      b.length++
      b.sum += v
      b.max = Math.max(b.max, v)
    }
  }
  for (const p of nodes) {
    p.l /= p.size
    p.a /= p.size
    p.b /= p.size
    p.variance = Math.max(0, p.variance / p.size - p.l ** 2)
    p.texture /= p.size
    p.light /= p.size
  }
  return nodes
}
export function segment(
  s: ReturnType<typeof slic>,
  nodes: ReturnType<typeof regions>,
  cost: Float32Array,
  field: Int16Array,
  threshold: number,
  sign: number,
) {
  const source = s.count,
    sink = source + 1,
    g = new Network(sink + 1)
  const totals = nodes.map(() => ({ fg: 0, bg: 0, sum: 0 }))
  for (let i = 0; i < s.ids.length; i++) {
    const p = totals[s.ids[i]!]!,
      v = field[i]! * sign
    if (v >= 192) p.fg++
    if (v <= -192) p.bg++
    p.sum += cost[i]!
  }
  for (const [id, p] of nodes.entries()) {
    const { fg, bg, sum } = totals[id]!,
      d = sum / p.size
    g.add(source, id, fg && !bg ? 1e8 : threshold * p.size)
    g.add(id, sink, bg && !fg ? 1e8 : d * p.size)
    for (const [to, b] of p.neighbors) {
      if (to < id) continue
      const q = nodes[to]!
      const delta =
        Math.hypot(p.l - q.l, p.a - q.a, p.b - q.b) / 18 + Math.abs(p.texture - q.texture) * 4
      const cap = 0.8 * b.length * Math.exp(-delta - (3 * b.sum) / b.length)
      g.add(id, to, cap, cap)
    }
  }
  const { side } = g.cut(source, sink)
  return s.ids.map((id) => (totals[id]!.fg && totals[id]!.bg ? -1 : side[id]!))
}
