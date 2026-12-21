import { expect, test } from 'vitest'
import { layerDefaults, type Layer } from '../core/layer/model'
import { at, pixels, build } from '../engines/selection/mask'
import { coverage, inDocument, maskSchema } from '../engines/clipboard/mask'
import {
  identity,
  inverse,
  project,
  scale,
  translate,
  transformed,
  pt,
} from '../engines/transform/matrix'
import { createMask, editMask, projectedMask, linkMask } from '../engines/masks/raster'
import {
  emptyEdges,
  refine,
  gradient,
  defaultGradient,
  ramp,
  types,
  blends,
} from '../engines/masks/edits'
import { geometry, numeric, placeMask, resetTransform, unchanged } from '../engines/masks/geometry'
import { featherBytes, clearFeather, precompute, hydrate } from '../engines/masks/feather'
import { kernel } from '../engines/magnetic/edges'
const l: Layer = { ...layerDefaults('Steps', 1024, 32), type: 'raster', resourceId: null }
const step = pixels(l, { x: 512, y: 0, width: 512, height: 32 }, () => 255)
const mask = createMask(l, l, 'lmShowSelection', step)
const read = (x: number, feather = 0, density = 1) =>
  coverage({ ...mask, feather, density })(x + 0.5, 12.5)
test.each([1, 0, 0.5, 0.85])('Density %f is independent of source alpha', (d) => {
  expect(read(100, 0, d)).toBeCloseTo(1 - d, 10)
  expect(read(513, 0, d)).toBe(1)
  expect(coverage({ ...mask, density: d, inverted: true })(513, 1)).toBeCloseTo(1 - d, 10)
})
test('Zero feather restores original exact raster after repeated previews', () => {
  const before = read(511, 2)
  expect(read(511, 9)).toBeGreaterThan(before)
  expect(read(511, 2)).toBe(before)
  expect([read(511), read(512)]).toEqual([0, 1])
  expect(at(step, 511, 4)).toBe(0)
  expect(read(511, 2, 0.5)).toBeCloseTo((1 + before) / 2, 10)
})
test.each(['lmReveal', 'lmHide'] as const)('Uniform %s keeps outer edges at radius 1000', (k) => {
  const m = { ...createMask(l, l, k), feather: 1000 }
  expect(coverage(m)(0, 0)).toBe(k === 'lmReveal' ? 1 : 0)
  expect(coverage(m)(1023, 31)).toBe(k === 'lmReveal' ? 1 : 0)
})
test.each([0.5, 2, 10, 30, 100])('Step response continuity and error at sigma %f', (r) => {
  const k = kernel(r),
    center = (k.length - 1) / 2
  let sum = 0,
    max = 0,
    last = 0
  for (let i = 0; i < k.length; i++) {
    sum += k[i]!
    const value = read(512 + i - center, r)
    expect(value).toBeGreaterThanOrEqual(last)
    max = Math.max(max, Math.abs(255 * (sum - value)))
    last = value
  }
  console.info('MASK_STEP_ERROR', r, max)
  expect(max).toBeLessThan(r <= 12 ? 0.51 : 4.5)
})
test('Worker patch cache is pixel-versioned and independent of viewport and density', () => {
  clearFeather()
  const m = { ...mask, feather: 2 }
  hydrate(m, precompute(m, l))
  const bytes = featherBytes()
  expect(bytes).toBeGreaterThan(0)
  expect(coverage(m, scale(4))(2046, 50)).toBe(read(511, 2))
  expect(read(511, 2, 0.7)).toBeCloseTo(0.3 + read(511, 2) * 0.7)
  expect(featherBytes()).toBe(bytes)
  expect(coverage({ ...m, pixels: build(l) })(511, 12)).toBe(0)
  clearFeather()
})
test('Actual tiled Gaussian uses neighbors across 512px and raw tiles', () => {
  const big = { ...l, height: 384 }
  const a = createMask(
    big,
    big,
    'lmShowSelection',
    pixels(big, { x: 512, y: 0, width: 512, height: 384 }, () => 255),
  )
  const f = coverage({ ...a, feather: 2 })
  for (let x = 500; x < 525; x++) expect(f(x + 0.5, 12.5)).toBe(read(x, 2))
})
test('Raw and effective selection project the transform once, including disabled coverage', () => {
  const m = { ...numeric(l, mask, 'x', 5), density: 0.5 }
  expect(at(projectedMask(l, l, m), 516, 12)).toBe(0)
  expect(at(projectedMask(l, l, m, true), 516, 12)).toBe(128)
  expect(at(projectedMask(l, l, m, true), 517, 12)).toBe(255)
  expect(at(projectedMask(l, l, { ...m, enabled: false }, true), 10, 12)).toBe(255)
})
test('Move, link changes, layer translation and transform reset preserve local grid', () => {
  const a = numeric(l, mask, 'x', 6.5),
    b = transformed(l, translate(20, 5))
  expect(geometry(b, a).x).toBeCloseTo(26.5, 7)
  const c = linkMask(b, a, false)
  expect(geometry(l, c).x).toBeCloseTo(26.5, 7)
  expect(geometry(b, linkMask(b, c, true)).x).toBeCloseTo(26.5, 7)
  expect(geometry(b, resetTransform(c)).x).toBe(20)
  expect(a.pixels).toBe(step)
})
test('Scale, rotate, skew and inverse address the same local pixel under reflection', () => {
  const x = numeric(l, mask, 'sx', 150),
    y = numeric(l, x, 'height', 16)
  expect(geometry(l, y)).toMatchObject({ width: 1536, height: 16 })
  const r = numeric(l, y, 'rotation', 37)
  expect(geometry(l, r).rotation).toBeCloseTo(37, 8)
  const m = numeric(l, numeric(l, r, 'skewY', 5), 'flipX', 1)
  const p = project(m.transform, pt(514.5, 8.5)),
    q = project(inverse(m.transform), p)
  expect(q.x).toBeCloseTo(514.5, 8)
  expect(q.y).toBeCloseTo(8.5, 8)
  expect(coverage(m)(p.x, p.y)).toBe(1)
  expect(numeric(l, mask, 'width', 256, true)).toMatchObject({ pixels: step })
  expect(geometry(l, numeric(l, mask, 'width', 256, true)).height).toBeCloseTo(8, 8)
})
test.each(['flipX', 'flipY'] as const)('%s is an involution about a custom origin', (k) => {
  const a = numeric(l, mask, 'pivotX', 177)
  expect(unchanged(a, numeric(l, numeric(l, a, k, 1), k, 1))).toBe(true)
})
test.each([0, NaN, Infinity, -10])('Invalid width %s cannot collapse the matrix', (value) => {
  expect(() => numeric(l, mask, 'width', value)).toThrow()
})
test('Duplicate and move placements preserve independent edits and identity rules', () => {
  const dest = { ...l, x: 400, width: 256 }
  const copy = placeMask(inDocument(l, mask), dest, 'mxPlace')
  expect(copy.id).not.toBe(mask.id)
  expect(copy.pixels).toBe(step)
  expect(geometry(dest, copy).x).toBe(0)
  expect(editMask(dest, copy, undefined, 0).pixels?.count).toBe(0)
  expect(at(step, 512, 4)).toBe(255)
  expect(geometry(dest, placeMask(mask, dest, 'mxFit')).width).toBe(256)
  expect(geometry(dest, placeMask(mask, dest, 'mxCenter')).pivot.x).toBe(528)
  expect(placeMask(mask, dest, 'mxPlace', true).id).toBe(mask.id)
})
test('Schema defaults and invalid project fields', () => {
  expect(maskSchema.parse({ ...mask, feather: undefined, density: undefined })).toMatchObject({
    density: 1,
    feather: 0,
    transform: identity,
  })
  for (const props of [
    { density: -1 },
    { density: 1.1 },
    { feather: 1001 },
    { feather: -0.1 },
    { transform: scale(0) },
    { initialTransform: scale(0) },
  ])
    expect(maskSchema.safeParse({ ...mask, ...props }).success).toBe(false)
})
const gray = pixels(l, { x: 510, y: 2, width: 5, height: 12 }, (x, y) =>
  x >= 510 && x < 515 && y >= 2 && y < 14 ? 140 : 0,
)
test('Expand preserves a gray step across tile edges', () =>
  expect(at(refine(gray, { ...emptyEdges, expand: 2 }), 516, 8)).toBe(140))
test('Contract shrinks from both sides', () => {
  const out = refine(gray, { ...emptyEdges, contract: 2 })
  expect([511, 512, 513].map((x) => at(out, x, 8))).toEqual([0, 140, 0])
})
test('Smooth removes isolated noise', () =>
  expect(
    refine(
      pixels(l, { x: 5, y: 3, width: 1, height: 1 }, (x, y) => (x === 5 && y === 3 ? 255 : 0)),
      { ...emptyEdges, smooth: 100 },
    ).count,
  ).toBe(0))
test('Contrast holds pure endpoints and intermediate values', () => {
  expect(at(refine(gray, { ...emptyEdges, contrast: 50 }), 512, 8)).toBe(165)
  expect(refine(step, { ...emptyEdges, contrast: 100 })).toBe(step)
})
test.each([-10, 0, 5, 10])('Shift %f includes fractional morphology', (shift) => {
  const out = refine(step, { ...emptyEdges, shift })
  expect(at(out, 511, 8)).toBe(shift <= 0 ? 0 : shift === 5 ? 128 : 255)
  expect(at(out, 512, 8)).toBe(shift < 0 ? 0 : 255)
})
const g = { ...defaultGradient(l), start: pt(0.5, 0.5), end: pt(100.5, 0.5) }
test.each(types)('Gradient %s has deterministic stops', (kind) => {
  const sample = ramp({ ...g, kind, stops: [{ offset: 50, value: 60 }] })
  expect(sample(kind === 'mxAngle' ? -49.5 : 50.5, 0.5)).toBeCloseTo(60, 7)
})
test.each(blends)('Blend %s respects selection weights and does not mutate', (blend) => {
  const a = build(l, 100)
  const out = gradient(a, identity, { ...g, blend, from: 200, to: 200 }, gray)
  const expected = {
    mxNormal: 200,
    mxMultiply: (100 * 200) / 255,
    mxScreen: 255 - (155 * 55) / 255,
    mxDarken: 100,
    mxLighten: 200,
  }
  expect(at(out, 512, 8)).toBe(Math.round(100 + ((expected[blend] - 100) * 140) / 255))
  expect(at(out, 511, 1)).toBe(100)
  expect(at(a, 512, 8)).toBe(100)
})
test('Gradient reversal, midpoint, dithering and zero opacity', () => {
  expect(ramp({ ...g, reverse: true })(0.5, 0.5)).toBe(255)
  expect(ramp({ ...g, middle: 20 })(20.5, 0.5)).toBeCloseTo(127.5, 5)
  expect(gradient(step, identity, { ...g, opacity: 0 })).toBe(step)
  expect(gradient(step, identity, { ...g, dither: true }).tiles).toEqual(
    gradient(step, identity, { ...g, dither: true }).tiles,
  )
})
