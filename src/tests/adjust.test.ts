import { test, expect } from 'vitest'
import { layerDefaults } from '../core/layer/model'
import { plan } from '../core/layer/operations'
import { createDocument } from '../core/document/model'
import { defaults, kinds, schema, type Adjustment } from '../engines/adjust/model'
import { compile, lookup, membership, gradient } from '../engines/adjust/color'
import { levels, interpolate, removePoint, setPoint, sCurve } from '../engines/adjust/curves'
import { collect, histogram, auto, automatics, summary, otsu } from '../engines/adjust/histogram'
import { pickLevel, inputDoc } from '../engines/adjust/input'
import { builtins, gradients, filters, decode, encode } from '../engines/adjust/presets'
import { adjustPixels, type AdjustmentLayer } from '../engines/adjust/render'
import { linear } from '../engines/color/space'
import { requiredFeatures } from '../engines/file/project/migration'
import { lum } from '../engines/blend/math'
const layer = (adjustment: Adjustment): AdjustmentLayer => ({
  ...layerDefaults('Adj', 2, 1),
  adjustment,
  type: 'adjustment',
  resourceId: null,
  parameterVersion: 1,
  processingVersion: 1,
})
const rgb = (a: Adjustment, r = 128, g = r, b = g) => compile(a)(r, g, b, 33, 71)
const original = [47, 103, 201]
test.each([
  'brightnessContrast',
  'levels',
  'curves',
  'exposure',
  'vibrance',
  'hueSaturation',
  'colorBalance',
  'channelMixer',
  'selectiveColor',
] as const)('%s · exact default bytes', (kind) => {
  expect(rgb(defaults(kind), 47, 103, 201).map(Math.round)).toEqual(original)
})
test.each(kinds)('%s · finite, immutable settings and RGBA coverage', (kind) => {
  const a = defaults(kind),
    saved = structuredClone(a)
  const raw = new Uint8ClampedArray([255, 12, 0, 0, 27, 88, 153, 128]),
    pixels = raw.slice()
  adjustPixels(pixels, 2, layer(a))
  expect(pixels.slice(0, 4)).toEqual(raw.slice(0, 4))
  expect(pixels[7]).toBe(128)
  expect(a).toEqual(saved)
  for (const v of [0, 1, 113, 254, 255])
    expect(
      rgb(a, v, 255 - v, 19).every((n) => Number.isFinite(n) && n >= -1e-6 && n <= 255.00001),
    ).toBe(true)
})
test('levels · endpoints, output, gamma and reversed levels', () => {
  const p = { black: 10, white: 210, low: 30, high: 180, gamma: 2 }
  expect(levels(9, p)).toBe(30)
  expect(levels(211, p)).toBe(180)
  expect(levels(60, p)).toBe(105)
  expect(levels(10, { ...p, high: 0, low: 255 })).toBe(255)
  const a = defaults('levels')
  expect(pickLevel(a, [35, 28, 12], 'black').channels[1]!.black).toBe(35)
  expect(pickLevel(a, [209, 228, 198], 'white').channels[2]!.white).toBe(228)
  expect(rgb(pickLevel(a, [70, 80, 90], 'gray'), 70, 80, 90).map(Math.round)).toEqual([80, 80, 80])
  expect(pickLevel(a, [0, 0, 0], 'gray')).toBe(a)
})
test('curves · insert, collide, move, remove, protect endpoints, LUT matches Hermite within 0.0001', () => {
  const a = defaults('curves'),
    base = a.channels[0]!,
    points = setPoint(base, -1, 128, 204)
  expect(points).toHaveLength(3)
  expect(setPoint(points, -1, 128, 50)).toHaveLength(3)
  expect(setPoint(points, 1, 289, 501)[1]).toEqual({ x: 254, y: 255 })
  expect(removePoint(points, 0)).toBe(points)
  expect(removePoint(points, 1)).toEqual(base)
  a.channels[0] = sCurve()
  const lut = lookup(a)![0]!,
    f = interpolate(a.channels[0])
  for (let x = 0; x < 256; x++) {
    expect(Math.abs(lut[x]! - f(x))).toBeLessThan(0.0001)
    if (x) expect(lut[x]).toBeGreaterThanOrEqual(lut[x - 1]!)
  }
  expect(lookup(a)![1]).toBe(lut)
})
test.each([-1, 1])('exposure %s EV in linear light', (ev) => {
  const v = rgb({ ...defaults('exposure'), ev }, 114)[0]
  expect(linear(v)).toBeCloseTo(linear(114) * 2 ** ev, 6)
})
test('vibrance saturation and skin protection', () => {
  const a = defaults('vibrance')
  const c = rgb({ ...a, saturation: -100 }, 200, 100, 20)
  expect(new Set(c).size).toBe(1)
  expect(rgb({ ...a, vibrance: 85, skin: 100 }, 180, 140, 100)[0]).toBeLessThan(
    rgb({ ...a, vibrance: 85, skin: 0 }, 180, 140, 100)[0],
  )
})
test('hue rotation, range selection, neutral safety and wrap', () => {
  const a = defaults('hueSaturation'),
    band = a.bands[1]!
  band.hue = 120
  expect(rgb(a, 255, 0, 0)).toEqual([0, 255, 0])
  expect(rgb(a, 0, 0, 255)).toEqual([0, 0, 255])
  expect(rgb(a, 19)).toEqual([19, 19, 19])
  expect(membership(359, band)).toBe(membership(1, band))
  expect(membership(30, band)).toBeCloseTo(0.5, 6)
})
test('balance midtone gain and preserve luminosity', () => {
  const a = defaults('colorBalance')
  a.bands[1]!.red = 100
  expect(rgb({ ...a, preserve: false })[0]).toBeCloseTo(191.75, 2)
  expect(lum(rgb(a))).toBeCloseTo(128, 6)
})
test('black and white, photo filter zero density, independent mixer channels', () => {
  expect(new Set(rgb(defaults('blackWhite'), 120, 60, 88)).size).toBe(1)
  expect(rgb({ ...defaults('photoFilter'), density: 0 }, 22, 144, 88).map(Math.round)).toEqual([
    22, 144, 88,
  ])
  const a = defaults('channelMixer')
  a.rows[0]!.red = 0
  a.rows[1]!.red = 100
  expect(rgb(a, 30, 90, 120)).toEqual([0, 120, 120])
})
test('gradient midpoint, linear mode, reverse and stable dither', () => {
  const a = defaults('gradientMap')
  expect(rgb({ ...a, reverse: true }, 12)[0]).toBeCloseTo(243, 6)
  a.stops[0]!.mid = 25
  expect(gradient(a.stops, false)(25)[0]).toBeCloseTo(127.5, 6)
  expect(gradient(a.stops, true)(25)[0]).toBeCloseTo(187.516, 2)
  expect(rgb({ ...a, dither: true })).toEqual(rgb({ ...a, dither: true }))
})
test('relative and absolute selective color with full red membership', () => {
  const a = defaults('selectiveColor')
  a.bands[0]!.cyan = 50
  expect(rgb(a, 200, 0, 0)[0]).toBe(100)
  expect(rgb({ ...a, relative: false }, 200, 0, 0)[0]).toBe(72.5)
})
test('invert twice, posterize 4, threshold includes cut', () => {
  const a = defaults('invert')
  expect(rgb(a, ...rgb(a, 43, 98, 211))).toEqual([43, 98, 211])
  expect(rgb(defaults('posterize'), 57, 145, 232)).toEqual([85, 170, 255])
  expect(rgb(defaults('threshold'), 128)[0]).toBe(255)
  expect(rgb(defaults('threshold'), 127)[0]).toBe(0)
})
test('histogram weight, 5 channels, empty, Otsu, percentiles, auto and flat rejection', () => {
  const h = collect(
    histogram(),
    new Uint8ClampedArray([0, 0, 0, 0, 25, 25, 25, 255, 225, 225, 225, 128]),
  )
  expect(h.count).toBe(2)
  for (const bins of h.bins) expect(bins.reduce((s, v) => s + v, 0)).toBeCloseTo(1 + 128 / 255, 8)
  expect(summary(h.bins[0]!).ajMedian).toBe(25)
  // Equally optimal white-inclusive cuts are 26..225, midpoint 125.5 rounds up.
  expect(otsu(h.bins[3]!)).toBe(126)
  const endpoints = collect(histogram(), new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]))
  expect(otsu(endpoints.bins[3]!)).toBe(128)
  const adjacent = collect(histogram(), new Uint8ClampedArray([65, 65, 65, 255, 66, 66, 66, 255]))
  expect(otsu(adjacent.bins[3]!)).toBe(66)
  const a = auto(h, 'ajAutoLevels')!
  expect(rgb(a, 25)[0]).toBe(0)
  expect(rgb(a, 225)[0]).toBe(255)
  for (const op of automatics) {
    expect(schema.safeParse(auto(h, op)).success).toBe(true)
    for (const v of [0, 127, 255])
      expect(auto(collect(histogram(), new Uint8ClampedArray([v, v, v, 255])), op)).toBeUndefined()
  }
})
test.each([0, 0.5, 1])('strength and mask apply once at %s', (opacity) => {
  const l = { ...layer(defaults('invert')), opacity }
  for (const alpha of [0, 64, 128, 255]) {
    const data = new Uint8ClampedArray([0, 0, 0, 47])
    adjustPixels(data, 1, l, undefined, new Uint8ClampedArray([0, 0, 0, alpha]))
    expect(data[0]).toBeCloseTo(Math.round(alpha * opacity), 0)
    expect(data[3]).toBe(47)
  }
})
test('preview split, opacity, order and multiply preserve coverage', () => {
  const l = layer(defaults('invert')),
    data = new Uint8ClampedArray([32, 64, 88, 255, 32, 64, 88, 77])
  adjustPixels(data, 2, { ...l, compare: { axis: 'x', cut: 1 } })
  expect([...data]).toEqual([32, 64, 88, 255, 223, 191, 167, 77])
  adjustPixels(data, 2, { ...l, blendMode: 'multiply' })
  expect(data[0]).toBe(Math.round((32 * 223) / 255))
  expect(data[7]).toBe(77)
  const b = layer({ ...defaults('brightnessContrast'), brightness: 30 })
  const apply = (a: AdjustmentLayer, b: AdjustmentLayer) => {
    const bytes = new Uint8ClampedArray([80, 80, 80, 128])
    adjustPixels(bytes, 1, a)
    adjustPixels(bytes, 1, b)
    return bytes[0]
  }
  expect(apply(l, b)).toBe(205)
  expect(apply(b, l)).toBe(145)
})
test('presets roundtrip, validation and unknown types', () => {
  expect(builtins).toHaveLength(30)
  expect(gradients).toHaveLength(20)
  expect(new Set(filters.map((v) => v.color)).size).toBe(20)
  expect(decode(encode(builtins))).toEqual(builtins)
  expect(() => decode('{"version":1,"presets":[],"script":"x"}')).toThrow()
  const g = defaults('gradientMap')
  for (const bad of [
    { kind: 'fake' },
    { ...g, stops: [g.stops[0], ...g.stops] },
    {
      ...defaults('curves'),
      channels: Array(4).fill([
        { x: 0, y: 0 },
        { x: 0, y: 4 },
        { x: 255, y: 255 },
      ]),
    },
    {
      ...defaults('levels'),
      channels: Array(4).fill({ ...defaults('levels').channels[0], black: 255 }),
    },
    ...[NaN, Infinity, 21].map((ev) => ({ ...defaults('exposure'), ev })),
    { ...defaults('exposure'), gamma: 0 },
  ])
    expect(schema.safeParse(bad).success).toBe(false)
})
test('project feature gating, duplicate independence and isolated input scope', () => {
  const d = createDocument({
    width: 2,
    height: 1,
    name: 'Test',
    background: 'transparent',
    color: '#ffffff',
  })
  expect(requiredFeatures(d.layers)).not.toContain('adjustmentsV1')
  const a = layer(defaults('curves'))
  d.layers.push(a)
  d.activeLayerId = a.id
  expect(requiredFeatures(d.layers)).toContain('adjustmentsV1')
  const b = plan(d, [a.id], { kind: 'duplicateLayer' })!.after.layers.at(-1) as AdjustmentLayer
  expect(b.adjustment).toEqual(a.adjustment)
  expect(b.adjustment).not.toBe(a.adjustment)
  const g = {
    ...layerDefaults('g', 2, 1),
    type: 'group' as const,
    resourceId: null,
    composition: 'isolated' as const,
  }
  a.parentId = g.id
  d.layers.push(g)
  expect(inputDoc(d, a.id, 'ajIn').layers).toHaveLength(0)
  expect(
    inputDoc(
      { ...d, layers: [...d.layers.slice(0, -1), { ...g, composition: 'passThrough' }] },
      a.id,
      'ajIn',
    ).layers,
  ).toHaveLength(d.layers.length - 2)
})
