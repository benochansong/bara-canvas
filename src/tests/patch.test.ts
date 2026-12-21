import { test, expect } from 'vitest'
import { Snapshot } from '../engines/clone/sampler'
import { index } from '../engines/healing/model'
import { pixels, at, build } from '../engines/selection/mask'
import { shape } from '../engines/selection/shapes'
import { prepare, transform, movedMask } from '../engines/patch/geometry'
import { defaults, type Options } from '../engines/patch/model'
import { execute } from '../engines/patch/engine'
import { pyramid } from '../engines/patch/pyramid'
import { validity } from '../engines/patch/matching'
const size = { width: 98, height: 96 },
  rect = { x: 36, y: 36, width: 16, height: 12 },
  m = shape(size, rect)
function source(alpha = 255) {
  const data = new Uint8ClampedArray(size.width * size.height * 4)
  for (let i = 0; i < data.length / 4; i++)
    data.set([i % size.width, Math.floor(i / size.width), i % 13, alpha], 4 * i)
  return new Snapshot(size, () => ({ ...size, data }))
}
const input = (options: Partial<Options>, alpha = 255) =>
  prepare(source(alpha), {
    selection: m,
    o: { ...defaults(), color: 0, grow: 0, feather: 0, ...options },
  })
const run = (o: Partial<Options>) => execute(input(o), () => {})
test('source stays at original mask and reads translated sample', async () => {
  const r = await run({ dx: 20, dy: -10 })
  const i = index(r.box, 41, 42)
  expect(r.coverage[i]).toBe(1)
  expect(r.rgb.slice(3 * i, 3 * i + 2)).toEqual(new Uint8ClampedArray([61, 32]))
  expect(r.coverage[index(r.box, 61, 32)] ?? 0).toBe(0)
})
test('destination moves mask and reads inverse source', async () => {
  const r = await run({ dx: 20, dy: -10, mode: 'ptDestination' })
  const i = index(r.box, 61, 32)
  expect(r.coverage[i]).toBe(1)
  expect(r.rgb.slice(3 * i, 3 * i + 2)).toEqual(new Uint8ClampedArray([41, 42]))
  expect(r.coverage[index(r.box, 41, 42)] ?? 0).toBe(0)
})
test('rotated, reflected nonuniform scale maps centres both ways', () => {
  const t = transform(rect, {
    ...defaults(),
    dx: 7,
    dy: 16,
    sx: 150,
    sy: 50,
    rotation: 90,
    flipX: true,
    flipY: true,
    mode: 'ptDestination',
  })
  expect(t.target).toEqual({ x: 48, y: 46, width: 6, height: 24 })
  const p = t.forward(39.5, 40.5),
    b = t.back(p.x, p.y)
  expect(b.x).toBeCloseTo(39.5)
  expect(b.y).toBeCloseTo(40.5)
  expect(() => transform(rect, { ...defaults(), sx: 0 })).toThrow('badTransform')
})
test('mask retains 8-bit alpha with translation and single coverage', async () => {
  const partial = pixels(size, rect, (x, y) => (at(m, x, y) ? 101 : 0)),
    o = { ...defaults(), dx: 1, color: 0, feather: 0, opacity: 60 }
  const moved = movedMask(partial, o)
  expect(at(moved, 52, 37)).toBe(101)
  expect(at(moved, 36, 37)).toBe(0)
  const r = await execute(prepare(source(), { selection: partial, o }), () => {})
  expect(r.coverage[index(r.box, 40, 40)]).toBeCloseTo((0.6 * 101) / 255)
  expect(r.coverage[index(r.box, 35, 37)]).toBe(0)
})
test('overlap never feeds patched pixels back', async () => {
  const j = input({ mode: 'ptDestination', dx: 1 }),
    pre = j.field.data.slice(),
    r = await execute(j, () => {})
  for (let x = 37; x <= 52; x++) expect(r.rgb[index(r.box, x, 42) * 3]).toBe(x - 1)
  expect(j.field.data).toEqual(pre)
})
test('opacity zero gives no writes', async () =>
  expect((await run({ opacity: 0, dx: 5 })).coverage.some(Boolean)).toBe(false))
test('missing source never creates a black border', async () => {
  const r = await run({ dx: 54 })
  expect(r.missing).toBe(8 * 12)
  expect(r.coverage[index(r.box, 44, 40)]).toBe(0)
  await expect(run({ dx: 100 })).rejects.toThrow('hlEmpty')
})
test('alpha preservation is explicit', async () => {
  await expect(execute(input({ dx: 4 }, 151), () => {})).rejects.toThrow('hlEmpty')
  const r = await execute(input({ dx: 4, protectAlpha: false }, 151), () => {})
  expect(r.coverage[index(r.box, 40, 40)]).toBeCloseTo(151 / 255)
})
test('no normal area and protected target do not produce invented results', async () => {
  for (const protect of [false, true]) {
    const j = prepare(source(), {
      o: { ...defaults(), auto: true, area: 'hlCustom', grow: 0 },
      selection: m,
      protection: protect ? m : undefined,
    })
    await expect(execute(j, () => {})).rejects.toThrow(protect ? 'ptEmpty' : 'ptInsufficient')
  }
  expect(() => prepare(source(), { selection: build(size), o: defaults() })).toThrow('ptEmpty')
})
test('single forbidden texel invalidates whole footprint at every scale', () => {
  const m = shape(size, { x: 8, y: 16, width: 65, height: 48 })
  const j = prepare(source(), {
    selection: m,
    protection: shape(size, { x: 83, y: 25, width: 1, height: 1 }),
    o: { ...defaults(), auto: true, grow: 0 },
  })
  const levels = pyramid(j, j.mask)
  expect(levels.length).toBeGreaterThan(1)
  for (const p of levels) {
    expect(validity(p)(Math.floor(83 / p.scale), Math.floor(25 / p.scale), 2)).toBe(false)
    expect(validity(p)(Math.floor(86 / p.scale), Math.floor(40 / p.scale), 1)).toBe(true)
  }
})
test('custom source, protected target and seed are respected throughout', async () => {
  const include = shape(size, { x: 60, y: 20, width: 27, height: 56 }),
    exclude = shape(size, { x: 76, y: 36, width: 3, height: 10 })
  const o: Options = {
    ...defaults(),
    auto: true,
    grow: 0,
    area: 'hlCustom',
    angle: 'ptFull',
    mirror: 'ptBoth',
    scale: true,
  }
  const protection = shape(size, { x: 42, y: 42, width: 2, height: 2 })
  const j = prepare(source(), { selection: m, o, include, exclude, protection }),
    r = await execute(j, () => {}),
    b = await execute(j, () => {})
  expect(r.coverage[index(r.box, 42, 42)]).toBe(0)
  expect(r.rgb).toEqual(b.rgb)
  expect(r.offsets).toEqual(b.offsets)
  expect(r.confidence.some(Boolean)).toBe(true)
  for (const k of r.offsets)
    if (k >= 0) {
      const x = k % size.width,
        y = Math.floor(k / size.width)
      expect(at(include, x, y)).toBe(255)
      expect(at(exclude, x, y)).toBe(0)
    }
})
test('structure and adaptation change the result, zero adaptation preserves the source', async () => {
  const a = await run({ structure: 1, color: 10, dx: 24 }),
    b = await run({ structure: 7, color: 10, dx: 24 }),
    c = await run({ structure: 7, color: 0, dx: 24 })
  expect(a.rgb).not.toEqual(b.rgb)
  expect(b.rgb).not.toEqual(c.rgb)
  expect(c.rgb[index(c.box, 40, 40) * 3]).toBe(64)
})
test('cancelled local CPU generators cannot publish results', async () => {
  const c = new AbortController()
  await expect(execute(input({ auto: true }), () => c.abort(), c.signal)).rejects.toThrow(
    'hlCancelled',
  )
})
