import { test, expect } from 'vitest'
import { polar, rgb } from '../engines/color/polar'
import type { RGBA } from '../engines/color/space'
import {
  defaults,
  setMode,
  settings,
  swatch,
  modes,
  spaces,
  curves,
  remap,
  type Options,
  type Swatch,
} from '../engines/range/settings'
import {
  band,
  falloff,
  filter,
  hue,
  merge,
  color,
  light,
  distance,
} from '../engines/range/membership'
import { createRange } from '../engines/range/engine'
import { at, full } from '../engines/selection/mask'
import { same } from '../engines/lasso/raster'
import type { Bounds } from '../core/types/geometry'
const red: RGBA = [255, 0, 0, 255],
  blue: RGBA = [0, 0, 255, 255],
  green: RGBA = [0, 255, 0, 255],
  gray: RGBA = [128, 128, 128, 255]
const point = (rgba: RGBA, x = 10, y = 10) => swatch({ x, y }, rgba)
const R = point(red),
  B = point(blue, 88)
const doc = { width: 100, height: 100 }
const reader = (fn: (x: number, y: number) => RGBA) => async (b: Bounds) => {
  const data = new Uint8ClampedArray(b.width * b.height * 4)
  for (let y = 0; y < b.height; y++)
    for (let x = 0; x < b.width; x++) data.set(fn(x + b.x, y + b.y), 4 * (y * b.width + x))
  return { ...b, data }
}
const halves = reader((x) => (x < 50 ? red : blue))
const run = (
  samples: Swatch[] = [R],
  patch: Partial<Options> = {},
  read = halves,
  execute = createRange(),
) =>
  execute(
    { doc, scale: 1, source: 'd', o: { ...defaults, fuzz: 0, ...patch }, samples, preview: true },
    read,
    () => {},
    new AbortController().signal,
  )
test('A–D · reference primaries, undefined gray, reversible HSV/HSL', () => {
  expect(polar(255, 0, 0)).toEqual({ h: 0, s: 100, sl: 100, v: 100, l: 50 })
  expect(polar(0, 255, 0).h).toBe(120)
  expect(polar(0, 0, 255).h).toBe(240)
  expect(polar(128, 128, 128)).toMatchObject({ h: null, s: 0, sl: 0 })
  for (let i = 0; i < 256; i++) {
    const a: RGBA = [i, 255 - i, (i * 61) % 256, 255],
      p = polar(a[0], a[1], a[2])
    expect(rgb(p.h, p.s, p.v)).toEqual(a)
    expect(rgb(p.h, p.sl, p.l, true)).toEqual(a)
  }
})
test('E–G · wrap, asymmetric shoulders, binary threshold, include and exclude', () => {
  const o = { ...defaults, angle: 2.5, width: 25, left: 0, right: 0 }
  expect([355, 0, 5, 10, 180, 90, 240, 15].map((a) => hue(a, o))).toEqual([1, 1, 1, 1, 0, 0, 0, 0])
  expect(hue(345, { ...o, left: 10 })).toBeCloseTo(0.5)
  expect([10, 20, 30].map((d) => falloff(d, 10, 30))).toEqual([1, 0.5, 0])
  expect(falloff(12, 12, 12)).toBe(1)
  expect(falloff(12.1, 12, 12)).toBe(0)
  for (const curve of curves) {
    const list = Array.from({ length: 101 }, (_, i) => falloff(i, 0, 100, curve))
    expect(list.every((v, i) => v >= 0 && v <= (list[i - 1] ?? 1))).toBe(true)
  }
  expect(merge(0.8, 0.25)).toBeCloseTo(0.6)
})
test('21 modes and range constraints, luminance and saturation', () => {
  for (const m of modes) expect(settings.safeParse(setMode(m)).success).toBe(true)
  const levels = (m: Options['mode']) =>
    [red, green, blue, gray, [0, 0, 0, 255], [255, 255, 255, 255]].map((c) =>
      Math.round(filter(setMode(m), color(c as RGBA), 255)),
    )
  expect(levels('crReds')).toEqual([1, 0, 0, 0, 0, 0])
  expect(levels('crGreens')).toEqual([0, 1, 0, 0, 0, 0])
  expect(levels('crBlues')).toEqual([0, 0, 1, 0, 0, 0])
  expect(levels('crWhites')).toEqual([0, 0, 0, 0, 0, 1])
  expect(levels('crNeutrals')).toEqual([0, 0, 0, 1, 0, 0])
  expect(levels('crBlacks')).toEqual([0, 0, 1, 0, 1, 0])
  expect(levels('crHigh')).toEqual([1, 1, 1, 0, 0, 0])
  expect(levels('crLow')).toEqual([0, 0, 0, 1, 1, 1])
  expect(levels('crHighlights')[5]).toBe(1)
  expect(levels('crMidtones')[3]).toBe(1)
  expect(levels('crShadows')[4]).toBe(1)
  expect(light(color(gray), { ...defaults, luma: 'crRelative' })).toBeCloseTo(55.044, 2)
  expect(filter(setMode('crShadows'), color(red), 0)).toBe(0)
  expect(band(25, [40, 60, 30, 12])).toBe(0.5)
})

test('H · exact area, duplicate invariance, weights, alpha and histogram', async () => {
  const a = await run()
  expect(a.mask.count).toBe(5000)
  expect(a.bins.crRed[255]).toBe(5000)
  expect(a.bins.crHueBin[240]).toBe(5000)
  expect(a.palette).toHaveLength(2)
  expect((await run([R, R])).mask.sum).toBe(a.mask.sum)
  const m = await run([
    { ...R, weight: 0.8 },
    { ...R, exclude: true, weight: 0.25 },
  ])
  expect(at(m.mask, 12, 14)).toBe(153)
  expect((await run([R, B, { ...R, exclude: true }])).mask.box.x).toBe(50)
  expect((await run([{ ...R, enabled: false }])).mask.count).toBe(0)
  const g = await run(
    [],
    setMode('crNeutrals'),
    reader((x) => (x < 10 ? [50, 30, 10, 0] : gray)),
  )
  expect(g.bins.crHueBin[0]).toBe(0)
  expect(g.bins.crOpacity[0]).toBe(1000)
  expect(g.visible).toBe(9000)
  expect(g.palette[0]!.count).toBe(9000)
})
test('I · pair colours to their own coordinates and remap samples', async () => {
  const blocks = reader((x) => (x < 20 || x >= 80 ? red : blue))
  expect((await run([R], {}, blocks)).mask.count).toBe(4000)
  const a = await run(
    [R, B],
    { localized: true, range: 12, pixels: true, spatial: 'crHard' },
    blocks,
  )
  expect(at(a.mask, 10, 10)).toBe(255)
  expect(at(a.mask, 88, 10)).toBe(0)
  expect((await run([R], { localized: true, range: 0 })).mask.count).toBe(1)
  const scaled = remap(
    { kind: 'range', version: 1, ...doc, settings: defaults, samples: [R] },
    { width: 200, height: 50 },
  )
  expect(scaled[0]).toMatchObject({ x: 21, y: 5 })
})
test('J · alpha endpoint, inversion, partial editing', async () => {
  const read = reader((x) => [0, 0, 255, x < 50 ? 127 : 128])
  const a = await run([], { mode: 'crAlpha', alpha: [0, 127, 0, 0] }, read)
  expect(at(a.mask, 49, 0)).toBe(255)
  expect(at(a.mask, 50, 0)).toBe(0)
  expect(
    (await run([], { mode: 'crAlpha', alpha: [0, 127, 0, 0], invert: true }, read)).mask.box.x,
  ).toBe(50)
  const engine = createRange()
  for (const operation of ['intersect', 'subtract', 'add'] as const) {
    const result = await engine(
      {
        doc,
        scale: 1,
        source: 'old',
        o: { ...defaults, operation },
        old: full(doc),
        samples: [{ ...R, weight: 0.5 }],
      },
      halves,
      () => {},
      new AbortController().signal,
    )
    expect(at(result.mask, 1, 1)).toBe(
      operation === 'intersect' ? 128 : operation === 'subtract' ? 127 : 255,
    )
  }
})
test('K · stripe to full parity, cache, palette determinism and invalidation', async () => {
  const d = { width: 533, height: 261 }
  const read = reader((x, y) => [(x % 32) * 7, (y % 16) * 14, 50, 240])
  const exec = createRange()
  const doRun = (stripe: number, fuzz = 110) =>
    exec(
      {
        doc: d,
        source: 'striped',
        stripe,
        scale: 1,
        o: { ...defaults, space: 'cw00', fuzz, feather: 2 },
        samples: [R, B],
      },
      read,
      () => {},
      new AbortController().signal,
    )
  const a = await doRun(261),
    b = await doRun(37)
  expect(same(a.mask, b.mask)).toBe(true)
  expect(b.palette).toEqual(a.palette)
  expect(b.bins).toEqual(a.bins)
  expect(b.stats.distanceHits).toBeGreaterThan(0)
  const precise = await doRun(37, 14)
  expect(precise.mask.count).toBeLessThan(b.mask.count)
  const controller = new AbortController()
  controller.abort()
  await expect(
    exec(
      { doc, source: 'x', scale: 1, o: defaults, samples: [] },
      read,
      () => {},
      controller.signal,
    ),
  ).rejects.toMatchObject({ name: 'AbortError' })
})
test('weighted metrics, sampled skin, independent key colours and spill', async () => {
  for (const space of spaces) {
    const o = { ...defaults, space }
    expect(distance(color(red), color(red), o)).toBe(0)
    expect((await run([R], { ...o, fuzz: 0 })).mask.count).toBe(5000)
    expect((await run([R], { ...o, fuzz: 200 })).mask.sum).toBeGreaterThanOrEqual(5000 * 255)
  }
  expect(
    distance(color(blue), color(red), { ...defaults, space: 'crWeighted', weights: [1, 2, 1] }),
  ).toBeCloseTo(255 / Math.sqrt(2))
  expect(
    (
      await run(
        [point(gray)],
        setMode('crSkin'),
        reader(() => gray),
      )
    ).mask.count,
  ).toBe(10000)
  const a = await run(
    [],
    setMode('crGreen'),
    reader((x) => (x < 50 ? green : blue)),
  )
  expect(a.mask.count).toBe(5000)
  expect(a.preview?.spill?.[49]).toBe(255)
  expect((await run([], setMode('crBlue'))).mask.box.x).toBe(50)
  expect((await run([R], { ...setMode('crGreen'), angle: 0 })).mask.count).toBe(5000)
})

test('adversarial palette turnover, all preset schemas and exact white', async () => {
  const { presets } = await import('../engines/range/presets')
  expect(presets).toHaveLength(30)
  for (const o of presets) expect(settings.safeParse(o).success).toBe(true)
  const noise = reader((x, y) => [x * 2, y * 2, (x * 11 + y * 31) % 256, 255])
  const execute = createRange()
  const a = await run([R, B], { space: 'cw76', fuzz: 155 }, noise, execute)
  expect(a.stats.entries).toBeLessThanOrEqual(8192)
  const b = await execute(
    {
      doc,
      scale: 1,
      stripe: 7,
      source: 'd',
      o: { ...defaults, space: 'cw76', fuzz: 155 },
      samples: [R, B],
    },
    noise,
    () => {},
    new AbortController().signal,
  )
  expect(same(a.mask, b.mask)).toBe(true)
  const whites = await run(
    [],
    presets[0],
    reader((x) => (x < 50 ? [255, 255, 255, 255] : [254, 254, 254, 255])),
  )
  expect(whites.mask.count).toBe(5000)
})
test('histogram gates, user sample scope, brightness softness and transform', async () => {
  const gate = await run([], { mode: 'crHigh', limit: { channel: 'crRed', lo: 210, hi: 255 } })
  expect(gate.mask.count).toBe(5000)
  const o = setMode('crBlues')
  expect((await run([R], { ...o, restrict: false })).mask.count).toBe(5000)
  expect((await run([R], { ...o, restrict: true })).mask.count).toBe(0)
  const g = color([161, 161, 161, 255])
  const high = setMode('crHighlights')
  expect(filter({ ...high, fuzz: 0 }, g, 255)).toBe(0)
  expect(filter(high, g, 255)).toBeGreaterThan(0)
  const { reframeSelection } = await import('../engines/selection/filters')
  const r = reframeSelection(
    {
      saved: [],
      revision: 1,
      recipe: { kind: 'range', version: 1, settings: defaults, samples: [R], ...doc },
    },
    doc,
    [1, 0, 15, 0, 1, 18, 0, 0, 1],
  )
  expect(r.recipe?.kind === 'range' && r.recipe.samples[0]).toMatchObject({ x: 25, y: 28 })
})
