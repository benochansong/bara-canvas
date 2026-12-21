import { test, expect } from 'vitest'
import { clean, transform, empty } from '../engines/library/extract'
import { textureMix, tint, shader, repeated, scatter, type Style } from '../engines/library/shader'
import { plain, blank, meta, asAsset, definition, type Brush } from '../engines/library/definition'
import {
  initial,
  find,
  remove,
  recent,
  linked,
  catalog,
  validGroups,
} from '../engines/library/catalog'
import { encode, decode, merge } from '../engines/library/archive'
import { builtins } from '../engines/library/collection'
import { Stroke } from '../engines/brush/engine'
import { point } from '../engines/brush/input'
import { identity } from '../engines/transform/matrix'
import { build } from '../engines/selection/mask'
import type { Dab } from '../engines/brush/dynamics'
import { zipSync, unzipSync } from 'fflate'
const image = () => {
  const p = empty(4, 4)
  p.data.set([0, 0, 0, 128, 255, 255, 255, 255], 20)
  return p
}
test.each(['alpha', 'gray', 'inverse', 'color', 'threshold'] as const)(
  'convert %s exactly once and preserve source',
  (mode) => {
    const p = image(),
      q = transform(p, { ...clean(), mode, trim: false })
    expect(q.data[23]).toBe(mode === 'inverse' ? 0 : 128)
    expect(q.data[27]).toBe(mode === 'gray' || mode === 'threshold' ? 0 : 255)
    if (mode === 'color') expect(q.data).toEqual(p.data)
    expect(p).toEqual(image())
  },
)
test('trim, rotate 90°, nearest resize and rejected blank', () => {
  expect(transform(image(), clean())).toMatchObject({ width: 1, height: 1 })
  const p = transform(image(), { ...clean(), angle: 90, mode: 'color' })
  expect(p).toMatchObject({ width: 1, height: 2 })
  expect(transform(p, { ...clean(), mode: 'alpha', width: 12, nearest: true })).toMatchObject({
    width: 12,
    height: 24,
  })
  expect(() => transform(empty(1, 1), clean())).toThrow()
  expect(() => transform(p, { ...clean(), width: 5000 })).toThrow()
})
test('depth zero, full texture multiply, dual multiply, bounded outside', () => {
  expect(textureMix(0.8, 0.5, 0, 'multiply')).toBe(0.8)
  expect(textureMix(0.8, 0.5, 1, 'multiply')).toBe(0.4)
  for (const mode of [
    'multiply',
    'overlay',
    'intersect',
    'lighten',
    'darken',
    'subtract',
  ] as const) {
    expect(textureMix(0, 1, 1, mode)).toBe(0)
    expect(textureMix(0.9, 0.9, 1, mode)).toBeLessThanOrEqual(1)
  }
})
const fg = { hex: '#3666aa', alpha: 100 }
const dab = { x: 50, y: 50, size: 20, index: 4, direction: 90, pressure: 0.5 }
test('texture stays in document or brush frame and wraps negative pattern coordinates', () => {
  expect(repeated(-1, 8, true, false)).toBe(7)
  expect(repeated(-1, 8, true, true)).toBe(0)
  expect(repeated(8, 8, false, false)).toBe(-1)
  const b = blank(),
    style = { brush: b, assets: {}, background: fg }
  const sample = (x: number, px: number) =>
    shader(style, { ...dab, x }, 15, fg, dab).sample(px, 50, 1)
  b.material.texture.on = true
  expect(sample(50, 51)).toEqual(sample(56, 51))
  b.material.texture.mapping = 'brush'
  expect(sample(50, 51)).toEqual(sample(56, 57))
  b.material.texture.on = false
  b.material.pattern.on = true
  expect(sample(50, 51)).toBe(sample(50, 83))
  b.material.pattern.on = false
  Object.assign(b.material.dual, { on: true, shape: 'round' })
  expect(sample(50, 50)).toBe(1)
  expect(sample(50, 62)).toBe(0)
})
test('repeatable scatter, perpendicular offset, color and zero settings', () => {
  const m = plain()
  function run() {
    const a: Dab[] = []
    scatter(dab, m, 11, (d) => a.push(d))
    return a
  }
  expect(run()).toMatchObject([{ x: 50, y: 50, size: 20 }])
  Object.assign(m.scatter, { on: true, count: 9, both: false })
  const a = run()
  expect(a).toEqual(run())
  expect(a).toHaveLength(9)
  expect(a.some((d) => d.x !== 50)).toBe(true)
  expect(a.every((d) => Math.abs(d.y - 50) < 1e-5)).toBe(true)
  const c = () => tint([0.5, 0.3, 0.1], [0, 0, 1], m.colors, dab, 48)
  m.colors.on = true
  expect(c()).toEqual([0.5, 0.3, 0.1])
  m.colors.hue = 50
  expect(c()).toEqual(c())
  expect(c()).not.toEqual([0.5, 0.3, 0.1])
  m.single = true
  expect(run()).toEqual([])
})
function draw(style: Style, mask = false, locked = false, coverage = 255) {
  const size = { width: 96, height: 96 },
    s = { ...style.brush.settings, smoothing: 0, size: 16 }
  const stroke = new Stroke(
    {
      ...size,
      doc: size,
      style,
      settings: s,
      tool: 'brush',
      mask,
      locked,
      matrix: identity,
      selection: build(size, coverage),
      read: () =>
        new Uint8ClampedArray(96 * 96 * (mask ? 1 : 4)).fill(mask ? 255 : locked ? 128 : 0),
    },
    s,
    fg,
  )
  for (const x of [40.5, 70.5]) stroke.path.add(point({ x, y: 40.5 }))
  stroke.path.finish()
  stroke.flush()
  return stroke.tiles.get(0)!.result.data
}
function custom() {
  const p = empty(2, 2)
  for (let i = 0; i < 16; i += 4) p.data.set([255, 0, 0, 128], i)
  const asset = asAsset(p),
    b = blank('Rose')
  b.assets.tip = asset.id
  b.material.shape = 'custom'
  b.material.single = true
  b.material.preserve = true
  return { brush: b, assets: { tip: asset }, background: fg }
}
test('single RGBA stamp, selection, mask, transparent edge, alpha lock', () => {
  const s = custom(),
    j = 40 * 96 + 40
  const p = draw(s, false, false, 128)
  expect([...p.slice(4 * j, 4 * j + 4)]).toEqual([255, 0, 0, 64])
  expect(p[4 * (j + 30) + 3]).toBe(0)
  expect(draw(s, false, true)[4 * j + 3]).toBe(128)
  expect(draw(s, true)[j]).toBeLessThan(255)
})
test('built-in definitions, filters, Korean search and referenced assets', () => {
  const s = initial()
  expect(builtins.length).toBeGreaterThanOrEqual(48)
  expect(catalog.safeParse(s).success).toBe(true)
  expect(find(s, '나뭇잎', 'nature').length).toBeGreaterThan(0)
  expect(find(s, 'Leaf,NaTure', 'all')).toHaveLength(1)
  for (const b of s.items) s.recent = recent(s, b.id)
  expect(s.recent).toHaveLength(30)
  expect(find(s, '', 'recent')[0]?.id).toBe(s.items.at(-1)?.id)
  const b = custom().brush
  s.items = [b, { ...b, id: 'copy' }]
  expect(linked(remove(s, [b.id])).size).toBe(1)
  expect(linked(remove(s, [b.id, 'copy'])).size).toBe(0)
  expect(validGroups([{ id: 'a', parent: 'a', name: 'A' }])).toBe(false)
})
test.each([true, false])(
  'stable pack and standalone restore, shared assets & conflicts %s',
  async (one) => {
    const v = custom(),
      b = v.brush,
      a = v.assets.tip
    b.useCurve = true
    b.pressure = { ...b.pressure, curve: 'soft' }
    b.material.texture.on = true
    b.material.colors.on = true
    b.material.colors.brightness = 24
    b.material.dual.on = true
    b.material.dual.shape = 'round'
    b.material.scatter.on = true
    b.material.scatter.amount = 4
    const items: Brush[] = one ? [b] : [b, { ...b, id: 'another' }]
    const s = { ...initial(), items, favorites: [b.id], recent: [b.id] }
    const packed = await encode(s, items, meta('Nature'), one, async () => a)
    const out = await decode(new Uint8Array(packed).buffer, one)
    expect(out.assets.length).toBe(1)
    const r = merge(initial(), out, 'both')
    expect(r.added).toHaveLength(1)
    const brush = r.data.items.find((v) => v.id === b.id)!
    expect(brush.assets.tip).toBe(r.added[0]!.id)
    expect(draw({ ...v, brush, assets: { tip: r.added[0]! } })).toEqual(draw(v))
    expect(merge(s, out, 'skip').data.items).toHaveLength(items.length)
    expect(merge(s, out, 'copy').data.items).toHaveLength(items.length * 2)
    expect(merge(s, out, 'replace').data.items).toHaveLength(items.length)
    const files = unzipSync(packed)
    delete files['assets/' + a.id + '.rgba']
    await expect(decode(new Uint8Array(zipSync(files)).buffer, one)).rejects.toThrow()
  },
)
test('bad schemas, out-of-range settings, cycles, missing references, traversal, cancel and corrupt bytes', async () => {
  const b = blank()
  expect(definition.safeParse({ ...b, schemaVersion: 2 }).success).toBe(false)
  b.material.scatter.count = 32
  expect(definition.safeParse(b).success).toBe(false)
  b.material.scatter.count = 1
  b.material.shape = 'custom'
  expect(definition.safeParse(b).success).toBe(false)
  const v = custom(),
    a = v.assets.tip
  const bytes = await encode(initial(), [v.brush], meta('Test'), true, async () => a)
  const files = unzipSync(bytes)
  for (const key of ['../bad', 'assets/../../evil', 'https://host']) {
    await expect(
      decode(new Uint8Array(zipSync({ ...files, [key]: new Uint8Array(1) })).buffer, true),
    ).rejects.toThrow()
  }
  await expect(decode(new Uint8Array(bytes).buffer, true, AbortSignal.abort())).rejects.toThrow()
  bytes[0] = 0
  await expect(decode(new Uint8Array(bytes).buffer, true)).rejects.toThrow()
})
