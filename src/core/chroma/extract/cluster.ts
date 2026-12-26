import { type V, type Color, coords, read, mapped } from '../math'
import { hex } from '../text'
import { random, type Settings } from './settings'
export type Entry = {
  color: Color
  v: V
  w: number
  count: number
  alpha: number
  x: number
  y: number
}
export function entry(color: Color, w: number, count: number, x = 0, y = 0): Entry {
  return { color, v: coords(color, 'oklab'), w, count, x, y, alpha: color.a * w }
}
export function squared(a: V, b: V) {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
}
export function nearest(v: V, centers: V[]) {
  let index = 0,
    best = Infinity
  for (let j = 0; j < centers.length; j++) {
    const d = squared(v, centers[j]!)
    if (d < best) {
      best = d
      index = j
    }
  }
  return { index, best }
}
const sum = () => ({ w: 0, v: [0, 0, 0] as V })
function accumulate(s: ReturnType<typeof sum>, p: Entry) {
  s.w += p.w
  s.v[0] += p.v[0] * p.w
  s.v[1] += p.v[1] * p.w
  s.v[2] += p.v[2] * p.w
}
const center = (s: ReturnType<typeof sum>): V => [s.v[0] / s.w, s.v[1] / s.w, s.v[2] / s.w]
function mean(list: Entry[]) {
  const s = sum()
  for (const p of list) accumulate(s, p)
  return center(s)
}
function seedPlus(list: Entry[], k: number, seed: number) {
  const randomValue = random(seed),
    centers: V[] = [],
    weights = new Float64Array(list.length).fill(1)
  while (centers.length < k) {
    let total = 0
    for (const [i, p] of list.entries()) {
      if (centers.length) weights[i] = Math.min(weights[i]!, squared(p.v, centers.at(-1)!))
      total += weights[i]! * p.w
    }
    if (total < 1e-18) break
    let cursor = total * randomValue()
    const item = list.find((p, i) => (cursor -= weights[i]! * p.w) < 0)
    if (!item) break
    centers.push(item.v)
  }
  return centers
}
export function kmeans(list: Entry[], k: number, o: Settings) {
  const centers = seedPlus(list, k, o.seed)
  let iterations = 0,
    converged = false
  const errors = new Float64Array(list.length)
  while (iterations < o.iterations && centers.length) {
    iterations++
    const sums = centers.map(sum)
    for (let j = 0; j < list.length; j++) {
      const p = list[j]!,
        { index, best } = nearest(p.v, centers)
      accumulate(sums[index]!, p)
      errors[j] = best * p.w
    }
    let diff = 0
    for (const [i, s] of sums.entries()) {
      let v: V
      if (s.w) v = center(s)
      else {
        let far = 0
        for (let j = 1; j < list.length; j++) if (errors[j]! > errors[far]!) far = j
        v = list[far]!.v
        errors[far] = 0
      }
      diff = Math.max(diff, squared(v, centers[i]!))
      centers[i] = v
    }
    if (diff <= o.epsilon ** 2) {
      converged = true
      break
    }
  }
  return { centers, iterations, converged }
}
function bounds(items: Entry[]) {
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity]
  let weight = 0
  for (const p of items) {
    weight += p.w
    for (let i = 0; i < 3; i++) {
      low[i] = Math.min(low[i]!, p.v[i]!)
      high[i] = Math.max(high[i]!, p.v[i]!)
    }
  }
  const size = high.map((x, i) => x - low[i]!),
    widest = Math.max(...size)
  return { axis: size.indexOf(widest), score: widest * Math.sqrt(weight), items, weight }
}
export function medianCut(list: Entry[], k: number) {
  const boxes = [bounds(list.slice())]
  while (boxes.length < k) {
    boxes.sort((a, b) => b.score - a.score)
    const { items, axis, score, weight } = boxes[0]!
    if (!score || items.length < 2) break
    items.sort((a, b) => a.v[axis]! - b.v[axis]!)
    let cursor = 0,
      i = 0
    while (cursor < weight / 2 && i < items.length - 1) cursor += items[i++]!.w
    boxes.splice(0, 1, bounds(items.slice(0, i)), bounds(items.slice(i)))
  }
  return boxes.map((b) => mean(b.items))
}
export function histogram(list: Entry[], k: number, bins: number) {
  const groups = new Map<number, ReturnType<typeof sum>>()
  for (const p of list) {
    let n = 0
    for (const x of p.color.v) n = n * bins + Math.min(bins - 1, Math.floor(x * bins))
    let s = groups.get(n)
    if (!s) {
      s = sum()
      groups.set(n, s)
    }
    accumulate(s, p)
  }
  const centers: V[] = []
  for (const g of [...groups.values()].sort((a, b) => b.w - a.w)) {
    const v = center(g)
    if (nearest(v, centers).best > (0.4 / bins) ** 2) centers.push(v)
    if (centers.length === k) break
  }
  return centers
}
export function cluster(list: Entry[], o: Settings, neutral = 0, transparent = 0) {
  const k = Math.min(list.length, o.count)
  const method =
    o.method === 'Smart'
      ? list.length <= k
        ? 'Histogram'
        : list.length <= Math.max(128, k * 4) || neutral > 0.94 || transparent > 0.9
          ? 'Median Cut'
          : o.quality === 'Quick' && list.length > 5000
            ? 'Histogram'
            : 'K-Means'
      : o.method
  const exact = o.method === 'Smart' && list.length <= k
  const reason =
    o.method !== 'Smart'
      ? 'Manual'
      : exact
        ? 'Unique colors fit'
        : neutral > 0.94
          ? 'Mostly neutral'
          : transparent > 0.9
            ? 'Low coverage'
            : method === 'Median Cut'
              ? 'Limited colors'
              : method === 'Histogram'
                ? 'Quick, high diversity'
                : 'Complex distribution'
  const result = !k
    ? { centers: [], iterations: 0, converged: true }
    : method === 'K-Means'
      ? kmeans(list, k, o)
      : {
          centers:
            method === 'Median Cut'
              ? medianCut(list, k)
              : exact
                ? list.map((p) => p.v)
                : histogram(list, k, o.bins),
          iterations: 0,
          converged: true,
        }
  const assigned = result.centers.map(() => [] as Entry[])
  let total = 0
  for (const p of list) {
    assigned[nearest(p.v, result.centers).index]!.push(p)
    total += p.w
  }
  const colors = assigned
    .filter((g) => g.length)
    .map((g) => {
      const v = mean(g)
      let w = 0,
        n = 0,
        alpha = 0,
        rep = g[0]!,
        best = Infinity
      for (const p of g) {
        w += p.w
        n += p.count
        alpha += p.alpha
        const d = squared(v, coords(p.color, 'oklab'))
        if (d < best) {
          rep = p
          best = d
        }
      }
      const center = mapped(read('oklab', v, Math.min(1, alpha / w)))
      const color = o.pixel ? rep.color : center
      return {
        color,
        center,
        representativePixel: { color: rep.color, x: rep.x, y: rep.y },
        percentage: (w / total) * 100,
        pixelCount: n,
        weightedCount: w,
      }
    })
    .sort((a, b) => b.weightedCount - a.weightedCount)
    .map((g, i) => ({
      ...g,
      id: 'color-' + i,
      rank: i + 1,
      clusterId: i,
      colorSpace: 'srgb' as const,
      name: hex(g.color),
      role: ['Primary', 'Secondary', 'Accent', 'Background', 'Text', 'Border'][i] ?? 'Custom',
      tags: [o.preset, method],
      metadata: { pixel: o.pixel },
    }))
  return { colors, method, reason, iterations: result.iterations, converged: result.converged }
}
export type Extracted = ReturnType<typeof cluster>['colors'][number]
