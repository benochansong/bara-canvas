import { describe, test, expect } from 'vitest'
import {
  settings,
  archive,
  boundaries,
  shapes,
  step,
  plan,
  offset,
  matteDefaults,
  type Op,
  type Shape,
  type Step,
} from '../engines/modify/settings'
import { presets } from '../engines/modify/presets'
import { coord, morph, band, trimap } from '../engines/modify/morph'
import { field, nearest } from '../engines/modify/distance'
import { gaussian } from '../engines/modify/feather'
import { process, operation } from '../engines/modify/pipeline'
import { components } from '../engines/modify/components'
import { difference } from '../engines/modify/preview'
import { correct } from '../engines/modify/matte'
import { at, build, full, pixels } from '../engines/selection/mask'
import { same } from '../engines/lasso/raster'
import { readPlane, writePlane } from '../engines/selection/filters'
import { factor, physicalToDocument } from '../engines/precision/math'
const rect = (w: number, h: number, x: number, y: number, a: number, b: number) =>
  pixels({ width: w, height: h }, { x, y, width: a, height: b }, (u, v) =>
    u >= x && v >= y && u < x + a && v < y + b ? 255 : 0,
  )
const square = rect(200, 200, 50, 50, 100, 100)
const op = (k: Op, patch: Partial<Step> = {}) => step(k, { shape: 'moSquare', r: 10, ...patch })
const run = (s: Step) => process(square, plan([s])).mask
const plane = (w: number, h: number, f: (x: number, y: number) => number) =>
  Uint8Array.from({ length: w * h }, (_, i) => f(i % w, Math.floor(i / w)))
const area = (a: Uint8Array) => a.reduce((s, v) => s + v, 0) / 255
const kernel = (shape: Shape, x: number, y: number, r: number) => {
  switch (shape) {
    case 'moDisk':
      return x * x + y * y <= r * r
    case 'moSquare':
      return true
    case 'moDiamond':
      return Math.abs(x) + Math.abs(y) <= r
    case 'moCross':
      return !x || !y
    case 'moHorizontal':
      return !y
    case 'moVertical':
      return !x
    case 'moEllipse':
      return x * x + y * y * r * r <= r * r
  }
}
describe('Morphology · exact reference', () => {
  test('initialize 25 distinct valid plans and reject invalid archives', () => {
    expect(presets).toHaveLength(25)
    for (const p of presets) expect(settings.parse(p)).toEqual(p)
    expect(new Set(presets.map((p) => JSON.stringify(p))).size).toBe(25)
    const sample = {
      version: 1,
      plan: presets[0],
      presets: [{ name: 'A', favorite: true, value: presets[2] }],
    }
    expect(archive.parse(sample)).toEqual(sample)
    expect(archive.safeParse({ ...sample, version: 2 }).success).toBe(false)
    expect(settings.safeParse(plan([step('moSmooth', { r: 501 })])).success).toBe(false)
  })
  test.each(shapes)('binary and gray · %s all boundary modes', (shape) => {
    for (const b of boundaries)
      for (const grow of [false, true])
        for (const hard of [false, true]) {
          const a = plane(13, 9, (x, y) =>
            hard ? Number((x * 41 + y * 3) % 19 === 0) * 255 : (x * 31 + y * 7) % 256,
          )
          const r = 3
          const ref = a.map((_, i) => {
            let t = grow ? 0 : 255
            for (let v = -r; v <= r; v++)
              for (let u = -r; u <= r; u++)
                if (kernel(shape, u, v, r)) {
                  const x = coord((i % 13) + u, 13, b),
                    y = coord(Math.floor(i / 13) + v, 9, b)
                  if (b === 'moIgnore' && (x < 0 || y < 0)) continue
                  t = (grow ? Math.max : Math.min)(
                    t,
                    x < 0 || y < 0 ? (b === 'moFull' ? 255 : 0) : a[y * 13 + x]!,
                  )
                }
            return t
          })
          expect(morph(a, 13, r, grow, shape, b, 1)).toEqual(ref)
        }
  })
  test('full, empty, sparse and zero radius', () => {
    const m = full({ width: 10, height: 10 }),
      empty = build(m),
      small = rect(8192, 8192, 250, 250, 10, 10)
    expect(process(m, plan([step('moContract')])).mask.count).toBe(36)
    expect(process(m, plan([step('moContract')], { protect: true })).mask.count).toBe(100)
    expect(process(empty, plan([step('moExpand')])).mask.count).toBe(0)
    expect(process(small, plan([op('moExpand')])).planeBytes).toBeLessThan(4096)
    expect(process(small, plan([op('moContract')])).mask.count).toBe(0)
    for (const k of [
      'moDilate',
      'moErode',
      'moSmooth',
      'moFeather',
      'moExpand',
      'moContract',
      'moShift',
      'moContrast',
    ] as const)
      expect(process(small, plan([step(k, { r: 0 })])).mask).toBe(small)
  })
  test('partial gray example, normalized float and asymmetric offsets', () => {
    const a = Uint8Array.of(0, 64, 128, 255, 128, 64, 0)
    expect([...morph(a, 7, 1, true, 'moHorizontal')]).toEqual([64, 128, 255, 255, 255, 128, 64])
    expect([...morph(a, 7, 1, false, 'moHorizontal')]).toEqual([0, 0, 64, 128, 64, 0, 0])
    const f = Float32Array.of(0, 0.25, 1, 0)
    expect([
      ...morph(f, 4, 1, true, [
        [0, 0],
        [1, 0],
      ]),
    ]).toEqual([0, 0.25, 1, 1])
    expect([
      ...morph(f, 4, 1, false, [
        [0, 0],
        [1, 0],
      ]),
    ]).toEqual([0, 0.25, 0, 0])
    expect([...a]).toEqual([0, 64, 128, 255, 128, 64, 0])
  })
  test.each([
    ['moExpand', 120, 14400],
    ['moContract', 80, 6400],
    ['moDilate', 120, 14400],
    ['moErode', 80, 6400],
  ] as const)('A/B · %s', (k, size, count) => {
    const m = run(op(k))
    expect(m.box).toMatchObject({ width: size, height: size })
    expect(m.count).toBe(count)
  })
  test.each([
    ['moInside', 3600],
    ['moOutside', 4400],
    ['moCenter', 4000],
  ] as const)('C/D/E · %s', (side, n) => {
    expect(run(op('moBorder', { side })).count).toBe(n)
  })
  test('band, inner and outer gradient, odd center and internal outlines', () => {
    expect(run(op('moGradient')).count).toBe(8000)
    expect(run(op('moBorder', { r: 5 })).count).toBe(106 ** 2 - 96 ** 2)
    const a = readPlane(square, 0, 0, 200, 200)
    expect(area(band(a, 200, 10, 0, 'moSquare'))).toBe(3600)
    expect(area(band(a, 200, 0, 10, 'moSquare'))).toBe(4400)
    a[20100] = 0
    const s = op('moBorder', { internal: false })
    expect(area(operation(a, 200, s, plan([s])))).toBe(4000)
  })
  test.each(['moOpen', 'moClose'] as const)(
    'I/J · %s idempotent for padded gray and binary',
    (k) => {
      const s = step(k, { r: 2 }),
        p = plan([s])
      for (const n of [150, 255]) {
        const a = plane(60, 60, (x, y) =>
          x > 10 && x < 50 && y > 10 && y < 50 && (x * y) % 17 ? n : 0,
        )
        const b = operation(a, 60, s, p)
        expect(operation(b, 60, s, p)).toEqual(b)
        expect(b.every((v, i) => (k === 'moOpen' ? v <= a[i]! : v >= a[i]!))).toBe(true)
      }
    },
  )
  test('corner, thin wire and large hole protection are opt-in', () => {
    const a = plane(80, 80, (x, y) =>
      (x > 10 && x < 60 && y > 10 && y < 60) || (x >= 60 && x <= 76 && y === 35) ? 255 : 0,
    )
    const s = step('moSmooth', { r: 2 }),
      p = plan([s])
    const plain = operation(a, 80, s, p)
    expect(plain[11 * 80 + 11]).toBe(0)
    expect(operation(a, 80, { ...s, corners: true }, p)[11 * 80 + 11]).toBe(255)
    const m = writePlane({ width: 80, height: 80 }, 0, 0, 80, 80, a)
    const wire = (thin: boolean) => {
      const r = process(m, { ...p, thin }).mask
      return Array.from({ length: 17 }, (_, i) => at(r, 60 + i, 35)).filter(Boolean).length
    }
    // The r=2 disk centered at (58,35) reaches the first pixel of the wire.
    expect(wire(false)).toBe(1)
    expect(plain[35 * 80 + 60]).toBe(255)
    expect(plain[35 * 80 + 61]).toBe(0)
    expect(wire(true)).toBe(17)
    const hole = plane(80, 80, (x, y) => (x >= 35 && x < 40 && y >= 35 && y < 40 ? 0 : 255)),
      cl = step('moClose', { r: 6, max: 20 })
    expect(operation(hole, 80, cl, p)[36 * 80 + 36]).toBe(255)
    expect(operation(hole, 80, { ...cl, protectHoles: true }, p)[36 * 80 + 36]).toBe(0)
  })
})

describe('Edges and topology', () => {
  test('physical units and exact interior / exterior Euclidean distances', () => {
    expect(physicalToDocument(25.4, 'mm', 300)).toBeCloseTo(300)
    expect(factor('pt', 72)).toBe(1)
    const a = plane(9, 9, (x, y) => (x >= 2 && x <= 6 && y >= 2 && y <= 6 ? 255 : 0))
    const d = field(a, 9)
    expect(d[40]).toBe(-2.5)
    expect(d[20]).toBe(-0.5)
    expect(d[19]).toBe(0.5)
    expect(d[0]).toBeCloseTo(Math.sqrt(8) - 0.5)
    nearest(
      9,
      9,
      (i) => !!a[i],
      (i, v, j) => {
        expect(a[j]).toBe(255)
        if (i === 0) expect(v).toBe(8)
      },
    )
  })
  test('signed, proportional and subpixel shifts', () => {
    const s = step('moShift', { relative: true, shift: -25, reference: 20 })
    expect(offset(s)).toBe(-5)
    expect(run(s).count).toBe(8100)
    expect(run({ ...s, shift: 25 }).box.width).toBe(110)
    const r = process(square, plan([step('moShift', { shift: 0.5 })], { soft: false })).mask
    expect(at(r, 49, 100)).toBe(128)
  })
  test('Gaussian normalized impulse, large approximation and protected directions', () => {
    const a = plane(201, 1, (x) => (x < 100 ? 255 : 0))
    expect(gaussian(a, 201, 0)).toBe(a)
    const exact = gaussian(a, 201, 8, 'moClamp'),
      fast = gaussian(a, 201, 8, 'moClamp', true)
    expect(Math.max(...exact.map((v, i) => Math.abs(v - fast[i]!)))).toBeLessThan(7)
    expect(gaussian(a, 201, 50, 'moClamp')[100]).toBeGreaterThan(100)
    const b = plane(31, 31, (x, y) => (x === 15 && y === 15 ? 255 : 0))
    expect(gaussian(b, 31, 1)[480]).toBe(41)
    for (const method of ['moGaussian', 'moLinear', 'moDistance', 'moStep'] as const) {
      const s = step('moFeather', { method, side: 'moInside' })
      const inside = run(s),
        outside = run({ ...s, side: 'moOutside' })
      expect(inside.count).toBe(10000)
      expect(inside.sum).toBeLessThan(square.sum)
      expect(at(outside, 50, 100)).toBe(255)
      expect(outside.sum).toBeGreaterThan(square.sum)
    }
  })
  test('K · threshold equality, contrast and inversion', () => {
    const a = Uint8Array.of(0, 32, 127, 128, 255)
    const s = step('moThreshold'),
      p = plan([s])
    expect([...operation(a, 5, s, p)]).toEqual([0, 0, 0, 255, 255])
    expect([...operation(a, 5, { ...s, invert: true }, p)]).toEqual([255, 255, 255, 0, 0])
    expect(operation(a, 5, { ...s, threshold: 0 }, p).every(Boolean)).toBe(true)
    expect(operation(a, 5, { ...s, transition: 10 }, p)[3]).toBe(128)
    expect(operation(a, 5, step('moContrast', { amount: 50 }), p)[1]).toBe(0)
  })
  test('4 and 8 neighbors, protected seeds and component measures', () => {
    const a = Uint8Array.of(255, 0, 0, 0, 128, 0, 0, 0, 0)
    expect(components(a, 3, 128, false)).toHaveLength(2)
    const c = components(a, 3, 128, true, new Set([4]))[0]!
    expect(c).toMatchObject({
      id: 1,
      count: 2,
      partial: 1,
      full: 1,
      cx: 1,
      cy: 1,
      width: 2,
      height: 2,
      rim: true,
      perimeter: 8,
      protected: true,
    })
    expect(c.area).toBeCloseTo(383 / 255)
  })
  test('F · exterior, internal holes and complementary connectivity', () => {
    const a = readPlane(rect(240, 240, 20, 20, 200, 200), 0, 0, 240, 240)
    for (let j = 70; j < 170; j++) a.fill(0, j * 240 + 70, j * 240 + 170)
    const s = step('moHoles', { all: true }),
      p = plan([s])
    expect(area(a)).toBe(30000)
    expect(components(a, 240)[0]!.holes).toBe(1)
    expect(area(operation(a, 240, s, p))).toBe(40000)
    expect(area(operation(a, 240, { ...s, all: false }, p))).toBe(30000)
    const diagonal = Uint8Array.of(0, 255, 255, 255, 0, 255, 255, 255, 255)
    expect(operation(diagonal, 3, s, p)[4]).toBe(255)
    expect(operation(diagonal, 3, s, { ...p, eight: false })[4]).toBe(0)
    const m = writePlane({ width: 3, height: 3 }, 0, 0, 3, 3, diagonal)
    expect(process(m, { ...p, background: true }, [{ x: 1, y: 1, back: true }]).mask.count).toBe(7)
  })
  test('G · islands 1000/500/9/5, exact 10 and protected foreground', () => {
    const a = new Uint8Array(1600)
    a.fill(255, 0, 1000)
    a.fill(255, 1010, 1510)
    a.fill(255, 1520, 1529)
    a.fill(255, 1540, 1545)
    const s = step('moIslands'),
      p = plan([s]),
      v = operation(a, 1600, s, p)
    expect(area(v)).toBe(1500)
    expect(components(v, 1600)).toHaveLength(2)
    a[1529] = 255
    expect(area(operation(a, 1600, s, p))).toBe(1510)
    const m = writePlane({ width: 1600, height: 1 }, 0, 0, 1600, 1, a)
    expect(process(m, { ...p, seeds: true }, [{ x: 1540, y: 0, back: false }]).mask.count).toBe(
      1515,
    )
  })
  test('L · trimap covers all and partial values stay unknown', () => {
    const a = readPlane(square, 0, 0, 200, 200)
    a[20100] = 210
    const map = trimap(a, 200, 3, 3)
    expect(map[20100]).toBe(128)
    expect(map[20101]).toBe(255)
    expect(map[20050]).toBe(128)
    expect(map[0]).toBe(0)
    expect(
      [0, 128, 255].map((v) => map.filter((x) => x === v).length).reduce((a, b) => a + b),
    ).toBe(a.length)
  })
  test('M · sparse halo vs dense, multiple tile seams, statistics and differences', () => {
    const m = rect(730, 640, 245, 235, 290, 80)
    const p = plan([
      step('moOpen'),
      step('moClose'),
      step('moExpand'),
      step('moFeather', { r: 2 }),
      step('moContrast', { amount: 10 }),
    ])
    const r = process(m, p, [], 2),
      q = process(m, p, [], 2, undefined, true)
    expect(same(r.mask, q.mask)).toBe(true)
    expect(r.guide && q.guide && same(r.guide, q.guide)).toBe(true)
    expect(r.before).toMatchObject({ regions: 1, holes: 0, partial: 0, perimeter: 740 })
    expect(r.after.partial).toBeGreaterThan(0)
    expect(r.added).toBeGreaterThan(0)
    expect(difference(0, 10, false)).toEqual([66, 230, 164])
    expect(difference(255, 0, false)).toEqual([255, 99, 122])
    expect(difference(0, 0, true)).toEqual([255, 255, 255])
  })
})
test.each(['moDefringe', 'moWhite', 'moBlack'] as const)(
  'N · %s protects original, low alpha and already straight pixels',
  (k) => {
    const data = new Uint8ClampedArray(10 * 10 * 4)
    for (let i = 0; i < 100; i++) data.set([80, 120, 140, 255], i * 4)
    const edge = 40 * 4,
      fg = [80, 120, 140],
      a = 128 / 255
    data.set(
      [...fg.map((v) => Math.round(v * a + (k === 'moBlack' ? 0 : 255) * (1 - a))), 128],
      edge,
    )
    data.set([1, 2, 3, 0], 0)
    data.set([9, 10, 11, 1], 4)
    data.set([...fg, 128], 59 * 4)
    const copy = data.slice(),
      src = { width: 10, height: 10, data }
    const r = correct(src, k, matteDefaults)
    expect(data).toEqual(copy)
    expect(r.changed).toBeGreaterThan(0)
    expect(r.data.slice(0, 8)).toEqual(data.slice(0, 8))
    for (let i = 3; i < data.length; i += 4) expect(r.data[i]).toBe(data[i])
    for (let j = 0; j < 3; j++) expect(Math.abs(r.data[edge + j]! - fg[j]!)).toBeLessThanOrEqual(1)
    expect(r.data.slice(59 * 4, 60 * 4)).toEqual(data.slice(59 * 4, 60 * 4))
    const none = correct(src, k, { ...matteDefaults, sample: 1 })
    expect(none.missing).toBeGreaterThan(0)
    expect(none.data[edge]).toBe(data[edge])
  },
)

test('Premultiplied white matte is unassociated once and written back premultiplied', () => {
  const data = new Uint8ClampedArray(9 * 9 * 4)
  for (let i = 0; i < 81; i++) data.set([80, 120, 140, 255], i * 4)
  data.set([84, 94, 99, 128], 4 * 36)
  const r = correct({ width: 9, height: 9, data }, 'moWhite', matteDefaults, undefined, true)
  expect(r.changed).toBe(1)
  for (const [i, v] of [40, 60, 70, 128].entries())
    expect(Math.abs(r.data[144 + i]! - v)).toBeLessThanOrEqual(1)
})
