import type { Level } from './pyramid'
import { features, guidance } from './pyramid'
import { angles, type Options, type Progress } from './model'
import { nearest } from '../modify/distance'
export function random(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}
function variations(o: Options) {
  const theta = ([0, 10, 25, 55, 180][angles.indexOf(o.angle)]! * Math.PI) / 180
  const set = [{ a: 1, b: 0, c: 0, d: 1, span: 1 }]
  const turn = (angle: number, u: number, v: number) => {
    const a = Math.cos(angle) * u,
      b = -Math.sin(angle) * v,
      c = Math.sin(angle) * u,
      d = Math.cos(angle) * v
    set.push({ a, b, c, d, span: Math.max(Math.abs(a) + Math.abs(b), Math.abs(c) + Math.abs(d)) })
  }
  if (theta)
    for (let j = 1; j <= 4; j++) for (const sign of [-1, 1]) turn((sign * j * theta) / 4, 1, 1)
  if (o.scale) for (const k of [0.8, 1.25]) turn(0, k, k)
  if (o.mirror === 'ptHorizontal' || o.mirror === 'ptBoth') turn(0, -1, 1)
  if (o.mirror === 'ptVertical' || o.mirror === 'ptBoth') turn(0, 1, -1)
  if (o.mirror === 'ptBoth') turn(0, -1, -1)
  return set
}
export type Warp = ReturnType<typeof variations>[number]
export type Match = {
  i: number
  x: number
  y: number
  cell: number
  cost: number
  source: number
  warp: Warp
  count: number
  second: number
}
export type Field = {
  guide?: Uint8ClampedArray
  certainty?: Float32Array
  nodes: Match[]
  grid: (Match | undefined)[]
  stride: number
  cols: number
  radius: number
  scale: number
  w: number
}
export function patchIndex(i: number, w: number, dx: number, dy: number, t: Warp) {
  return i + Math.round(t.a * dx + t.b * dy) + Math.round(t.c * dx + t.d * dy) * w
}
// A summed area of forbidden pixels makes the entire transformed footprint
// admissibility test constant time, including holes between scoring taps.
export function validity(p: Level) {
  const { w, h, allowed } = p,
    s = w + 1,
    a = new Int32Array(s * (h + 1))
  for (let y = 0; y < h; y++) {
    let sum = 0
    for (let x = 0; x < w; x++) {
      sum += 1 - allowed[y * w + x]!
      a[(y + 1) * s + x + 1] = a[y * s + x + 1]! + sum
    }
  }
  return (x: number, y: number, r: number) => {
    if (x < r || y < r || x + r >= w || y + r >= h) return false
    const k = (y - r) * s + x - r,
      b = k + (2 * r + 1) * s,
      t = 2 * r + 1
    return a[k]! + a[b + t]! - a[k + t]! - a[b]! === 0
  }
}
export function* match(
  p: Level,
  o: Options,
  search: number,
  previous?: Field,
): Generator<Progress, Field> {
  const { w, h, scale, hole, allowed, data } = p,
    n = w * h,
    rand = random(o.seed + scale),
    warps = variations(o),
    fast = o.quality === 'hlFast',
    high = o.quality === 'hlHigh'
  const { guide, certainty, depth } = guidance(p, o),
    { l, gx, gy, detail } = features(p, guide)
  const ok = validity(p),
    sources = new Int32Array(Math.min(n, 131072)),
    used = new Uint16Array(n),
    closest = new Int32Array(n).fill(-1)
  let count = 0
  const sampleRand = random(o.seed + 17)
  let total = 0
  for (const v of hole) total += v
  let r = Math.max(
    2,
    Math.round(o.patch / 2),
    Math.ceil(Math.sqrt(total / (fast ? 2000 : high ? 16000 : 9000))),
  )
  while (r >= 1) {
    for (let i = 0; i < n; i++)
      if (allowed[i] && ok(i % w, Math.floor(i / w), r)) {
        const j = count < sources.length ? count : Math.floor(sampleRand() * (count + 1))
        if (j < sources.length) sources[j] = i
        count++
      }
    if (count || r === 1) break
    r = Math.max(1, Math.floor(r / 2))
  }
  if (!count) return { nodes: [], grid: [], cols: 0, radius: r, stride: r, scale, w }
  const stride = Math.max(1, Math.floor(r * (fast ? 1 : high ? 0.75 : 0.9))),
    cols = Math.ceil(w / stride)
  const grid: (Match | undefined)[] = [],
    nodes: Match[] = []
  nearest(
    w,
    h,
    (i) => !!allowed[i] && ok(i % w, Math.floor(i / w), r),
    (i, _d, j) => {
      if (hole[i]) closest[i] = j
    },
  )
  for (let y = 0; y < h; y += stride)
    for (let x = 0; x < w; x += stride) {
      let i = -1,
        best = Infinity
      for (let v = y; v < Math.min(y + stride, h); v++)
        for (let u = x; u < Math.min(x + stride, w); u++) {
          if (!hole[v * w + u]) continue
          const d = (u - x - stride / 2) ** 2 + (v - y - stride / 2) ** 2
          if (d < best) {
            i = v * w + u
            best = d
          }
        }
      if (i < 0) continue
      const cell = Math.floor(y / stride) * cols + Math.floor(x / stride)
      const m = {
        i,
        x: i % w,
        y: Math.floor(i / w),
        cell,
        cost: Infinity,
        source: -1,
        warp: warps[0]!,
        count: 0,
        second: Infinity,
      }
      grid[cell] = m
      nodes.push(m)
    }
  nodes.sort((a, b) => depth[a.i]! - depth[b.i]!)
  const strength = (o.strength / 100) * (o.edge ? 1 : 0.45),
    texture = o.texture / 100,
    range = Math.ceil(search / scale)
  const loops = fast ? 1 : Math.max(1, o.iterations) + (high ? 2 : 0)
  const taps = high ? 3 : fast ? 1 : 2
  for (let iter = 0; iter < loops; iter++) {
    yield { stage: 'hlSearch', level: scale, iteration: iter + 1 }
    for (let t = 0; t < nodes.length; t++) {
      if (t && t % 512 === 0) yield { stage: 'hlMatch', level: scale, iteration: iter + 1 }
      const m = nodes[iter % 2 ? nodes.length - 1 - t : t]!,
        { x, y, cell } = m
      const points: { i: number; dx: number; dy: number; weight: number }[] = []
      for (let v = -taps; v <= taps; v++)
        for (let u = -taps; u <= taps; u++) {
          const dx = Math.round((u * r) / taps),
            dy = Math.round((v * r) / taps),
            i = m.i + dy * w + dx
          if (x + dx < 0 || x + dx >= w || (!allowed[i] && !certainty[i])) continue
          points.push({
            i,
            dx,
            dy,
            weight: allowed[i] ? 2 : Math.min(1, certainty[i]!) * (0.2 + strength),
          })
        }
      const consider = (u: number, v: number, warp = warps[0]!) => {
        const a = u - x,
          b = v - y,
          j = v * w + u
        if (
          (m.source === j && m.warp === warp) ||
          Math.max(Math.abs(a), Math.abs(b)) > range ||
          !ok(u, v, Math.round(r * warp.span))
        )
          return
        let cost = 0,
          weight = 0
        for (const q of points) {
          const i = q.i,
            k = patchIndex(j, w, q.dx, q.dy, warp)
          const color =
            (Math.abs(guide[i * 4]! - data[k * 4]!) +
              Math.abs(guide[i * 4 + 1]! - data[k * 4 + 1]!) +
              Math.abs(guide[i * 4 + 2]! - data[k * 4 + 2]!)) /
            765
          const light = Math.abs(l[i]! - l[k]!) / 255
          let error = color * (o.adapt === 'ptNone' ? 1 : 0.65) + light * 0.6
          if (allowed[i] && !fast) {
            const ax = gx[k]! * warp.a + gy[k]! * warp.c,
              ay = gx[k]! * warp.b + gy[k]! * warp.d
            const gradient = (Math.abs(gx[i]! - ax) + Math.abs(gy[i]! - ay)) / 510
            const direction = Math.abs(gx[i]! * ay - gy[i]! * ax) / 130050
            error +=
              strength * (gradient + direction) +
              (texture * Math.abs(detail[i]! - detail[k]!)) / 255
          }
          cost += error * q.weight
          weight += q.weight
        }
        cost /= weight || 1
        cost +=
          (Math.sqrt(a * a + b * b) / range) * 0.009 +
          Math.max(0, used[j]! - 1) * o.repeat * 0.0003 +
          (warp === warps[0] ? 0 : 0.002)
        m.count++
        if (cost < m.cost) {
          m.second = m.cost
          if (m.source >= 0) used[m.source] = used[m.source]! - 1
          m.source = j
          m.cost = cost
          m.warp = warp
          used[j] = used[j]! + 1
        } else if (cost < m.second) m.second = cost
      }
      if (iter === 0) {
        const close = closest[m.i]!
        if (close >= 0) consider(close % w, Math.floor(close / w))
        if (previous) {
          const p = previous,
            factor = p.scale / scale,
            k = Math.floor(y / factor / p.stride) * p.cols + Math.floor(x / factor / p.stride),
            parent = p.grid[k]
          if (parent && parent.source >= 0)
            consider(
              x + ((parent.source % p.w) - parent.x) * factor,
              y + (Math.floor(parent.source / p.w) - parent.y) * factor,
              parent.warp,
            )
        }
        // Test short translations along likely line directions before random exploration.
        if (points.length && depth[m.i]! <= 2 * r)
          for (let d = r; d <= Math.min(range, high ? 72 : fast ? 12 : 36); d++) {
            for (const sign of [-1, 1]) {
              consider(x + d * sign, y)
              consider(x, y + d * sign)
              if (o.edge) {
                consider(x + d * sign, y + d * sign)
                consider(x + d * sign, y - d * sign)
              }
            }
          }
      }
      for (const k of [cell - 1, cell + 1, cell - cols, cell + cols]) {
        const q = grid[k]
        if (!q || q.source < 0 || Math.abs(x - q.x) > 2 * stride) continue
        const a = x - q.x,
          b = y - q.y,
          t = q.warp
        consider(
          (q.source % w) + Math.round(t.a * a + t.b * b),
          Math.floor(q.source / w) + Math.round(t.c * a + t.d * b),
          t,
        )
      }
      for (let k = 0; k < (high ? 10 : fast ? 2 : 5); k++) {
        const j = sources[Math.floor(rand() * Math.min(count, sources.length))]!
        consider(j % w, Math.floor(j / w), warps[Math.floor(rand() * warps.length)]!)
      }
      for (let radius = range; radius >= 1; radius = Math.floor(radius / 2)) {
        const j = m.source < 0 ? m.i : m.source
        consider(
          (j % w) + Math.round((rand() * 2 - 1) * radius),
          Math.floor(j / w) + Math.round((rand() * 2 - 1) * radius),
          rand() < 0.7 ? m.warp : warps[Math.floor(rand() * warps.length)]!,
        )
      }
    }
  }
  return {
    nodes,
    grid,
    stride,
    cols,
    radius: r,
    w,
    scale,
    guide: scale === 1 ? guide : undefined,
    certainty: scale === 1 ? certainty : undefined,
  }
}
