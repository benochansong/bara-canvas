import { test, expect } from 'vitest'
import {
  de00,
  de76,
  lab,
  xyz,
  linear,
  difference,
  describe,
  type RGBA,
} from '../engines/color/space'
import { sampleColor, sampleBox } from '../engines/color/sample'
import { createEngine, type Query } from '../engines/wand/engine'
import { scanline, cleanup } from '../engines/wand/fill'
import { defaults, presets, schema, type Settings } from '../engines/wand/settings'
import { matcher } from '../engines/wand/match'
import { at, full } from '../engines/selection/mask'
const white: RGBA = [255, 255, 255, 255],
  red: RGBA = [255, 0, 0, 255],
  blue: RGBA = [0, 0, 255, 255],
  gray = (x: number): RGBA => [x, x, x, 255]
function scenario(fn: (x: number, y: number) => RGBA, width = 100, height = 100) {
  const engine = createEngine(),
    doc = { width, height }
  return (
    patch: Partial<Settings> = {},
    job: Partial<Query> = {},
    signal = new AbortController().signal,
  ) =>
    engine(
      {
        doc,
        source: 'a',
        kind: 'wand',
        seed: { x: 0, y: 0 },
        o: { ...defaults, tolerance: 0, aa: false, ...patch },
        ...job,
      },
      async (b) => {
        const data = new Uint8ClampedArray(b.width * b.height * 4)
        for (let y = 0; y < b.height; y++)
          for (let x = 0; x < b.width; x++) data.set(fn(x + b.x, y + b.y), 4 * (y * b.width + x))
        return { ...b, data }
      },
      () => {},
      signal,
    )
}
test('wand settings and sample geometry', () => {
  expect(defaults).toMatchObject({
    aa: true,
    contiguous: true,
    tolerance: 32,
    diagonal: false,
    metric: 'cwMax',
    size: 1,
  })
  for (const p of presets) expect(schema.safeParse({ ...defaults, ...p }).success).toBe(true)
  expect(schema.safeParse({ ...defaults, tolerance: 256 }).success).toBe(false)
  for (const size of [1, 3, 5, 11, 31, 51, 101]) {
    expect(sampleBox({ width: 101, height: 101 }, { x: 50, y: 50 }, size).width).toBe(size)
    expect(sampleBox({ width: 101, height: 101 }, { x: 0, y: 0 }, size).height).toBe((size + 1) / 2)
  }
  expect(() => sampleBox({ width: 3, height: 3 }, { x: 3, y: 0 }, 3)).toThrow()
  const pixels = {
    width: 3,
    height: 1,
    data: Uint8ClampedArray.of(...red, 0, 0, 255, 85, 0, 255, 0, 0),
  }
  expect(sampleColor(pixels, 'cwWeighted')).toEqual([191, 0, 64, 113])
  expect(sampleColor(pixels, 'cwMean')).toEqual([128, 0, 128, 113])
  expect(sampleColor(pixels, 'cwMedian')).toEqual([128, 0, 128, 85])
})
test('E · max channel boundaries, euclidean, normalized, luminance, alpha policies', () => {
  const p = describe([200, 100, 50, 255]),
    o = { ...defaults, tolerance: 20 }
  const { test, matches } = matcher([p], o)
  for (const [r, g, b, yes] of [
    [210, 110, 60, true],
    [220, 120, 70, true],
    [221, 100, 50, false],
    [180, 80, 30, true],
  ] as const)
    expect(matches(test(r, g, b, 255))).toBe(yes)
  const q = describe(gray(100))
  expect(difference(q, describe(gray(120)), 'cwMax')).toBe(20)
  expect(difference(q, describe([121, 100, 100, 255]), 'cwMax')).toBe(21)
  expect(difference(q, describe(gray(120)), 'cwEuclidean')).toBeCloseTo(Math.sqrt(1200))
  expect(difference(q, describe(gray(120)), 'cwNormalized')).toBe(20)
  expect(difference(q, describe(gray(120)), 'mgLight')).toBeCloseTo(20)
  expect(test(200, 100, 50, 0)).toBe(Infinity)
  expect(matcher([p], { ...o, alpha: 'cwInclude' }).test(200, 100, 50, 150)).toBe(Infinity)
})
test('D65, G/H · Lab and CIEDE2000 reference differences', () => {
  expect(linear(255)).toBe(1)
  expect(linear(10)).toBeCloseTo(0.003035, 5)
  const d = xyz(255, 255, 255)
  d.forEach((v, i) => expect(v).toBeCloseTo([0.95047, 1, 1.08883][i]!, 5))
  expect(lab(255, 0, 0)[0]).toBeCloseTo(53.2408, 3)
  expect(de76([50, 20, 30], [50, 20, 30])).toBe(0)
  expect(de76([50, 0, 0], [60, 0, 0])).toBe(10)
  // Sharma, Wu and Dalal, https://hajim.rochester.edu/ece/sites/gsharma/ciede2000/
  for (const [l, a, b, m, d, e, expected] of [
    [50, 2.6772, -79.7751, 50, 0, -82.7485, 2.0425],
    [50, 0, 0, 50, -1, 2, 2.3669],
    [50, 2.49, -0.001, 50, -2.49, 0.001, 7.1792],
  ] as const)
    expect(de00([l, a, b], [m, d, e])).toBeCloseTo(expected, 4)
})
test('A/B · exact white, red half, tolerance maximum, bounded global', async () => {
  expect((await scenario(() => white)()).mask.count).toBe(10000)
  const split = scenario((x) => (x < 50 ? red : blue))
  expect((await split()).mask.count).toBe(5000)
  const more = await split({ tolerance: 255 })
  expect(more.mask.count).toBe(10000)
  expect(more.stats.hits).toBeGreaterThan(0)
  expect(
    (await split({ contiguous: false }, { bounds: { x: 2, y: 2, width: 7, height: 9 } })).mask
      .count,
  ).toBe(63)
})
test('C · disconnected, Similar, Grow, add, subtract, intersect and border', async () => {
  const islands = scenario((x, y) => (y < 20 && (x < 20 || (x >= 50 && x < 70)) ? red : white))
  const old = (await islands()).mask
  expect(old.count).toBe(400)
  expect((await islands({ contiguous: false })).mask.count).toBe(800)
  expect((await islands({}, { old, kind: 'cwSimilar' })).mask.count).toBe(800)
  expect((await islands({}, { old, kind: 'cwGrow' })).mask.count).toBe(400)
  for (const mode of ['add', 'subtract', 'intersect'] as const)
    expect((await islands({ mode }, { old, seed: { x: 51, y: 1 } })).mask.count).toBe(
      mode === 'add' ? 800 : mode === 'subtract' ? 400 : 0,
    )
  const box = scenario((x, y) =>
    x > 20 && x < 80 && y > 20 && y < 80 && (x === 21 || x === 79 || y === 21 || y === 79)
      ? red
      : white,
  )
  const a = await box({ background: 'cwWhite' }, { kind: 'cwBackground' })
  expect(at(a.mask, 40, 40)).toBe(0)
  const b = await box({ background: 'cwWhite', invert: true }, { kind: 'cwBackground' })
  expect(at(b.mask, 40, 40)).toBe(255)
})
test('D/F/J · diagonals, hidden RGB, gradient stops and seamless tiles', async () => {
  const diag = scenario((x, y) => (x === y ? red : white), 2, 2)
  expect((await diag()).mask.count).toBe(1)
  expect((await diag({ diagonal: true })).mask.count).toBe(2)
  expect(
    (await scenario((x) => (x ? [0, 255, 0, 0] : [255, 0, 0, 0]), 2, 1)({ metric: 'cwAlpha' })).mask
      .count,
  ).toBe(2)
  expect((await scenario((x) => gray(100 + x * 5), 6, 1)({ tolerance: 10 })).mask.count).toBe(3)
  const wide = scenario((x, y) => (x < 399 && y < 500 ? white : blue), 513, 513)
  expect((await wide()).mask.count).toBe(399 * 500)
  await expect(wide({}, { source: 'rev2' }, AbortSignal.abort())).rejects.toThrow()
})
test('I · scanline compared with independent reference flood on random grids', () => {
  let n = 29
  for (const w of [1, 2, 17, 257])
    for (const diagonal of [false, true])
      for (let k = 0; k < 12; k++) {
        const data = Uint8Array.from({ length: w * 19 }, () =>
          (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 2 ** 32 < 0.66 ? 1 : 0,
        )
        const expected = new Uint8Array(data.length),
          stack = [k]
        while (stack.length) {
          const i = stack.pop()!
          if (!data[i] || expected[i]) continue
          expected[i] = 255
          for (let j = 0; j < 9; j++) {
            const x = (j % 3) - 1,
              y = Math.floor(j / 3) - 1
            if ((diagonal || !x || !y) && (i % w) + x >= 0 && (i % w) + x < w)
              stack.push(i + x + y * w)
          }
        }
        const actual = scanline(data, w, diagonal, k).map((x) => (x === 255 ? 255 : 0))
        expect(actual).toEqual(expected)
      }
})
test('hard barriers, softening, despeckle, edge anti-alias and reset', async () => {
  const run = scenario((x, y) => (x < 40 && y < 40 ? white : blue))
  const hard = await run({ protect: true, tolerance: 255 })
  expect(hard.mask.count).toBeLessThan(10000)
  const aa = await run({ aa: true })
  expect(at(aa.mask, 39, 39)).toBeLessThan(255)
  const soft = await run({ aa: true, radius: 2 })
  expect(soft.mask.count).toBeGreaterThan(aa.mask.count)
  expect((await run({ aa: true })).mask.sum).toBe(aa.mask.sum)
  expect(cleanup(Uint8Array.of(0, 255, 0, 255, 0, 255, 0, 255, 0), 3, true, false)[4]).toBe(255)
  expect(cleanup(Uint8Array.of(0, 0, 0, 0, 255, 0, 0, 0, 0), 3, false, true)[4]).toBe(0)
  expect(
    (await run({ mode: 'subtract', tolerance: 255 }, { old: full({ width: 100, height: 100 }) }))
      .mask.count,
  ).toBe(0)
})
