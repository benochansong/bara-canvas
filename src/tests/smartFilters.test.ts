import { expect, test } from 'vitest'
import {
  type Kind,
  type Filter,
  create,
  empty,
  kinds,
  order,
  copyStack,
  change,
  parameters,
  recover,
} from '../engines/filters/model'
import { registry, run, stage, frame } from '../engines/filters/engine'
import { calculate, stats, clearFilters } from '../engines/filters/cache'
import { aperture, kernel } from '../engines/filters/blur'
import { builtins, decode, encode, instantiate } from '../engines/filters/presets'
import { brush, localMask, vector } from '../engines/filters/masks'
import { layerDefaults, type Layer } from '../core/layer/model'
import { build, at } from '../engines/selection/mask'
import { requiredFeatures } from '../engines/file/project/migration'
const w = 31,
  h = 73,
  size = { width: w, height: h }
const layer: Layer = { ...layerDefaults('Layer', w, h), type: 'raster', resourceId: 'chip' }
const chart = (fn: (x: number, y: number, k: number) => number, alpha = 255) =>
  Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) =>
    i % 4 === 3 ? alpha : fn(((i / 4) % w) | 0, Math.floor(i / (4 * w)), i % 4),
  )
const base = chart((x, y, k) => (x * 11 + y * 4 + k * 32) % 256, 190)
const flat = chart(() => 90)
const edge = chart((x) => (x < 15 ? 40 : 190))
const node = (type: Kind, fields: object = {}): Filter => ({
  ...create(type),
  parameters: parameters.parse({ type, ...fields }),
})
const stack = (...filters: Filter[]) => ({ ...empty(), filters })
const render = (type: Kind, fields: object = {}, data: Uint8ClampedArray = base) =>
  stage(frame(data, w), node(type, fields))
const value = (d: Uint8ClampedArray, x = 15, y = 36) => d[4 * (y * w + x)]!
const same = (a: Uint8ClampedArray, b: Uint8ClampedArray) => a.every((v, i) => v === b[i])
const impulse = chart((x, y) => (x === 15 && y === 36 ? 255 : 0))
test('registry and stack lifecycle · create duplicate order enable delete', () => {
  expect(registry).toHaveLength(22)
  const a = stack(create('motionBlur'), create('findEdges')),
    b = order(a, 0, 1, true)
  expect(copyStack(a).filters[0]!.id).not.toBe(a.filters[0]!.id)
  expect(b.filters[1]!.id).not.toBe(a.filters[0]!.id)
  expect(b.filters[1]!.parameters).not.toBe(a.filters[0]!.parameters)
  expect(b.filters[1]!.parameters).toEqual(a.filters[0]!.parameters)
  const c = change(order(a, 1, 0), 0, { enabled: false })
  expect(c.filters[0]!.parameters.type).toBe('findEdges')
  expect(same(run(frame(base, w), c), render('motionBlur'))).toBe(true)
  expect(run(frame(base, w), { ...a, filters: [] })).toBe(base)
  expect(requiredFeatures([layer])).not.toContain('smartStackV1')
  expect(requiredFeatures([{ ...layer, filterStack: a }])).toContain('smartStackV1')
})
test.each(kinds)('%s · immutable input, alpha, finite, tiled and full agreement', (type) => {
  const input = base.slice(),
    f = node(type)
  const p = frame(input, w),
    a = stage(p, f, 7),
    b = stage(p, f, h)
  expect(same(input, base)).toBe(true)
  expect(a.every((v, i) => i % 4 !== 3 || v === 190)).toBe(true)
  expect(a.every(Number.isFinite)).toBe(true)
  expect(a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i]!)), 0)).toBe(0)
  expect(registry.find((r) => r.type === type)!.controls.length).toBeGreaterThan(0)
})
test.each([
  'gaussianBlur',
  'boxBlur',
  'motionBlur',
  'radialBlur',
  'surfaceBlur',
  'lensBlur',
  'unsharpMask',
  'median',
  'dustScratches',
  'sharpen',
  'addNoise',
  'mosaic',
  'pixelate',
] as const)('%s · zero or one cell identity', (kind) => {
  const f = create(kind),
    fields = { ...f.parameters } as Record<string, unknown>
  for (const k of ['radius', 'radiusX', 'radiusY', 'distance', 'amount', 'strength', 'size'])
    if (k in fields) fields[k] = k === 'size' ? 1 : 0
  expect(same(render(kind, fields), base)).toBe(true)
})
test('Gaussian, sigma radius / 3, box average, transparency and large radius error', () => {
  expect(kernel(4.3).reduce((a, b) => a + b)).toBeCloseTo(1, 10)
  for (const radius of [2.5, 33, 1000])
    expect(same(render('gaussianBlur', { radius }, flat), flat)).toBe(true)
  expect(value(render('boxBlur', { radiusX: 1, radiusY: 0 }, impulse))).toBe(85)
  const hidden = new Uint8ClampedArray([255, 0, 0, 0, 0, 0, 255, 255, 0, 255, 0, 0])
  const d = stage(frame(hidden, 3), node('boxBlur', { radiusX: 1, spread: true }))
  expect([...d.slice(4, 8)]).toEqual([0, 0, 255, 85])
  const expected = kernel(24),
    dot = chart((_, y) => (y === 36 ? 255 : 0))
  const actual = render('gaussianBlur', { radius: 24 }, dot)
  const errors = expected.map((v, i) => Math.abs(value(actual, 10, 12 + i) - v * 255))
  console.log('GAUSS24_MAX', Math.max(...errors))
  expect(Math.max(...errors)).toBeLessThan(2)
})
test('motion angle, radial shared pivot, bilateral edge and focal plane', () => {
  const x = render('motionBlur', { distance: 8, angle: 0 }, impulse),
    y = render('motionBlur', { distance: 8, angle: 90 }, impulse)
  expect(value(x, 13)).toBeGreaterThan(0)
  expect(value(y, 13)).toBe(0)
  for (const mode of ['spin', 'zoom'])
    expect(value(render('radialBlur', { mode }, impulse))).toBe(255)
  expect(same(render('radialBlur', { mode: 'spin' }), render('radialBlur', { mode: 'zoom' }))).toBe(
    false,
  )
  expect(value(render('surfaceBlur', { threshold: 6 }, edge), 14)).toBe(40)
  expect(aperture(24, 'circle', 0, 6)).not.toEqual(aperture(24, 'hexagon', 0, 6))
  const lens = node('lensBlur', { depth: 'depthMap', focus: 77 })
  expect(same(stage(frame(base, w), { ...lens, depthMap: localMask(build(size, 77)) }), base)).toBe(
    true,
  )
  expect(
    same(stage(frame(base, w), { ...lens, depthMap: localMask(build(size, 222)) }), base),
  ).toBe(false)
})
test('detail, flat gray, unsharp, ringing control, threshold', () => {
  for (const k of ['sharpen', 'sharpenMore', 'oilPaint'] as const)
    expect(same(render(k, {}, flat), flat)).toBe(true)
  const spot = chart((x, y) => (x === 15 && y === 36 ? 140 : 90))
  const low = value(render('gaussianBlur', { radius: 3 }, spot))
  expect(value(render('unsharpMask', { radius: 3, amount: 100 }, spot))).toBe(140 + 140 - low)
  expect(same(render('unsharpMask', { threshold: 255 }), base)).toBe(true)
  expect(value(render('smartSharpen', { reduce: 100 }, spot))).toBeLessThan(
    value(render('smartSharpen', { reduce: 0 }, spot)),
  )
  expect(value(render('highPass', {}, flat))).toBe(128)
  expect(value(render('median', {}, impulse))).toBe(0)
  expect(value(render('dustScratches', { threshold: 255 }, impulse))).toBe(255)
  expect(value(render('dustScratches', { threshold: 128 }, impulse))).toBe(0)
})
test('noise statistics, reproducibility, deblocking, anisotropic diffusion', () => {
  const noisy = render('addNoise', { amount: 8, distribution: 'gaussian', seed: 91 }, flat)
  expect(
    same(noisy, render('addNoise', { amount: 8, distribution: 'gaussian', seed: 91 }, flat)),
  ).toBe(true)
  expect(noisy.every((v, i) => i % 4 !== 0 || (v === noisy[i + 1] && v === noisy[i + 2]))).toBe(
    true,
  )
  const variance = (d: Uint8ClampedArray) =>
    d.reduce((n, v, i) => (i % 4 === 0 ? n + (v - 90) ** 2 : n), 0) / (w * h)
  const reduced = render('noiseReduction', {}, noisy)
  console.log(
    'NOISE_VAR',
    variance(noisy),
    variance(reduced),
    'EDGE',
    value(render('noiseReduction', {}, edge)) - value(render('noiseReduction', {}, edge), 14),
  )
  expect(variance(noisy)).toBeGreaterThan(90)
  expect(variance(noisy)).toBeLessThan(120)
  expect(variance(reduced)).toBeLessThan(variance(noisy) * 0.5)
  const blocks = chart((x) => (x < 8 ? 100 : 112))
  expect(
    same(
      render('noiseReduction', { jpeg: true }, blocks),
      render('noiseReduction', { jpeg: false }, blocks),
    ),
  ).toBe(false)
  expect(same(render('diffuse'), render('diffuse'))).toBe(true)
  expect(same(render('diffuse', { mode: 'anisotropic' }), render('diffuse'))).toBe(false)
})
test('relief, Sobel, glow, representative grid and average', () => {
  const ramp = chart((x) => x * 8)
  expect(value(render('emboss', { angle: 0 }, ramp))).toBeGreaterThan(
    value(render('emboss', { angle: 180 }, ramp)),
  )
  expect(value(render('findEdges', { invert: false }, edge))).toBeGreaterThan(100)
  expect(value(render('glowingEdges', {}, edge))).toBeGreaterThan(0)
  expect(value(render('mosaic', { size: 4 }, ramp), 0)).toBe(12)
  expect(value(render('pixelate', { size: 4 }, ramp), 0)).toBe(16)
})
test('blend and mask weights, vector, paint, gradient, order and cache', () => {
  const f = node('highPass'),
    p = frame(flat, w),
    mask = localMask(build(size, 128))
  expect(stage(p, { ...f, opacity: 0 })).toBe(flat)
  expect(value(stage(p, f))).toBe(128)
  expect(value(stage(p, { ...f, blendMode: 'multiply' }))).toBe(45)
  const s = { ...stack({ ...f, mask }), mask, vector: vector(layer, false) }
  const d = run(p, s)
  expect(value(d)).toBe(100)
  expect(value(d, 0)).toBe(90)
  const a = { x: 0, y: 15 },
    b = { x: 20, y: 15 }
  const painted = brush(size, undefined, a, b, 2, 0)
  expect(at(painted.pixels!, 10, 15)).toBe(0)
  expect(at(brush(size, painted, a, b, 1, 255, true).pixels!, 10, 15)).toBe(134)
  const all = stack(create('addNoise'), create('gaussianBlur'), create('highPass'))
  expect(same(run(p, all, 5), run(p, all, 1000))).toBe(true)
  expect(same(run(p, order(all, 2, 0)), run(p, all))).toBe(false)
  clearFilters()
  calculate('a', all, flat, w)
  const stages = stats.stages
  calculate('a', change(all, 2, { opacity: 44 }), flat, w)
  expect(stats.stages - stages).toBe(1)
  calculate('b', all, flat, w)
  expect(stats.stages - stages).toBe(4)
  expect(stats.bytes).toBeLessThanOrEqual(stats.limit)
})
test('portable packs, invalid settings and isolated unknown records', () => {
  expect(builtins).toHaveLength(30)
  expect(decode(encode(builtins))).toEqual(builtins)
  expect(instantiate(builtins[0]!)[0]!.enabled).toBe(true)
  expect(() => decode('{"version":1,"script":"x"}')).toThrow()
  expect(() => parameters.parse({ type: 'gaussianBlur', radius: Infinity })).toThrow()
  const s = stack(create('motionBlur')),
    bad = recover({ ...s, filters: [...s.filters, { type: 'future' }] })
  expect(bad.filters).toEqual(s.filters)
  expect(bad.unavailable?.[0]).toContain('future')
})
