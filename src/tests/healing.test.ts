import { test, expect } from 'vitest'
import { adapt, blur, gain } from '../engines/healing/restore'
import { defaults, linear, encode, offset, radius, type Region } from '../engines/healing/model'
import { ring, analyze, feature, stats } from '../engines/healing/context'
import { processRegion, runRegion } from '../engines/healing/engine'
import { error } from '../engines/healing/search'
import { poisson } from '../engines/healing/poisson'
import { paint } from '../engines/brush/composite'
import { defaults as brush } from '../engines/brush/settings'
import { Stroke } from '../engines/brush/engine'
import { identity } from '../engines/transform/matrix'
import { point } from '../engines/brush/input'
import { build } from '../engines/selection/mask'
import { footprint } from '../services/healingTiles'
import { run } from '../engines/healing/jobs'
function finish<T>(g: Generator<unknown, T>) {
  let r = g.next()
  while (!r.done) r = g.next()
  return r.value
}
function fixture() {
  const field = { width: 96, height: 96, x: 0, y: 0, data: new Uint8ClampedArray(96 * 96 * 4) }
  for (let i = 0; i < 96 ** 2; i++) field.data.set([100, 150, 200, 255], i * 4)
  const box = { x: 38, y: 38, width: 21, height: 21 },
    mask = new Float32Array(441)
  for (let i = 0; i < 441; i++)
    if (Math.hypot((i % 21) - 10, Math.floor(i / 21) - 10) < 5) mask[i] = 1
  field.data.set([0, 0, 0, 255], 4 * (48 * 96 + 48))
  return { field, mask, box, search: 36, settings: defaults() } as Region
}
test('A · ring omits a black defect and estimates background in linear RGB', () => {
  const r = fixture(),
    c = analyze(r)
  expect(c.stats.variance).toBeLessThan(1e-12)
  expect(c.stats.mean.map((v) => Math.round(encode(v)))).toEqual([100, 150, 200])
  expect(ring(r.mask, 21, 3).every((i) => !r.mask[i])).toBe(true)
  const result = finish(processRegion(r))
  expect(Array.from(result.repairs[0]!.rgb.slice(660, 663))).toEqual([100, 150, 200])
  expect(result.evaluated).toBeGreaterThan(10)
})
test('B C · independent chroma, light and signed detail controls', () => {
  const o = defaults()
  expect(adapt(0.3, 0, 0.3, 0, 1, { ...o, color: 0 })).toBe(0.3)
  expect(adapt(0.3, 0.2, 0, 0, 1, { ...o, texture: 0 })).toBe(0.3)
  expect(adapt(0.3, -0.1, 0, 0, 1, o)).toBeCloseTo(0.2)
  expect(adapt(0.3, 0, 0.1, 0.1, 1, { ...o, light: 100 })).toBeCloseTo(0.4)
  const v = Float32Array.of(1, 1, 1, 0, 0, 0, 1, 1, 1)
  expect(blur(v, 3, new Uint8Array(3).fill(1), 1)[3]).toBe(0.5)
})
test('Matched texture has zero error and constant contrast cannot explode', () => {
  const r = fixture(),
    f = feature(r.field, 10)!
  const a = stats([f, f])
  expect(error(f, f)).toEqual({ color: 0, light: 0, grad: 0, direction: 0, detail: 0 })
  expect(gain({ ...a, sd: 0.5 }, a, r.settings)).toBe(1)
  expect(feature(r.field, 48 * 96 + 47)!.gx).toBeLessThan(0)
})
test.each([
  [0, 255, 0],
  [100, 0, 0],
  [50, 128, 64 / 255],
  [100, 255, 1],
])('D E · opacity %d and selection %d applied once', (opacity, sel, value) => {
  const size = { width: 32, height: 32 },
    o = { ...brush, size: 12, opacity }
  const s = new Stroke(
    {
      ...size,
      doc: size,
      coverageOnly: true,
      locked: false,
      mask: true,
      matrix: identity,
      selection: build(size, sel!),
      read: () => new Uint8ClampedArray(1024),
    },
    o,
    { hex: '#ffffff', alpha: 100 },
  )
  s.path.add(point({ x: 16, y: 16 }))
  s.path.finish()
  s.flush()
  if (!value) {
    expect(s.dirty).toBeUndefined()
    return
  }
  const f = footprint(s, 1)
  expect(Math.max(...f.mask)).toBeCloseTo(value!, 6)
})
test('F · locked alpha never changes or paints transparent RGB', () => {
  const mix = paint(brush, { hex: '#112233', alpha: 100 }, true, false)
  for (let i = 0; i < 256; i++) {
    const a = Uint8ClampedArray.of(14, 34, 11, i),
      out = a.slice()
    mix(out, a, 0, 0.74, [1, 0, 0])
    expect(out[3]).toBe(i)
    if (!i) expect(out).toEqual(a)
  }
})
test('G · Dirichlet borders with zero guidance converge, absent borders and capped iterations fall back', () => {
  const w = 19,
    n = w * w,
    mask = new Float32Array(n),
    known = new Float32Array(n * 3).fill(0.64),
    guide = new Float32Array(n * 3),
    ok = new Uint8Array(n).fill(1)
  for (let y = 1; y < 18; y++) for (let x = 1; x < 18; x++) mask[y * w + x] = 1
  const v = finish(poisson(w, mask, known, guide, ok, 240, 1e-6))
  expect(v.fallback).toBe(false)
  expect(v.pixels[3 * 180]).toBeCloseTo(0.64, 4)
  expect(finish(poisson(w, mask, known, guide, ok, 1)).fallback).toBe(true)
  expect(() => finish(poisson(w, mask, known, guide, ok, 20, 0.01, () => true))).toThrow(
    'hlCancelled',
  )
  expect(finish(poisson(w, mask.fill(1), known, guide, ok)).fallback).toBe(true)
})
test('H · no match and invalid boundaries do not mutate source', () => {
  const r = fixture()
  const original = r.field.data.slice()
  r.search = 2
  expect(() => finish(processRegion(r))).toThrow('hlNone')
  expect(r.field.data).toEqual(original)
  r.mask.fill(1)
  expect(() => finish(processRegion(r))).toThrow('hlNone')
})
test('Manual map wins regardless of automatic candidates, with a frozen source', () => {
  const r = fixture()
  r.settings.method = 'hlSampled'
  r.settings.color = r.settings.light = 0
  r.manual = { ...r.box, data: new Uint8ClampedArray(441 * 4).fill(255) }
  const res = finish(processRegion(r))
  expect(res.evaluated).toBe(0)
  expect(res.repairs[0]!.rgb[660]).toBe(255)
  expect(r.field.data[4 * (48 * 96 + 48)]).toBe(0)
})
test('Candidate ordering is deterministic, all source pixels are outside the mask', () => {
  const r = fixture()
  r.settings.compare = true
  const a = finish(processRegion(r)),
    b = finish(processRegion(r))
  expect(a.repairs.length).toBe(3)
  expect(a.repairs).toEqual(b.repairs)
  for (const { candidate: c, confidence } of a.repairs) {
    expect(c.confidence).toBeGreaterThan(0.75)
    expect(confidence[220]).toBeGreaterThan(180)
    expect(confidence[0]).toBe(0)
    for (const i of analyze(r).inside) expect(r.mask[offset(r, i, r.box, c.dx, c.dy)] ?? 0).toBe(0)
  }
})
test('Search radius and quality change work budgets', () => {
  const r = fixture()
  expect(radius({ ...r.settings, radius: 'hlSmall' }, 10, 10)).toBe(15)
  expect(radius({ ...r.settings, radius: 'hlCustom', distance: 2000 }, 10, 10)).toBe(2000)
  r.settings.quality = 'hlFast'
  const fast = finish(processRegion(r))
  r.settings.quality = 'hlHigh'
  const high = finish(processRegion(r))
  expect(high.evaluated).toBeGreaterThan(fast.evaluated)
  expect(high.repairs[0]!.iterations).toBeGreaterThan(0)
  expect(linear[255]).toBe(1)
})
test('Abort before dispatch and during CPU fallback discards result', async () => {
  const controller = new AbortController()
  const signal = controller.signal
  await expect(runRegion(fixture(), () => controller.abort(), signal)).rejects.toThrow(
    'hlCancelled',
  )
  await expect(
    run(
      {
        region: fixture(),
        ticket: {
          taskId: 1,
          sessionId: 's',
          documentId: 'd',
          sourceLayerId: 'a',
          targetLayerId: 'a',
          sourceRevision: '1',
          targetRevision: '1',
          strokeId: 'z',
        },
      },
      () => {},
      signal,
    ),
  ).rejects.toThrow('hlCancelled')
})
