import { test, expect } from 'vitest'
import { defaults, presets, schema, type Stroke, type Options } from '../engines/quick/settings'
import { start, append, dabs, seeds, strength, diameter } from '../engines/quick/brush'
import { extract, texture, models } from '../engines/quick/features'
import { slic, regions, Network } from '../engines/quick/graph'
import { grow, trimap, tidy, enhance } from '../engines/quick/refine'
import { createQuick } from '../engines/quick/engine'
import { reframeSelection } from '../engines/selection/filters'
import { at, type Mask } from '../engines/selection/mask'
import type { Bounds } from '../core/types/geometry'
const mark = (x: number, y: number) => ({ x, y, time: 0, pressure: 1 })
const input = (x: number, y: number, mode: Stroke['mode'] = 'replace', size = 5) =>
  start({ ...defaults, size }, mode, mark(x, y))
const box = { x: 0, y: 0, width: 500, height: 500 }
const square = (x: number, y: number) => x >= 150 && x < 350 && y >= 150 && y < 350
const ring = (x: number, y: number) => square(x, y) && !(x >= 200 && x < 300 && y >= 200 && y < 300)
const pair = (x: number, y: number) =>
  y >= 120 && y < 220 && ((x >= 60 && x < 160) || (x >= 300 && x < 400))
function source(fn: typeof square) {
  return async (b: Bounds) => {
    const data = new Uint8ClampedArray(b.width * b.height * 4)
    for (let y = 0; y < b.height; y++)
      for (let x = 0; x < b.width; x++) {
        const i = (y * b.width + x) * 4
        data[i] = data[i + 1] = data[i + 2] = fn(x + b.x, y + b.y) ? 0 : 255
        data[i + 3] = 255
      }
    return { data, width: b.width, height: b.height }
  }
}
const run = (
  fn: typeof square,
  strokes: Stroke[],
  old?: Mask,
  patch: Partial<Options> = {},
  doc = box,
) =>
  createQuick()(
    { doc, old, o: { ...defaults, aa: false, ...patch }, source: 'doc', strokes },
    source(fn),
    () => {},
    new AbortController().signal,
  )
test('preset ranges, brush pressure, spacing, interpolation and tip shape', () => {
  for (const p of presets) expect(schema.safeParse({ ...defaults, ...p }).success).toBe(true)
  expect(strength(0.7, 1)).toBe(255)
  expect(strength(0.5, 0)).toBe(128)
  expect(diameter({ ...defaults, pressure: true }, 0.5)).toBeCloseTo(23)
  const s = input(8, 8, 'replace', 10)
  s.spacing = 100
  append(s, mark(38, 8), true)
  const xs: number[] = []
  dabs(s, (p) => xs.push(p.x))
  expect(xs).toEqual([8, 18, 28, 38])
  const f = seeds(box, 1, [{ ...s, roundness: 20, angle: 90 }])
  expect(f[11 * 500 + 8]).toBeGreaterThan(0)
  expect(f[8 * 500 + 11]).toBe(0)
  const fast = input(12, 10)
  append(fast, mark(410, 10), true)
  expect(seeds(box, 1, [fast]).slice(5012, 5410).every(Boolean)).toBe(true)
})
test('D · later hard inputs override, signed model and texture windows', async () => {
  const s = input(50, 50),
    b = input(50, 50, 'subtract')
  expect(seeds(box, 1, [s, b])[25050]).toBe(-255)
  expect(seeds(box, 1, [s, b, s])[25050]).toBe(255)
  const p = await source((x) => x < 7)({ x: 0, y: 0, width: 16, height: 16 }),
    f = extract(p, defaults)
  for (const n of [3, 5, 9, 15]) expect(texture(f.light, 16, n)[7]).toBeGreaterThan(0)
  const field = seeds({ x: 0, y: 0, width: 16, height: 16 }, 1, [
    input(2, 8),
    input(13, 8, 'subtract'),
  ])
  expect(models(f, field, 1)[0]!.l).toBe(0)
  expect(models(f, field, -1)[0]!.l).toBeCloseTo(100)
  expect(Math.max(...f.edge)).toBeGreaterThan(0.4)
  const a = slic(f, 5, 10, 3),
    nodes = regions(f, a)
  expect(slic(f, 5, 10, 3).ids).toEqual(a.ids)
  expect(nodes.reduce((n, v) => n + v.size, 0)).toBe(256)
  for (const [i, p] of nodes.entries())
    for (const [j, v] of p.neighbors) expect(nodes[j]!.neighbors.get(i)).toBe(v)
})
test('G · min cut matches exhaustive enumeration with hard terminals', () => {
  for (let k = 0; k < 24; k++) {
    const graph = new Network(8),
      edges: number[][] = []
    function link(u: number, v: number, c: number) {
      graph.add(u, v, c)
      edges.push([u, v, c])
    }
    for (let i = 0; i < 6; i++) {
      link(6, i, i === 0 ? 1e6 : (k + 3 * i) % 7)
      link(i, 7, i === 5 ? 1e6 : (k + i * i) % 6)
      if (i > 0) {
        link(i - 1, i, 3)
        link(i, i - 1, 3)
      }
    }
    const energy = (m: number) =>
      edges.reduce((n, e) => n + ((m >> e[0]!) & 1 && !((m >> e[1]!) & 1) ? e[2]! : 0), 0)
    const min = Math.min(...Array.from({ length: 64 }, (_, i) => energy(i | 64)))
    const cut = graph.cut(6, 7)
    expect(cut.value).toBe(min)
    expect(energy(cut.side.reduce((m, n, j) => m | (n << j), 0))).toBe(min)
    expect(cut.side[0]).toBe(1)
    expect(cut.side[5]).toBe(0)
  }
  expect(() => new Network(2).add(0, 1, -1)).toThrow()
})
test('cleanup preserves strokes, holes and unknown boundary', () => {
  const a = new Uint8Array(81).fill(255)
  a[40] = 0
  const field = new Int16Array(81)
  field[40] = -255
  expect(trimap(a, 9)[39]).toBe(128)
  tidy(a, 9, field, 1, { ...defaults, holes: 10 })
  expect(a[40]).toBe(0)
  field.fill(0)
  tidy(a, 9, field, 1, { ...defaults, holes: 10 })
  expect(a[40]).toBe(255)
  const v = Uint8Array.of(1, 1, 1, 0, 1)
  expect([...grow(v, 5, Int16Array.of(255, 0, 0, 0, 0), 1)]).toEqual([255, 255, 255, 0, 0])
})
function metrics(fn: typeof square, m: Mask, strokes: Stroke[]) {
  const field = seeds(box, 1, strokes)
  const actual = (x: number, y: number) => at(m, x, y) >= 128
  const edge = (f: typeof square, x: number, y: number) =>
    f(x, y) && (!f(x - 1, y) || !f(x + 1, y) || !f(x, y - 1) || !f(x, y + 1))
  const aa: number[][] = [],
    bb: number[][] = []
  let both = 0,
    n = 0,
    r = 0,
    fg = 0,
    bg = 0
  for (let y = 0; y < 500; y++)
    for (let x = 0; x < 500; x++) {
      const a = actual(x, y),
        b = fn(x, y)
      if (a) n++
      if (b) r++
      if (a && b) both++
      if (edge(actual, x, y)) aa.push([x, y])
      if (edge(fn, x, y)) bb.push([x, y])
      if (field[y * 500 + x]! >= 192 && !a) fg++
      if (field[y * 500 + x]! <= -192 && a) bg++
    }
  const distance = (a: number[][], b: number[][]) =>
    a.map((p) => {
      let d = Infinity
      for (const v of b) d = Math.min(d, (p[0]! - v[0]!) ** 2 + (p[1]! - v[1]!) ** 2)
      return Math.sqrt(d)
    })
  const ab = distance(aa, bb),
    ba = distance(bb, aa)
  const rate = (d: number[]) => (d.length ? d.filter((x) => x <= 1).length / d.length : 1)
  const p = rate(ab),
    q = rate(ba)
  const result = {
    n,
    r,
    iou: n + r ? both / (n + r - both) : 1,
    dice: n + r ? (2 * both) / (n + r) : 1,
    precision: n ? both / n : Number(!r),
    recall: r ? both / r : Number(!n),
    f1: p + q ? (2 * p * q) / (p + q) : 0,
    mean: ab.concat(ba).reduce((s, v) => s + v, 0) / Math.max(1, ab.length + ba.length),
    fg,
    bg,
  }
  console.log('ACCURACY25', JSON.stringify(result))
  expect(result.iou).toBeGreaterThanOrEqual(0.98)
  expect(fg + bg).toBe(0)
}
test('A · grow far beyond tip, exact 40,000 square and quality modes', async () => {
  const strokes = [input(250, 250)]
  for (const quality of ['mgFast', 'mgBalanced', 'mgQuality'] as const) {
    const { mask, stats } = await run(square, strokes, undefined, { quality })
    console.log('QUALITY25', quality, JSON.stringify(stats))
    metrics(square, mask, strokes)
    expect(mask.count).toBe(40000)
    if (quality === 'mgQuality') expect(stats.regions).toBeGreaterThan(0)
  }
})
test('B · disconnected strokes add and subtract without leaking', async () => {
  const one = input(100, 160),
    two = input(350, 160, 'add')
  const a = await run(pair, [one])
  expect(a.mask.count).toBe(10000)
  const b = await run(pair, [one, two], a.mask)
  metrics(pair, b.mask, [one, two])
  const c = await run(pair, [one, two, input(350, 160, 'subtract')], b.mask)
  expect(at(c.mask, 350, 160)).toBe(0)
  expect(at(c.mask, 100, 160)).toBe(255)
})
test('C · interior background retained even under fill request', async () => {
  const s = [input(175, 250), input(250, 250, 'subtract')]
  const a = await run(ring, s.slice(0, 1), undefined, { holes: 0 })
  const b = await run(ring, s, a.mask, { holes: 12000 })
  expect(b.mask.count).toBe(30000)
  metrics(ring, b.mask, s)
})
test('H · multi-resolution source refinement crosses stripes and protects narrow details', async () => {
  const fn = (x: number, y: number) => x >= 240 && x < 788 && y >= 70 && y < 510
  const { mask, stats } = await run(
    fn,
    [input(310, 125)],
    undefined,
    { range: 1000 },
    { ...box, width: 1024, height: 700 },
  )
  expect(stats.scale).toBeGreaterThan(1)
  expect(mask.count).toBe(548 * 440)
  expect(at(mask, 256, 256)).toBe(255)
  const line = await run((x, y) => x === 256 && y > 2, [input(256, 133, 'replace', 1)])
  expect(line.mask.count).toBe(497)
})

test('Auto Enhance repairs the unknown band and cleanup respects seeds', () => {
  const a = new Uint8Array(49).fill(255)
  a[24] = 0
  const f = new Int16Array(49)
  enhance(a, 7, f, () => 0.85, 0)
  expect(a[24]).toBe(0)
  enhance(a, 7, f, () => 0.85, 70)
  expect(a[24]).toBe(255)
  a.fill(0)
  a[15] = 255
  a[25] = 255
  f[15] = 255
  tidy(a, 7, f, 1, { ...defaults, minimum: 2 })
  expect(a[15]).toBe(255)
  expect(a[25]).toBe(0)
  expect(() => new Network(2).cut(1, 1)).toThrow()
})
test('corner antialias, feather and editable geometry with translation', async () => {
  const strokes = [input(250, 250)]
  const aa = await run(square, strokes, undefined, { aa: true })
  expect(at(aa.mask, 150, 150)).toBe(210)
  const softened = await run(square, strokes, undefined, { radius: 8 })
  expect(at(softened.mask, 149, 210)).toBeGreaterThan(0)
  expect(at(softened.mask, 250, 250)).toBe(255)
  const state = reframeSelection(
    {
      saved: [],
      active: aa.mask,
      recipe: { kind: 'quick', version: 1, strokes, settings: defaults },
      revision: 1,
    },
    box,
    [1, 0, 20, 0, 1, 0, 0, 0, 1],
  )
  expect(state.recipe?.kind === 'quick' && state.recipe.strokes[0]!.points[0]!.x).toBe(270)
})

test('radius limits use symmetric distance including the two diagonals', async () => {
  const { mask } = await run(() => true, [input(250, 250, 'replace', 1)], undefined, { range: 50 })
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      expect(at(mask, 250 + 35 * a, 250 + 35 * b)).toBe(255)
      expect(at(mask, 250 + 38 * a, 250 + 38 * b)).toBe(0)
    }
})
