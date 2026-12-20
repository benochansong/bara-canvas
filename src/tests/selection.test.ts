import { it, expect, describe } from 'vitest'
import { at, build, full, combine, invert, kind, pixels, cost } from '../engines/selection/mask'
import { geometry, options, shape, operation } from '../engines/selection/shapes'
import { contours } from '../engines/selection/contours'
import { resample, feather } from '../engines/selection/filters'
import { packMask, unpackMask } from '../engines/selection/persistence'
import { translate, scale, around, rotate, pt, identity } from '../engines/transform/matrix'
import { adapter, coverage, splitAlpha } from '../engines/clipboard/mask'
const s = { width: 1920, height: 1080, resolution: 254 }
const box = { x: 100, y: 100, width: 200, height: 150 }
const rect = shape(s, box)
const a = shape(s, { ...box, width: 100, height: 100 }),
  b = shape(s, { ...box, x: 150, width: 100, height: 100 })
describe('selection domain', () => {
  it('no mask, explicit empty, full, partial and sparse storage', () => {
    expect([kind(), kind(build(s)), kind(full(s)), kind(a)]).toEqual([
      'none',
      'empty',
      'full',
      'partial',
    ])
    expect(full({ width: 8192, height: 8192 }).bytes).toBe(0)
    expect(rect.bytes).toBeLessThanOrEqual(2 * 256 ** 2)
    expect(combine(undefined, a, 'subtract').count).toBe(0)
    expect(combine(undefined, a, 'intersect').count).toBe(0)
  })
  it('half-open ranges and reverse drags', () => {
    expect(geometry(s, pt(300, 250), pt(100, 100), options)).toEqual(box)
    expect(rect.count).toBe(30000)
    expect(rect.sum).toBe(30000 * 255)
    expect([at(rect, 99, 99), at(rect, 100, 100), at(rect, 299, 249), at(rect, 300, 250)]).toEqual([
      0, 255, 255, 0,
    ])
    expect(shape(s, { x: 1919, y: 1079, width: 1, height: 1 }).count).toBe(1)
  })
  for (const [mode, total] of [
    ['replace', 10000],
    ['add', 15000],
    ['intersect', 5000],
    ['subtract', 5000],
  ] as const)
    it(mode, () => expect(combine(a, b, mode).count).toBe(total))
  it('select all, invert, double inversion, fractional levels and area', () => {
    const values = [0, 64, 128, 192, 255]
    const m = pixels({ width: 5, height: 1 }, { ...s, x: 0, y: 0 }, (x) => values[x]!)
    expect(values.map((_, i) => at(invert(m), i, 0))).toEqual([255, 191, 127, 63, 0])
    expect(invert(invert(m)).tiles).toEqual(m.tiles)
    expect(combine(m, m, 'add').sum).toBe(m.sum)
    expect(combine(m, m, 'subtract').sum).toBe(64 + 127 + 63)
    expect(invert(rect).count).toBe(s.width * s.height - rect.count)
    expect(invert(full(s)).count).toBe(0)
    expect(build({ width: 10, height: 10 }, 128).sum / 255).toBeCloseTo(50.196, 2)
  })
  for (const [key, n] of [
    ['selRow', 1920],
    ['selColumn', 1080],
  ] as const)
    for (const v of [0, 1079, 1919])
      it(key + ' ' + v, () => {
        const b = geometry(s, pt(0, 0), pt(v, v), { ...options, shape: key })
        expect(shape(s, b).count).toBe(n)
      })
  it('constraint modifiers and fixed size', () => {
    expect([
      operation('replace', true, false),
      operation('replace', false, true),
      operation('replace', true, true),
    ]).toEqual(['add', 'subtract', 'intersect'])
    expect(geometry(s, pt(200, 200), pt(230, 240), options, true, true)).toEqual({
      x: 160,
      y: 160,
      width: 80,
      height: 80,
    })
    expect(
      geometry(s, pt(0, 0), pt(1600, 150), { ...options, style: 'selRatio', w: 16, h: 9 }),
    ).toEqual({ x: 0, y: 0, width: 1600, height: 900 })
    expect(
      geometry(s, pt(0, 0), pt(300, 400), {
        ...options,
        style: 'selSize',
        w: 50,
        h: 30,
        unit: 'mm',
        anchor: 4,
      }),
    ).toEqual({ x: 50, y: 250, width: 500, height: 300 })
  })
  for (const size of [1, 5, 63, 256, 413])
    it('circle area and mirror ' + size, () => {
      const b = { x: 0, y: 0, width: size, height: size }
      const m = shape(b, b, true),
        hard = shape(b, b, true, false)
      expect(Math.abs(m.sum / 255 - Math.PI * (size / 2) ** 2)).toBeLessThan(size * 0.05 + 0.1)
      expect(hard.sum).toBe(hard.count * 255)
      let errors = 0
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++)
          if (at(m, x, y) !== at(m, size - 1 - x, y) || at(m, x, y) !== at(m, x, size - 1 - y))
            errors++
      expect(errors).toBe(0)
    })
  it('inner and outer contours, separated islands, exact shared edges', () => {
    const m = combine(rect, shape(s, { x: 154, y: 115, width: 34, height: 10 }), 'subtract')
    const islands = combine(m, shape(s, { x: 700, y: 100, width: 1, height: 1 }), 'add')
    const len = contours(islands).reduce(
      (n, [x, y, u, v]) => n + Math.abs(x - u) + Math.abs(y - v),
      0,
    )
    expect(len).toBe(700 + 88 + 4)
    expect(contours(islands)).toBe(contours(islands))
    expect(contours(build(s, 127))).toHaveLength(0)
  })
  it('feather extends both ways, isolated preview, bounds and constant edge', () => {
    expect(feather(rect, 0)).toBe(rect)
    const m = feather(rect, 2)
    expect(at(m, 99, 180)).toBeGreaterThan(0)
    expect(at(m, 100, 180)).toBeLessThan(255)
    expect(at(rect, 100, 180)).toBe(255)
    expect(feather(full(s), 1000).sum).toBe(full(s).sum)
    expect(() => feather(rect, -1)).toThrow()
  })
  for (const method of ['nearest', 'bilinear', 'highQuality'] as const)
    it('transform ' + method, () => {
      const m = feather(a, 3)
      expect(resample(m, s, identity, method)).toBe(m)
      expect(
        resample(resample(m, s, translate(20, 35), method), s, translate(-20, -35), method).tiles,
      ).toEqual(m.tiles)
      expect(resample(a, s, around(pt(150, 150), rotate(90)), method).count).toBe(10000)
      expect(resample(a, s, scale(2), 'nearest').count).toBe(40000)
    })
  it('sparse persistence, invalid inputs and resource sharing', () => {
    const m = combine(rect, shape(s, { x: 700, y: 100, width: 10, height: 12 }), 'add')
    expect(m.tiles[0]).toBe(rect.tiles[0])
    const encode = packMask(invert(m)),
      out = unpackMask(encode, m.id)
    expect(out.sum).toBe(255 * s.width * s.height - m.sum)
    expect(() => unpackMask(encode.slice(0, -1), m.id)).toThrow()
    expect(() => unpackMask(encode.slice().fill(255, 2, 4), m.id)).toThrow()
    expect(
      cost({ active: rect, saved: [], revision: 1 }, { active: m, saved: [], revision: 2 }),
    ).toBeLessThan(m.bytes)
    expect(coverage(adapter(rect)!)(122.5, 116.5)).toBe(1)
    expect(coverage(adapter(rect)!)(11.5, 16.5)).toBe(0)
  })
  it('alpha deletion and via-cut reconstruction', () => {
    for (const a of [0, 64, 128, 192, 255])
      for (const v of [0, 64, 128, 192, 255]) {
        const { part, left } = splitAlpha(a / 255, v / 255)
        expect((part + left * (1 - part)) * 255).toBeCloseTo(a, 8)
      }
    expect(255 * (1 - 128 / 255)).toBe(127)
  })
})
