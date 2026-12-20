import { it, expect } from 'vitest'
import {
  signed,
  alpha,
  combine,
  blur,
  invert,
  morph,
  lut,
  points,
  curves,
} from '../engines/styles/masks'
import { normal, profile, maskStats, clearMasks } from '../engines/styles/shading'
import { makeFx, makeStyle, styleSchema, sunlight, type Fx } from '../engines/styles/model'
import { professional } from '../engines/styles/professional'
import { processStyle } from '../engines/styles/renderer'
import { origin } from '../engines/blend/math'
const w = 59,
  box = { x: 0, y: 0, width: w, height: w },
  space = { box, page: box, scale: 1 },
  index = (x: number, y = 29) => 4 * (x + w * y)
const raw = new Uint8ClampedArray(w * w * 4)
for (let y = 16; y <= 42; y++)
  for (let x = 16; x <= 42; x++) raw.set([160, 128, 112, 255], index(x, y))
function render(stack: Fx[], fill = 1, light = sunlight, input = raw) {
  const data = input.slice()
  processStyle(
    { data, width: w, height: w, inverse: origin, zoom: 1, light, space },
    makeStyle(...stack),
    fill,
  )
  return data
}
it('distance sign, subpixel coverage, hole, diagonal, dilation and erosion', () => {
  const a = alpha(raw),
    d = signed(a, w)
  expect(d[index(15) / 4]).toBe(0.5)
  expect(d[index(16) / 4]).toBe(-0.5)
  expect(d[index(15, 15) / 4]).toBeCloseTo(Math.SQRT2 - 0.5)
  expect(morph(a, d, 2)[index(14) / 4]).toBe(1)
  expect(morph(a, d, -2)[index(17) / 4]).toBe(0)
  expect(combine(a, invert(a), 'union').every((v) => v === 1)).toBe(true)
  a[index(29) / 4] = 0
  a[index(28) / 4] = 0.25
  const b = signed(a, w)
  expect(b[index(29) / 4]).toBeGreaterThan(0)
  expect(b[index(28) / 4]).toBe(0.25)
  expect(signed(new Float32Array(9), 3, 8).every((d) => d === 8)).toBe(true)
})
it.each([0, 3, 19])('blur symmetry and mass %i', (r) => {
  const a = new Float32Array(w * w)
  a[index(29) / 4] = 1
  const b = blur(a, w, r)
  expect(b.reduce((x, y) => x + y, 0)).toBeCloseTo(1, 5)
  expect(b[index(30) / 4]).toBeCloseTo(b[index(28) / 4]!, 6)
  expect(b[index(30) / 4]).toBeCloseTo(b[index(29, 28) / 4]!, 6)
  if (!r) expect(b).toBe(a)
})
it.each(['outside', 'inside', 'center'])('stroke %s', (position) => {
  const out = render([makeFx('stroke', { position, size: 4 })], 0)
  expect(out[index(15) + 3]).toBe(position === 'inside' ? 0 : 255)
  expect(out[index(16) + 3]).toBe(position === 'outside' ? 0 : 255)
  expect(out[index(29) + 3]).toBe(0)
})
it('multistroke, gradient, pattern, clipping edges', () => {
  const a = makeFx('stroke', { size: 7, fill: 'gradient' }),
    b = makeFx('stroke', { fill: 'pattern' })
  const v = render([a, b], 0)
  expect(v[index(10) + 3]).toBe(255)
  expect(v[index(15) + 3]).toBe(255)
  expect(v[index(15)]).not.toBe(render([a], 0)[index(15)])
})
it('shadow angle, knockout, global light and spread', () => {
  const e = makeFx('dropShadow', { size: 0, distance: 5, opacity: 100 })
  const v = render([e], 0, { angle: 0, altitude: 35 })
  expect(v[index(11) + 3]).toBe(255)
  expect(v[index(10) + 3]).toBe(0)
  expect(v[index(16) + 3]).toBe(0)
  expect(render([{ ...e, knockout: false }], 0)[index(29) + 3]).toBe(255)
  const independent = { ...e, global: false }
  expect(render([independent], 0)).toEqual(render([independent], 0, { angle: 243, altitude: 90 }))
  const areas = [0, 50, 100].map((spread) =>
    render([{ ...e, size: 8, spread }], 0).reduce((s, v, i) => s + (i % 4 === 3 ? v : 0), 0),
  )
  expect(areas[2]!).toBeGreaterThan(areas[1]!)
  expect(areas[1]!).toBeGreaterThan(areas[0]!)
})
it.each(['innerShadow', 'innerGlow', 'satin', 'bevel'] as const)('inside only %s', (kind) => {
  const fx = makeFx(kind)
  const v = render([fx])
  expect(v.some((n, i) => n !== raw[i])).toBe(true)
  expect(v.filter((_, i) => i % 4 === 3)).toEqual(raw.filter((_, i) => i % 4 === 3))
})
it('glow center, edge, gradient, range and deterministic noise', () => {
  const e = makeFx('innerGlow', { size: 8 })
  expect(render([{ ...e, source: 'center' }])[index(29)]).toBeGreaterThan(render([e])[index(29)]!)
  const out = makeFx('outerGlow', {
    size: 6,
    technique: 'precise',
    fill: 'gradient',
    jitter: 45,
    noise: 35,
  })
  const a = render([out], 0)
  expect(a).toEqual(render([out], 0))
  expect(a[index(15) + 3]).toBeGreaterThan(0)
  expect(a[index(7) + 3]).toBe(0)
  expect(a).not.toEqual(render([{ ...out, range: 11 }], 0))
  expect(render([out], 0, sunlight, new Uint8ClampedArray(raw.length)).some(Boolean)).toBe(false)
})
it('height, unit normals, shading variants, texture and warm light change', () => {
  const a = alpha(raw)
  for (const sobel of [true, false])
    expect(Math.hypot(...normal(a, w, index(16) / 4, 6, sobel))).toBeCloseTo(1)
  const b = makeFx('bevel'),
    stroke = makeFx('stroke', { size: 6 })
  expect(profile(b, -6, 6)).toBe(1)
  const variants = new Set<string>()
  for (const style of ['innerBevel', 'outerBevel', 'emboss', 'pillow', 'strokeEmboss'] as const)
    for (const technique of ['smooth', 'chiselHard', 'chiselSoft'] as const)
      variants.add(render([stroke, { ...b, style, technique }]).join(','))
  expect(variants.size).toBe(15)
  const v = render([b])
  expect(v).not.toEqual(render([{ ...b, down: true }]))
  expect(v).not.toEqual(render([{ ...b, texture: true }]))
  const hits = maskStats.hits
  expect(v).not.toEqual(render([b], 1, { angle: 30, altitude: 65 }))
  expect(maskStats.hits).toBeGreaterThan(hits)
})
it.each(Object.keys(curves) as (keyof typeof curves)[])('bounded curve %s', (key) => {
  const fn = lut(points(key))
  for (let i = -10; i < 110; i++) {
    expect(fn(i / 100)).toBeGreaterThanOrEqual(0)
    expect(fn(i / 100)).toBeLessThanOrEqual(1)
  }
})
it('all forty professional definitions are distinct and render pixels', () => {
  const list = professional()
  expect(new Set(list.map((v) => v.id)).size).toBe(40)
  const outputs = new Set<string>()
  for (const { value } of list) {
    expect(styleSchema.safeParse(value).success).toBe(true)
    const v = render(value.effects as Fx[])
    expect(v.some((n, i) => n !== raw[i])).toBe(true)
    outputs.add(v.join(','))
  }
  expect(outputs.size).toBe(40)
  clearMasks()
  expect(maskStats.bytes).toBe(0)
})
