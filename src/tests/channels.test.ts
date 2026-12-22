import { test, expect } from 'vitest'
import { unzipSync } from 'fflate'
import { build, at, tile, invert, combine } from '../engines/selection/mask'
import { attached } from '../engines/clipboard/mask'
import { projectedMask } from '../engines/masks/raster'
import { packMask, unpackMask, writer, reader } from '../engines/selection/persistence'
import { createVector, path, shape } from '../engines/vector/model'
import { selection } from '../engines/vector/raster'
import { translate, identity } from '../engines/transform/matrix'
import { layerDefaults, type Layer } from '../core/layer/model'
import {
  add,
  change,
  colors,
  channelSchema,
  empty,
  extraBytes,
  packing,
  solid,
  reframeChannels,
  methods,
  type Layout,
  type Channels,
} from '../engines/channels/model'
import {
  mask,
  gray,
  histogram,
  initial,
  calculate,
  replace,
  display,
  resized,
} from '../engines/channels/pixels'
import { ink, stroke, tone, tools } from '../engines/channels/edit'
import { decode, png } from '../engines/channels/png'
import {
  bundle,
  zip,
  defaults,
  dimensions,
  normal,
  pack,
  preset,
  builtins,
  parsePresets,
  encodePresets,
  mapping,
} from '../engines/channels/packing'
import { produce, mixer, splitFiles } from '../engines/channels/task'
import { defaults as adjustment } from '../engines/adjust/model'
import { requiredFeatures } from '../engines/file/project/migration'
import { createDocument } from '../core/document/model'
import { Command } from '../core/commands/layers'

const pair = { width: 2, height: 1 }
const im = { ...pair, data: new Uint8Array([4, 64, 222, 0, 254, 75, 45, 255]) }
const point = [{ x: 0.5, y: 0.5, pressure: 1 }]
const value = (m: ReturnType<typeof build>) => at(m, 0, 0)
const read = (p: typeof im | ReturnType<typeof pack>) => [...p.data.slice(0, 4)]
const raster: Layer = { ...layerDefaults('Image', 2, 1), type: 'raster', resourceId: 'pixels' }
const base = add(empty(), mask(im, 'r')),
  id = base.items[0]!.id
const pass = preset(23, pair).value
test('01 · RGB combined retains full data', () =>
  expect([...display(im, undefined, { show: 'rgb', color: true, invert: false }).data]).toEqual([
    4, 64, 222, 255, 254, 75, 45, 255,
  ]))
test.each(colors)('02–05 · component %s', (k) => {
  const m = mask(im, k),
    i = colors.indexOf(k)
  expect([at(m, 0, 0), at(m, 1, 0)]).toEqual([im.data[i], im.data[i + 4]])
})
test('06 · combine RGB', () =>
  expect(
    replace(
      { ...im, data: Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 255]) },
      { r: mask(im, 'r'), g: mask(im, 'g'), b: mask(im, 'b') },
    ).data,
  ).toEqual(im.data))
test('07 · uniform alpha and sparse 8K × 50', () => {
  let c = empty()
  for (let i = 0; i < 50; i++) c = add(c, solid({ width: 8192, height: 8192 }, i))
  expect(c.items.reduce((s, a) => s + a.pixels.bytes, 0)).toBe(0)
  expect(c.items[49]!.name).toBe('Alpha 50')
  expect(extraBytes(undefined, c)).toBeLessThan(20000)
})
test('08 · copy-on-write identity', () => {
  const b = add(base, base.items[0]!.pixels)
  expect(b.items[1]!.id).not.toBe(id)
  expect(change(b, id, { pixels: solid(pair, 0) }).items[1]!.pixels).toBe(base.items[0]!.pixels)
})
test('09 · delete only valid unlocked user channels', () => {
  expect(change(base, id, 'delete').items).toHaveLength(0)
  expect(() => change(base, 'rgb', 'delete')).toThrow()
  expect(() => change(change(base, id, { locked: true }), id, 'delete')).toThrow()
})
test('10 · unique name and reorder', () => {
  const c = add(change(base, id, { name: 'Metal' }), solid(pair, 0), 'Metal')
  expect(change(c, id, 'down').items[0]!.name).toBe('Metal 1')
  expect(() => change(c, id, { name: 'Metal 1' })).toThrow()
})
test('11 · invert', () => expect(value(invert(mask(im, 'g')))).toBe(191))
test('12 · double invert', () =>
  expect(gray(invert(invert(mask(im, 'b')))).data).toEqual(gray(mask(im, 'b')).data))
test.each([1, 2, 3])('13–15 · red edit preserves component %i', (k) =>
  expect(replace(im, { r: solid(pair, 88) }).data[k]).toBe(im.data[k]),
)
test('16 · write mask RG', () =>
  expect(
    read(replace(im, { r: solid(pair, 11), g: solid(pair, 22), a: solid(pair, 255) })),
  ).toEqual([11, 22, 222, 0]))
test('17 · channel tip, preserved input', () => {
  const m = solid(pair, 0)
  expect(value(stroke(m, point, { ...ink, size: 1 }))).toBe(255)
  expect(value(m)).toBe(0)
})
test('18 · selection weights', () =>
  expect(value(stroke(solid(pair, 0), point, ink, solid(pair, 27)))).toBe(27))
test('19 · solo', () =>
  expect(read(display(im, undefined, { show: 'b', color: false, invert: false }))).toEqual([
    222, 222, 222, 255,
  ]))
test('20 · selected overlay', () =>
  expect(
    read(
      display(im, solid(pair, 255), {
        show: 'rgb',
        color: false,
        invert: false,
        overlay: { hex: '#ff0000', opacity: 0.5, masked: false },
      }),
    ),
  ).toEqual([130, 32, 111, 255]))
test('21 · thumbnail source revision', () =>
  expect(change(base, id, { pixels: invert(mask(im, 'r')) }).items[0]!.revision).toBe(1))
test('22 · image histogram excludes transparent color', () => {
  const h = histogram(im, 'g', false)
  expect([h.count, h.stats.ajMean, h.bins[64]]).toEqual([1, 75, 0])
  expect(histogram(im, 'a').count).toBe(2)
})
test('23 · soft selection', () =>
  expect(value(combine(undefined, mask(im, 'g'), 'replace'))).toBe(64))
test('24 · independent saved selection', () => {
  const a = solid(pair, 76),
    b = add(empty(), a)
  expect(value(invert(a))).toBe(179)
  expect(value(b.items[0]!.pixels)).toBe(76)
})
test('25 · byte identities for all coverages', () => {
  const m = build({ width: 256, height: 1 }, 0, () => Uint8Array.from({ length: 256 }, (_, i) => i))
  expect(unpackMask(packMask(m), m.id)).toEqual(m)
})
test('26 · raw layer mask', () =>
  expect(value(projectedMask(pair, raster, attached(raster, mask(im, 'g'))))).toBe(64))
test('27 · invert effective alpha', () =>
  expect(
    value(
      projectedMask(pair, raster, { ...attached(raster, mask(im, 'g')), inverted: true }, true),
    ),
  ).toBe(191))
test('28 · mask density', () =>
  expect(
    value(projectedMask(pair, raster, { ...attached(raster, solid(pair, 0)), density: 0.5 }, true)),
  ).toBe(128))
test('29 · vector coverage', () => {
  const v = createVector(raster, path('square', [shape({ x: 0, y: 0, width: 1, height: 1 })]))
  const p = selection(v, identity, pair, true)
  expect([value(p), at(p, 1, 0)]).toEqual([255, 0])
})
test.each([
  ['add', 192],
  ['subtract', 64],
  ['multiply', 32],
  ['screen', 160],
  ['difference', 64],
  ['divide', 255],
  ['normal', 64],
  ['darken', 64],
  ['lighten', 128],
  ['exclusion', 128],
  ['minimum', 64],
  ['maximum', 128],
  ['overlay', 65],
  ['hardLight', 64],
  ['softLight', 96],
] as const)('30–35 · 128 and 64 · %s', (mode, n) => {
  expect(value(calculate(solid(pair, 128), solid(pair, 64), pair, { ...initial, mode }))).toBe(n)
  if (mode === 'divide')
    expect(value(calculate(solid(pair, 0), solid(pair, 0), pair, { ...initial, mode }))).toBe(255)
})
test('36 · opacity', () =>
  expect(
    value(
      calculate(solid(pair, 0), solid(pair, 200), pair, {
        ...initial,
        mode: 'normal',
        opacity: 0.5,
      }),
    ),
  ).toBe(100))
test('37 · alias-safe', () => {
  const a = solid(pair, 64)
  expect(value(calculate(a, a, pair, initial))).toBe(16)
  expect(value(a)).toBe(64)
})
test('38 · RGB', () => expect(read(decode(png(im, 3)))).toEqual([4, 64, 222, 255]))
test('39 · RGBA', () => expect(decode(png(im))).toEqual(im))
test('40 · merge', () => expect(pack(pass, { merged: im })).toEqual(im))
test.each([
  ['ORM', [255, 128, 0, 255]],
  ['RMA', [128, 0, 255, 255]],
  ['MRA', [0, 128, 255, 255]],
  ['Mask Map', [0, 255, 0, 128]],
] as [Layout, number[]][])('41–44 · %s', (layout, rgba) => {
  expect(read(pack(defaults(layout, pair), {}))).toEqual(rgba)
  expect(mapping.ARM).toBe(mapping.ORM)
})
test('45 · custom RGBA', () =>
  expect(preset(20, pair).value.slots.map((v) => v.semantic)).toEqual([
    'damage',
    'wetness',
    'dirt',
    'emissive',
  ]))
test('46 · fixed slot with gain and clip', () => {
  const p = defaults('ORM', pair)
  Object.assign(p.slots[0]!, { constant: 0.5, gain: 1.5, max: 0.6 })
  expect(read(pack(p, {}))[0]).toBe(153)
})
test('47 · individual invert', () => {
  const p = structuredClone(pass)
  p.slots[0]!.invert = true
  expect(read(pack(p, { merged: im }))).toEqual([251, 64, 222, 0])
})
test('48 · roughness ↔ smoothness', () => {
  const p = defaults('ORM', pair)
  p.slots[1]!.invert = true
  for (const n of [0, 64, 128, 255]) {
    p.slots[1]!.constant = n / 255
    expect(read(pack(p, {}))[1]).toBe(255 - n)
  }
})
test('49 · flip only G', () =>
  expect(read(pack(preset(14, pair).value, { merged: im }))).toEqual([4, 191, 222, 0]))
test('50 · positive Z', () => {
  const m = new Uint8Array([128, 128, 25, 77])
  normal(m, 0, true, false)
  expect([...m]).toEqual([128, 128, 255, 77])
})
test('51 · normalized and degenerate vectors', () => {
  const m = new Uint8Array([255, 255, 255, 0, 128, 128, 128, 52])
  normal(m, 0, false, true)
  normal(m, 4, false, true)
  expect([...m]).toEqual([201, 201, 201, 0, 128, 128, 255, 52])
})

test.each(methods)('52 · resize 2×1 to 1×1 with %s', (method) => {
  expect(resized(im, { width: 1, height: 1 }, method).data[0]).toEqual(
    method === 'nearest' ? 254 : 129,
  )
  const p = structuredClone(pass)
  p.slots[0]!.source = 'selection'
  const sources = { merged: im, selection: solid({ width: 3, height: 2 }, 0) }
  expect(() => dimensions({ ...p, policy: 'reject' }, sources)).toThrow()
  expect(dimensions({ ...p, policy: 'largest' }, sources)).toEqual({ width: 3, height: 2 })
  expect(dimensions({ ...p, policy: 'smallest' }, sources)).toEqual(pair)
})
test('53 · no implicit transfer curve on a 256-step ramp', () => {
  const ramp = { width: 256, height: 1, data: Uint8Array.from({ length: 1024 }, (_, i) => i >> 2) }
  expect(decode(png(pack({ ...pass, width: 256 }, { merged: ramp })))).toEqual(ramp)
})
test('54 · RGB survives zero data alpha', () =>
  expect(read(decode(png(im)))).toEqual([4, 64, 222, 0]))
test('55 · PNG checksum, truncation and grayscale', () => {
  const data = png(im, 1)
  expect(read(decode(data))).toEqual([4, 4, 4, 255])
  expect(() => decode(data.slice(0, -5))).toThrow()
  data[45] = data[45]! ^ 1
  expect(() => decode(data)).toThrow()
})
const split = produce(pass, { merged: im }, 'split', [true, true, true, true]).split
test('56 · split channels through grayscale archive and merge', () => {
  const files = unzipSync(splitFiles(split, true, 'Map')['Map.zip']!)
  expect(Object.keys(files)).toHaveLength(4)
  const planes = Object.fromEntries(
    split.map(({ name }, i) => ['asset:' + i, decode(files[name + '.png']!)]),
  )
  const p = {
    ...pass,
    slots: pass.slots.map((s, i) => ({ ...s, source: 'asset:' + i, part: 'r' as const })),
  }
  expect(pack(p, planes)).toEqual(im)
})
test('57 · custom RGBA pack → unpack', () => {
  const p = preset(20, pair).value
  p.slots.forEach((s, i) => (s.source = 'alpha:' + i))
  const sources = Object.fromEntries(split.map(({ pixels }, i) => ['alpha:' + i, pixels]))
  const out = produce(p, sources, 'split', [true, true, true, true])
  expect(out.split.map((v) => gray(v.pixels).data)).toEqual(split.map((v) => gray(v.pixels).data))
  expect(out.split[3]!.name).toMatch(/Emissive/)
})
test('58 · preset storage, validate range and source', () => {
  expect(builtins).toHaveLength(24)
  expect(parsePresets(encodePresets(builtins))).toEqual(builtins)
  for (const v of [{ gamma: 0 }, { gain: NaN }, { min: 1, max: 0 }, { source: '../asset' }]) {
    const p = structuredClone(pass)
    Object.assign(p.slots[1]!, v)
    expect(packing.safeParse(p).success).toBe(false)
  }
})
test('59 · manifest references only packaged files', () => {
  const { files, manifest } = bundle({ ...pass, baseColor: 'merged' }, { merged: im }, im)
  const z = unzipSync(zip(files))
  expect(JSON.parse(new TextDecoder().decode(z['Material.bmaterial.json']))).toEqual(manifest)
  expect(manifest.colorSpace).toEqual({ rgba: 'data', baseColor: 'srgb' })
  for (const name of Object.values(manifest.textures)) expect(decode(z[name]!)).toEqual(im)
})
test('60–61 · command history swaps references and tracks memory', () => {
  const doc = createDocument({
    width: 2,
    height: 1,
    background: 'transparent',
    name: 'Test',
    color: '#000000',
  })
  const tab = { doc, selected: [doc.activeLayerId] },
    cmd = new Command('chEdit', tab, { ...tab, doc: { ...doc, channels: base } })
  const after = cmd.execute(tab),
    undo = cmd.undo(after)
  expect(undo.doc.channels).toBeUndefined()
  expect(cmd.redo(undo).doc.channels).toBe(base)
  expect(cmd.estimateMemoryUsage()).toBeGreaterThanOrEqual(extraBytes(undefined, base))
})
test('62 · pixel resource round trip, shared references', () => {
  const entries = {}
  const c = {
    ...add(base, base.items[0]!.pixels),
    lab: pass,
    assets: [{ name: 'Game', id: crypto.randomUUID(), planes: split.map((v) => v.pixels) }],
  }
  const persisted = JSON.parse(new TextDecoder().decode(writer(entries)({ channels: c })))
  reader(entries).hydrate(persisted, [])
  const result = channelSchema.parse(persisted.channels)
  expect(result).toEqual(c)
  expect(result.items[0]!.pixels).toBe(result.items[1]!.pixels)
})
test('63 · legacy documents require no extension', () =>
  expect(requiredFeatures([raster])).not.toContain('channelsV1'))
// 64–65 use real module workers and workspace state in channels-scenes.spec.ts.
test('66 · no source mutation', () => {
  const before = im.data.slice()
  expect(value(mixer(im, adjustment('channelMixer'), 1))).toBe(64)
  pack(preset(14, pair).value, { merged: im })
  replace(im, { r: solid(pair, 77) })
  expect(im.data).toEqual(before)
})
test('67 · data includes transparent samples', () => {
  const h = histogram(im, 'g', true)
  expect([h.count, h.stats.ajMean, h.bins[64]]).toEqual([2, 69.5, 1])
})
test('68 · explicit consent to detach references', () => {
  const c: Channels = {
    ...base,
    lab: {
      ...pass,
      opacity: 'alpha:' + id,
      slots: pass.slots.map((s) => ({ ...s, source: 'alpha:' + id })),
    },
  }
  expect(() => change(c, id, 'delete')).toThrow()
  const b = change(c, id, 'delete', true)
  expect(b.lab!.opacity).toBe('constant')
  expect(b.lab!.slots.every((s) => s.source === 'constant')).toBe(true)
})
test('69 · canvas translate', () => {
  const m = reframeChannels(base, { width: 3, height: 1 }, translate(1, 0)).items[0]!.pixels
  expect([value(m), at(m, 1, 0), at(m, 2, 0)]).toEqual([0, 4, 254])
})
test('70 · every pixel across horizontal and vertical seams', () => {
  const s = { width: 257, height: 257 }
  const m = build(s, 0, (_, x, y, w, h) => tile(x, y, w, h, (a, b) => (a + b) % 256))
  const n = calculate(m, solid(s, 128), s, initial)
  for (let y = 0; y < 257; y++)
    for (let x = 0; x < 257; x++)
      if (at(n, x, y) !== Math.round((((x + y) % 256) * 128) / 255)) throw Error([x, y].join(','))
})
test.each(tools)('locked selection preserves all pixels for %s', (tool) => {
  const m = mask(im, 'r')
  const out = stroke(
    m,
    [...point, { x: 1.5, y: 0.5, pressure: 1 }],
    { ...ink, tool },
    solid(pair, 0),
  )
  expect(gray(out).data).toEqual(gray(m).data)
})
test('channel curves and levels', () => {
  expect(value(tone(solid(pair, 128), 0, 255, 1, 177))).toBe(177)
  expect(value(tone(solid(pair, 64), 65, 255, 1, 128))).toBe(0)
})
test('preflight rejects missing sources, invalid mask geometry and over-budget packages', () => {
  expect(() => pack(pass, {})).toThrow()
  expect(() =>
    calculate(solid(pair, 0), solid(pair, 0), pair, initial, solid({ width: 1, height: 1 }, 1)),
  ).toThrow()
  expect(() =>
    produce(
      { ...pass, baseColor: 'merged', width: 8192, height: 8192 },
      { merged: im },
      'package',
      [],
    ),
  ).toThrow('tooLarge')
  expect(() =>
    channelSchema.parse({ ...base, items: [{ ...base.items[0], precision: 'float16' }] }),
  ).toThrow()
  expect(() =>
    channelSchema.parse({ ...base, items: [{ ...base.items[0], id: 'invalid' }] }),
  ).toThrow()
})
test('zero sample histogram handles fully transparent input', () => {
  const h = histogram({ ...im, data: new Uint8Array(8) }, 'rgb')
  expect(h.count).toBe(0)
  expect([...h.bins].every((n) => n === 0)).toBe(true)
})
