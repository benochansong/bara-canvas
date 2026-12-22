import { it, expect } from 'vitest'
import {
  defaults,
  parse,
  encode,
  presets,
  settings,
  points,
  roman,
  ops,
  type Settings,
} from '../engines/luma/model'
import {
  luminance,
  transfer,
  evaluate,
  evaluator,
  zone,
  range,
  lut,
  combine,
  protection,
} from '../engines/luma/math'
import {
  analyze,
  generate,
  preview,
  sample,
  batch,
  display,
  style,
  warning,
  falseIndex,
} from '../engines/luma/engine'
import { align, warp, identity, blend, baseline, weights } from '../engines/luma/exposure'
import { linear } from '../engines/color/space'
import { at } from '../engines/selection/mask'
import { solid } from '../engines/channels/model'
const v = defaults(),
  ex = baseline()
it('bounds preview height even when rounded width stays one pixel', () => {
  const a = { width: 1, height: 2048, data: new Uint8Array(8192).fill(255) }
  for (const exact of [false, true]) {
    const p = preview(a, v, solid(a, 255), 256, exact)
    expect([p.image.width, p.image.height, p.pixels.height, p.sampled]).toEqual([
      1,
      256,
      256,
      !exact,
    ])
    expect(at(p.pixels, 0, 255)).toBe(255)
  }
})
const im = (...pixels: number[][]) => ({
  width: pixels.length,
  height: 1,
  data: Uint8Array.from(pixels.flat()),
})
const gray = (x: number, a = 255) => [x, x, x, a]
const read = (p: Partial<Settings>, x: number) => evaluate({ ...v, ...p })(x)
const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1e-9)
it.each([
  [0, 0, 0, 0],
  [255, 255, 255, 1],
  [255, 0, 0, 0.2126],
  [0, 255, 0, 0.7152],
  [0, 0, 255, 0.0722],
])('01–05 relative %i/%i/%i', (r, g, b, x) => near(luminance(r, g, b, 'relative'), x))
it('06–10 transfer and brightness', () => {
  near(linear(128), 0.21586050011389926)
  for (let i = 0; i < 256; i++) {
    near(transfer(linear(i)), i / 255)
    near(luminance(i, i, i), i / 255)
  }
  near(luminance(42, 120, 222, 'lightness'), 132 / 255)
  near(luminance(42, 120, 222, 'average'), 128 / 255)
})
it.each(presets.slice(0, 18))('11–26 $name', ({ value: q }) => {
  const f = evaluate(q)
  near(f(0.5), q.type === 'midtones' ? 1 : 2 ** -q.level)
  for (let i = 0; i <= 256; i++) {
    const x = i / 256
    near(
      f(x),
      (q.type === 'highlights' ? x : q.type === 'shadows' ? 1 - x : 4 * x * (1 - x)) ** q.level,
    )
    expect(f(x)).toBeGreaterThanOrEqual(0)
    expect(f(x)).toBeLessThanOrEqual(1)
    if (q.level > 1) expect(f(x)).toBeLessThanOrEqual(read({ ...q, level: q.level - 1 }, x))
    else near(x + read({ type: 'shadows' }, x), 1)
  }
})
it.each(roman)('27–31 Zone %s', (name) => {
  const i = roman.indexOf(name),
    x = i / 10
  near(zone(x, i), 1)
  near(read({ type: 'zone', zones: [i] }, x), 1)
  near(read({ type: 'zone', zones: [0, 5, 10] }, x), +[0, 5, 10].includes(i))
  for (let j = 0; j < 255; j++)
    near(
      roman.reduce((a, _, k) => a + zone(j / 255, k), 0),
      1,
    )
})
it('32–35 asymmetric range and exact byte limits', () => {
  const x = (a: number) => range(a, 100, 200, 20, 30)
  near(x(100), 1)
  near(x(200), 1)
  near(x(90), 0.5)
  near(x(215), 0.5)
  near(range(201, 100, 200, 0, 0), 0)
  const p = im(gray(100), gray(200), gray(201)),
    m = preview(p, { ...v, type: 'range', lower: 0, upper: 0 })
  expect(m.pixels.sum).toBe(510)
})
it('36–38 curve, LUT and invert', () => {
  for (let i = 0; i < 7; i++) {
    const q = { ...v, type: 'curve' as const, points: points(i) },
      a = lut(q)
    for (const p of q.points) near(a[p.x]!, p.y / 255)
    for (let j = 0; j < 256; j++) near(a[j]! + evaluator({ ...q, invert: true })(j / 255), 1)
  }
})
it.each(ops)('39–43 %s', (op) =>
  near(combine(0.65, 0.55, op), [0.55, 0.65, 0.45, 0.55, 0.3575, 0.8425, 0.1][ops.indexOf(op)]!),
)
it('44–46 chroma, alpha and spatial limits', () => {
  const p = im([255, 0, 0, 255], [0, 255, 0, 255], gray(255, 0), gray(255, 128))
  const m = generate(p, { ...v, color: 'hue', hue: 0, method: 'red', density: 0.5 }, solid(p, 100))
  expect(m.sum).toBe(50)
  expect(generate(p, v).sum).toBe(
    Math.round(luminance(255, 0, 0) * 255) + Math.round(luminance(0, 255, 0) * 255) + 128,
  )
  expect(generate(p, { ...v, method: 'alpha' }).sum).toBe(638)
})
it('47–51 smooth edges, sample, histogram, previews and warnings', () => {
  const p = im(gray(0), gray(0), gray(255), gray(255), gray(255, 0))
  const m = generate(p, { ...v, feather: 1 })
  expect(at(m, 1, 0)).toBeGreaterThan(0)
  expect(at(m, 2, 0)).toBeLessThan(255)
  expect(sample(p, 1, 0, 1, v)).toMatchObject({ r: 85, valid: true, zone: 3 })
  expect(sample(p, 4, 0, 0, v).valid).toBe(false)
  const a = analyze(p, generate(p, v), v)
  expect([a.total, a.coverage, a.ratio, a.bins[0], a.selected[255]]).toEqual([4, 2, 0.5, 2, 2])
  expect([falseIndex(0, false), falseIndex(0.5, true), falseIndex(1, false)]).toEqual([0, 5, 10])
  expect(display(p, m, v, { ...style, mode: 'falseColor' }).data[0]).toBe(80)
  expect(warning(0, 128, 255, 0, true)).toEqual([true, true])
  expect(warning(0, 128, 255, 0, false)).toEqual([false, false])
})
it('62,63 protect highlights and shadows', () => {
  const q = { ...v, protectHigh: 1, protectLow: 1 }
  near(protection(q, 1, 255, 255, 255), 0)
  near(protection(q, 0, 0, 0, 0), 0)
  near(protection(q, 0.5, 128, 128, 128), 1)
})
it('66–68,71 normalized weights, zero fallback, transparent and protected pixels', () => {
  expect(weights(0.5, ex)).toEqual([0.25, 1, 0.25])
  const a = im(gray(0), gray(132, 0)),
    b = im(gray(128), gray(177, 0)),
    c = im(gray(255), gray(212, 0))
  expect(blend([b, b, b], ex).data).toEqual(im(gray(128), gray(0, 0)).data)
  expect(blend([a, b, c], { ...ex, dark: 0, normal: 0, bright: 0 }).data[0]).toBe(128)
  expect(blend([a, b, c], ex, solid(a, 255)).data[0]).toBe(128)
  expect(blend([a, b, c], ex).data[7]).toBe(0)
})
it('69–70 translation, ambiguity and rotation', () => {
  const im = { width: 96, height: 96, data: new Uint8Array(96 * 96 * 4) }
  for (let i = 0; i < 96 ** 2; i++)
    im.data.set(
      gray(
        Math.round(
          128 + 62 * Math.sin((i % 96) * 0.21) + 56 * Math.cos(Math.floor(i / 96) * 0.31) + (i % 7),
        ),
      ),
      i * 4,
    )
  const shifted = warp(im, { ...identity(), x: 6, y: -4 })
  expect(align(im, shifted)).toMatchObject({ x: -6, y: 4, reliable: true })
  expect(warp(im, { ...identity(), angle: 180 }).data[0]).toBe(im.data.at(-4))
  im.data.fill(255)
  expect(align(im, im).reliable).toBe(false)
})
it('72 validated preset bundle', () => {
  expect(presets).toHaveLength(36)
  expect(parse(encode(presets))).toEqual(presets)
  expect(() => parse('{"version":2}')).toThrow()
  expect(() => settings.parse({ ...v, white: 0 })).toThrow()
})
it('79–80 full, shared and tiled results on every pixel', () => {
  const a = { width: 257, height: 257, data: new Uint8Array(257 * 257 * 4) }
  for (let i = 0; i < a.data.length; i += 4) a.data.set(gray((i / 4) % 256), i)
  const orig = a.data.slice(),
    all = batch(a, v, [0, 1, 2])
  for (const [i, m] of all.entries()) {
    const direct = generate(a, { ...v, level: i + 1 })
    for (let y = 0; y < 257; y++)
      for (let x = 0; x < 257; x++) {
        const n = at(m, x, y)
        if (
          n !== at(direct, x, y) ||
          n !== Math.round(255 * (((y * 257 + x) % 256) / 255) ** (i + 1))
        )
          throw Error('tile ' + x + ',' + y)
      }
  }
  expect(a.data.every((x, i) => x === orig[i])).toBe(true)
})
