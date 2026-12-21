import { expect, test } from 'vitest'
import { TipCache } from '../engines/brush/tip'
import { Stroke, type PaintTarget } from '../engines/brush/engine'
import { StrokePath, point, diameter, type Dab } from '../engines/brush/path'
import { clamp, defaults, preset, schema, type Settings } from '../engines/brush/settings'
import { accumulate, paint } from '../engines/brush/composite'
import { identity, translate, mul, rotate, scale, project } from '../engines/transform/matrix'
import { build } from '../engines/selection/mask'
const red = { hex: '#ff0000', alpha: 100 }
const canvas = { width: 512, height: 512 }
function stamp(o: Partial<PaintTarget> = {}, settings: Partial<Settings> = {}, x = 10.5, y = 10.5) {
  const stroke = new Stroke(
    {
      ...canvas,
      doc: canvas,
      matrix: identity,
      locked: false,
      mask: false,
      read: (_i, _x, _y, w, h) => new Uint8ClampedArray(w * h * 4),
      ...o,
    },
    { ...defaults, ...settings },
    red,
  )
  stroke.path.add(point({ x, y }))
  stroke.path.finish()
  while (!stroke.flush(0)) continue
  return stroke
}
const alpha = (s: Stroke, x = 10, y = 10) =>
  s.updated.get((x >> 8) + 32 * (y >> 8))?.data[4 * ((y % 256) * 256 + (x % 256)) + 3] ?? 0
test('size limits, presets and defaults', () => {
  expect(schema.parse({})).toEqual(preset('brHard'))
  expect(clamp('size', 0.3)).toBe(1)
  expect(clamp('size', 5000.1)).toBe(5000)
  expect(preset('brFlat')).toMatchObject({ angle: 45, roundness: 30 })
  expect(schema.safeParse({ spacing: 0 }).success).toBe(false)
})
test('hardness falloff, rotated ellipses and bounded LRU independent of diameter', () => {
  const c = new TipCache(2),
    soft = c.get(preset('brSoft'), 100),
    hard = c.get(defaults, 100)
  expect(soft.sample(0, 0)).toBe(1)
  expect(soft.sample(25, 0)).toBeCloseTo(0.5, 1)
  expect(hard.sample(25, 0)).toBe(1)
  expect(hard.sample(50, 0)).toBeCloseTo(0.5, 2)
  expect(c.get(defaults, 100)).toBe(hard)
  const v = c.get({ ...defaults, roundness: 20, angle: 90 }, 5000)
  expect(v.sample(700, 0)).toBe(0)
  expect(v.sample(0, 700)).toBe(1)
  expect(c.bytes).toBe(2049 * 8)
  expect(c.get(preset('brSoft'), 100)).not.toBe(soft)
})
test('different input cadence retains fractional spacing and final endpoint', () => {
  function run(xs: number[], smoothing = 0) {
    const d: Dab[] = [],
      p = new StrokePath({ ...defaults, size: 100, smoothing }, (v) => d.push(v))
    for (const x of xs) p.add(point({ x, y: 1 }))
    p.finish()
    return d.map((v) => v.x)
  }
  expect(run([2, 2])).toEqual([2])
  expect(run([2, 4, 6, 13, 21, 22, 37])).toEqual(run([2, 37]))
  expect(run([2, 37])).toEqual([2, 12, 22, 32, 37])
  expect(run([2, 32], 100)).toEqual([2, 12, 22, 32])
  expect(run([42], 100)).toEqual([42])
})
test('opacity caps one stroke, new stroke builds independently and selection scales once', () => {
  const a = stamp({}, { opacity: 50 })
  expect(alpha(a)).toBe(128)
  const b = stamp({ read: () => a.updated.get(0)!.data }, { opacity: 50 })
  expect(alpha(b)).toBe(192)
  const half = stamp({ selection: build(canvas, 128) }, { opacity: 50 })
  expect(alpha(half)).toBe(64)
  expect(stamp({ selection: build(canvas) }).updated.size).toBe(0)
})
test('flow and alpha multiply and stationary input does not add pigment', () => {
  const v = accumulate(accumulate(0.1, 0.1), 0.1)
  expect(v).toBeCloseTo(0.271, 7)
  const dst = new Uint8ClampedArray(4),
    src = dst.slice()
  paint(defaults, red, false, false)(dst, src, 0, v)
  expect([...dst]).toEqual([255, 0, 0, 69])
  paint({ ...defaults, opacity: 50 }, { ...red, alpha: 50 }, false, false)(dst, src, 0, 1)
  expect(dst[3]).toBe(64)
  const s = stamp({}, { flow: 10 })
  s.path.add(point({ x: 10.5, y: 10.5 }))
  s.flush()
  expect(alpha(s)).toBe(26)
})
test('alpha lock retains transparent pixels and semitransparent silhouette, mask uses luminance', () => {
  expect(stamp({ locked: true }).updated.size).toBe(0)
  const dst = new Uint8ClampedArray(4)
  paint(defaults, red, true, false)(dst, Uint8ClampedArray.of(1, 2, 3, 128), 0, 1)
  expect([...dst]).toEqual([255, 0, 0, 128])
  paint(defaults, { hex: '#808080', alpha: 100 }, false, true)(dst, dst.slice(), 0, 1)
  expect(dst[0]).toBe(128)
})
test('rotated tip spans all four tiles and clips to negative bounds', () => {
  const s = stamp({}, preset('brFlat'), 256, 256)
  expect(s.updated.size).toBe(4)
  for (const x of [255, 256]) for (const y of [255, 256]) expect(alpha(s, x, y)).toBe(255)
  expect(alpha(stamp({}, {}, -1, 0), 0, 0)).toBe(255)
  expect(stamp({}, {}, -100, 0).tiles.size).toBe(0)
})
for (const matrix of [
  translate(100, 90),
  mul(translate(80, 60), mul(rotate(45), scale(-2, 0.5))),
  translate(-10, -10),
  scale(3),
  scale(0.2),
]) {
  test('local pixel center maps into brush under ' + matrix.join(','), () => {
    const { x, y } = project(matrix, { x: 10.5, y: 10.5 })
    expect(alpha(stamp({ matrix }, { size: 1 }, x, y))).toBe(255)
  })
}
test('singular mapping rejected and synthetic pen dynamics keep tilt, twist and minimum', () => {
  expect(() => stamp({ matrix: scale(0) })).toThrow('badTransform')
  const s = { ...defaults, size: 100, pressure: true }
  expect(diameter(s, 0)).toBe(10)
  expect(diameter(s, 0.5)).toBeCloseTo(55)
  expect(
    point({ x: 0, y: 0 }, {
      pointerType: 'pen',
      pressure: 0.2,
      tiltX: -35,
      twist: 91,
    } as PointerEvent),
  ).toMatchObject({ pressure: 0.2, tiltX: -35, twist: 91 })
  expect(
    point({ x: 0, y: 0 }, { pointerType: 'mouse', pressure: 0 } as PointerEvent).pressure,
  ).toBe(1)
})
