import { expect, test } from 'vitest'
import {
  luminance,
  detect,
  finalize,
  hysteresis,
  gaussian,
  kernel,
  tangent,
  type Pixels,
} from '../engines/magnetic/edges'
import { Engine, region, resolution } from '../engines/magnetic/engine'
import { initial, presets, tracking, radius } from '../engines/magnetic/settings'
import { Atlas, Cache, limit, type Read } from '../engines/magnetic/atlas'
import { MinHeap, SearchTree, snap, arcCost } from '../engines/magnetic/solver'
import {
  add,
  patch,
  straight,
  automatic,
  correct,
  hitSegment,
  hitAnchor,
  insert,
} from '../engines/magnetic/anchors'
import { empty, metadata, validMeta } from '../engines/magnetic/model'
import { node, type Node } from '../engines/lasso/path'
import { raster } from '../engines/lasso/raster'
import { at } from '../engines/selection/mask'
import { pt } from '../engines/transform/matrix'
const signal = new AbortController().signal
function image(w: number, h: number, fn: (x: number, y: number) => number[]): Pixels {
  const data = new Uint8ClampedArray(4 * w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(fn(x, y), 4 * (y * w + x))
  return { data, width: w, height: h }
}
const gray = (g: number, a = 255) => [g, g, g, a]
const opt = { ...initial, sigma: 0, method: 'mgLight' as const }
test('tracking presets, document and screen units, invalid thresholds', () => {
  expect(presets).toHaveLength(20)
  for (const p of presets) expect(tracking.safeParse({ ...initial, ...p }).success).toBe(true)
  expect(tracking.safeParse({ ...initial, low: 0.6 }).success).toBe(false)
  expect(radius(initial, 4)).toBe(20)
  expect(radius({ ...initial, screen: true }, 4)).toBe(5)
})
test('A/D · flat gray, normalized blur, hidden RGB and alpha', () => {
  expect(luminance(1, 0, 0)).toBeCloseTo(0.2126)
  expect(kernel(2).reduce((a, b) => a + b)).toBeCloseTo(1)
  expect(gaussian(Float32Array.of(0, 1, 0), 3, 1)[1]).toBeCloseTo(0.399)
  for (const pixels of [
    image(20, 20, () => gray(82)),
    image(20, 20, (x, y) => [x * 11, y * 12, 100, 0]),
  ]) {
    const t = detect(pixels, initial)
    expect(Math.max(...t.magnitude)).toBeLessThan(1e-6)
    expect(Math.max(...finalize(t, initial).score)).toBe(0)
  }
  const a = detect(
    image(20, 20, (x) => gray(0, x < 10 ? 0 : 128)),
    { ...opt, method: 'mgAlpha' },
  )
  expect(a.magnitude[9]).toBeCloseTo(128 / 255)
})
test.each([0, 1, 2])('B/C · Sobel direction, strength, tangent, nms %i', (kind) => {
  const t = detect(
    image(32, 32, (x, y) => gray([x, y, (x + y) / 2][kind]! < 16 ? 0 : 255)),
    opt,
  )
  const i = 15 * 32 + (kind === 2 ? 16 : 15)
  if (kind === 2) expect(t.magnitude[i - 1]).toBeCloseTo(Math.SQRT2 / 4)
  expect(t.direction[i]).toBeCloseTo([0, Math.PI / 2, Math.PI / 4][kind]!)
  expect(t.magnitude[i]).toBeCloseTo(1)
  expect(tangent(t.direction[i]!).y).toBeCloseTo(Math.cos(t.direction[i]!))
  if (kind === 2) return
  expect(t.contrast[i]).toBe(1)
  expect(t.ridge.filter(Boolean)).toHaveLength(32)
  const f = finalize(t, opt)
  expect(f.cost.every((c) => Number.isFinite(c) && c >= 0)).toBe(true)
  expect(f.cost[i]).toBeLessThan(f.cost[0]!)
  expect(f.canny[i]).toBe(1)
  if (!kind) {
    expect(snap(f, pt(13, 14), 6, opt).point.x).toBe(16)
    expect(snap(f, pt(13, 14), 1, opt).point.x).toBe(13)
    expect(arcCost(f, i - 32, i, 0, 1, opt)).toBeLessThan(arcCost(f, i - 32, i, 1, 0, opt))
  }
})
test('double threshold connects weak diagonal, rejects isolated and row wrap', () => {
  expect([
    ...hysteresis(Float32Array.of(0, 0, 0.8, 0.2, 0.2, 0, 0, 0, 0, 0.3, 0, 0), 3, 0.15, 0.6),
  ]).toEqual([0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0])
  expect([...hysteresis(Float32Array.of(0, 0, 0.8, 0.2, 0, 0), 3, 0.15, 0.6)]).toEqual([
    0, 0, 1, 0, 0, 0,
  ])
})
test('near isoluminant red and green edges survive color detection, contrast and gain affect cost', () => {
  const a = image(20, 20, (x) => (x < 10 ? [255, 0, 0, 255] : [0, 76, 0, 255]))
  const c = detect(a, { ...opt, method: 'mgColor' })
  expect(finalize(detect(a, opt), opt).score[9]).toBe(0)
  expect(finalize(c, opt).score[9]).toBeGreaterThan(0.5)
  expect(finalize(c, { ...opt, contrast: 99 }).score[9]).toBe(0)
  expect(finalize(c, { ...opt, sensitivity: 5 }).cost[9]).not.toBe(finalize(c, opt).cost[9])
})
test('E · stable priority queue, incremental Dijkstra, predecessor walk, diagonal distance', () => {
  const q = new MinHeap(Float64Array.of(4, 2, 2, 1))
  for (let i = 0; i < 4; i++) q.decrease(i)
  q.values[0] = 0
  q.decrease(0)
  expect([q.take(), q.take(), q.take(), q.take()]).toEqual([0, 3, 1, 2])
  const t = new SearchTree(4, 5, 0, (_, __, x, y) => Math.hypot(x, y))
  expect(t.expand(19, 4)).toBe(false)
  expect(t.expand(19)).toBe(true)
  expect(t.distances[19]).toBeCloseTo(3 * Math.SQRT2 + 1, 8)
  expect(t.path(19)).toHaveLength(5)
  expect(t.path(19)[0]).toBe(0)
})
test('tile halos equal full detection, revision and setting invalidation, abort and eviction', async () => {
  const size = { width: 257, height: 50 },
    box = { ...size, x: 0, y: 0 },
    cache = new Cache()
  const read: Read = async (b) =>
    image(b.width, b.height, (x, y) => gray(x + b.x < 128 ? (y * 5) % 50 : 255))
  const atlas = new Atlas(size, 1, initial, cache, read)
  const map = await atlas.read(box, 0, signal)
  const full = finalize(detect(await read(box, 1), initial), initial)
  expect(map.canny).toEqual(full.canny)
  expect(map.magnitude).toEqual(full.magnitude)
  await new Atlas(size, 1, { ...initial, width: 31 }, cache, read).read(box, 0, signal)
  expect(cache.misses).toBe(3)
  await atlas.read(box, 1, signal)
  expect(cache.misses).toBe(6)
  await expect(atlas.read(box, 2, AbortSignal.abort())).rejects.toThrow()
  for (let i = 0; i < 80; i++) cache.put('entry' + i, map)
  expect(cache.bytes).toBeLessThanOrEqual(limit)
  expect(cache.get('entry0')).toBeUndefined()
  cache.clear()
  expect(cache.bytes).toBe(0)
})
test('search window expansion, scale, incremental reuse, flat fallback, gap limits', async () => {
  const doc = { width: 1024, height: 1024 },
    start = node(pt(300, 300))
  expect(region(doc, start, pt(480, 410), 20).width).toBeGreaterThan(
    region(doc, start, start, 20).width,
  )
  expect(resolution(360, 8)).toBe(4)
  const e = new Engine(),
    r: Read = async (b) => image(b.width, b.height, () => gray(0))
  const run = (x: number) =>
    e.run({ doc, start, end: pt(x, 302), o: initial, radius: 10, revision: 1 }, r, signal)
  const one = await run(325)
  expect(one.limited).toBe(true)
  expect(one.points).toHaveLength(2)
  expect((await run(330)).stats.reused).toBe(true)
  e.clear()
  expect(e.live.tree).toBeUndefined()
})
test('automatic anchors, minimum motion, closure, locking and local edits', async () => {
  const span = straight(undefined, pt(32, 0))
  span.points = Array.from({ length: 33 }, (_, i) => node(pt(i, 0)))
  const o = { ...initial, frequency: 100 }
  expect(automatic(span, span, o, 1)).toBeUndefined()
  expect(automatic(span, span, initial, 32)).toBeUndefined()
  const pin = automatic(span, span, o, 32)!
  expect(pin.points.length).toBe(9)
  let w = add(empty(o), straight(undefined, pt(0, 0)), 'manual', o)
  w = add(w, pin, 'auto', o)
  for (const end of [pt(8, 10), pt(0, 10), pt(0, 0)])
    w = add(w, straight(w.points.at(-1), end), 'manual', o, !end.y)
  expect(hitAnchor(w, pt(1, 0), 2)).toBe(0)
  const h = hitSegment(w, pt(4, 10), 2)
  const split = insert(w, h)
  expect(split.magnetic.anchors).toHaveLength(5)
  const solve = async (a: Node, b: Node) => straight(a, b)
  await expect(correct(patch(w, 1, { locked: true }), 1, 'move', solve, pt(6, 1))).rejects.toThrow(
    'mgLocked',
  )
  await expect(correct(patch(w, 2, { fixed: true }), 1, 'delete', solve)).rejects.toThrow()
  const moved = await correct(w, 1, 'move', solve, pt(6, 1))
  expect(moved.points[1]?.x).toBe(6)
  const free = await correct(w, 1, 'free', solve, undefined, [node(pt(2, 1))])
  expect(free.magnetic.anchors[1]!.mode).toBe('lpFree')
  const line = await correct(free, 1, 'line', solve)
  expect(line.points.length).toBe(4)
  const result = await correct(line, 1, 'delete', solve)
  expect(validMeta(metadata.parse(result.magnetic), result.points.length)).toBe(true)
})

test.each(['rectangle', 'circle', 'polygon'])('F · ground truth %s', async (shape) => {
  const doc = { width: 128, height: 128 }
  const route =
    shape === 'rectangle'
      ? [pt(20, 26), pt(108, 26), pt(108, 102), pt(20, 102)]
      : shape === 'polygon'
        ? [pt(16, 56), pt(52, 14), pt(112, 32), pt(102, 102), pt(24, 110)]
        : Array.from({ length: 16 }, (_, i) =>
            pt(64 + 44 * Math.cos((Math.PI * i) / 8), 64 + 44 * Math.sin((Math.PI * i) / 8)),
          )
  const inside = (x: number, y: number) => {
    if (shape === 'circle') return Math.hypot(x - 64, y - 64) <= 44
    let yes = false
    for (const [i, a] of route.entries()) {
      const b = route[(i + 1) % route.length]!
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) yes = !yes
    }
    return yes
  }
  const read: Read = async (b) =>
    image(b.width, b.height, (x, y) => gray(inside(x + b.x + 0.5, y + b.y + 0.5) ? 25 : 238))
  const e = new Engine(),
    points: Node[] = []
  for (let i = 0; i <= route.length; i++) {
    const p = route[i % route.length]!
    const r = await e.run(
      {
        doc,
        revision: 1,
        start: points.at(-1),
        end: i === route.length ? points[0]! : pt(p.x + 1.7, p.y - 1.3),
        exact: i === route.length,
        o: initial,
        radius: 12,
      },
      read,
      signal,
    )
    points.push(...r.points.slice(i ? 1 : 0))
  }
  const mask = raster(doc, points, { aa: true, rule: 'evenodd', radius: 0 })
  const truth = (x: number, y: number) => inside(x + 0.5, y + 0.5)
  const chosen = (x: number, y: number) => at(mask, x, y) >= 128
  let union = 0,
    both = 0
  const edges = (fn: typeof chosen) => {
    const list = []
    for (let y = 0; y < 128; y++)
      for (let x = 0; x < 128; x++) {
        if (fn(x, y) && (!fn(x - 1, y) || !fn(x + 1, y) || !fn(x, y + 1) || !fn(x, y - 1)))
          list.push(pt(x, y))
        if (fn === truth) {
          if (truth(x, y) || chosen(x, y)) union++
          if (truth(x, y) && chosen(x, y)) both++
        }
      }
    return list
  }
  const a = edges(truth),
    b = edges(chosen)
  const distances = (a: ReturnType<typeof edges>, b: ReturnType<typeof edges>) =>
    a.map((p) => Math.min(...b.map((q) => Math.hypot(p.x - q.x, p.y - q.y))))
  const ab = distances(a, b),
    ba = distances(b, a)
  const rate = (d: number[]) => d.filter((v) => v <= 1).length / d.length
  const precision = rate(ba),
    recall = rate(ab),
    iou = both / union,
    f1 = (2 * precision * recall) / (precision + recall),
    mean = ab.concat(ba).reduce((s, d) => s + d, 0) / (ab.length + ba.length)
  console.log('ACCURACY23', JSON.stringify({ shape, iou, precision, recall, f1, mean }))
  expect(iou).toBeGreaterThan(0.92)
  expect(f1).toBeGreaterThan(0.9)
})
