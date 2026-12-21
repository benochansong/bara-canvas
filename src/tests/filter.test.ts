import { BackdropCache } from '../engines/local/cache'
import { expect, test } from 'vitest'
import {
  defaults,
  blurs,
  sharpens,
  smudges,
  settings,
  layerSettings,
  type Settings,
} from '../engines/local/model'
import { decode, kernel, gaussian } from '../engines/local/convolution'
import { filtered, FilterField, offset, mix, unsharp } from '../engines/local/filter'
import { analyze, validTicket, type Ticket } from '../engines/local/analysis'
import { StaticFilter } from '../engines/local/stroke'
import { Smudge } from '../engines/local/smudge'
import { encode } from '../engines/healing/model'
import { Snapshot } from '../engines/clone/sampler'
import { build } from '../engines/selection/mask'
import { Stroke } from '../engines/brush/engine'
import { defaults as tip } from '../engines/brush/settings'
import { point } from '../engines/brush/input'
import { identity } from '../engines/transform/matrix'
const blur = defaults('fbBlur').settings,
  sharp = defaults('fbSharpen').settings,
  smear = defaults('fbSmudge').settings
const ink = { hex: '#ff0000', alpha: 100 }
type Paint = (x: number, y: number) => number[]
const gray = (v: number) => [v, v, v, 255]
function chart(read: Paint, width = 128, height = 21) {
  const size = { width, height }
  return new Snapshot(size, (b) => {
    const data = new Uint8ClampedArray(b.width * b.height * 4)
    for (let y = 0, i = 0; y < b.height; y++)
      for (let x = 0; x < b.width; x++, i += 4) data.set(read(x + b.x, y + b.y), i)
    return { ...b, data }
  })
}
function row(s: Settings, fn: Paint) {
  const snap = chart(fn),
    p = snap.copy({ x: 0, y: 0, ...snap.size })
  const out = p.data.slice(),
    d = filtered(p, s)
  for (let i = 0; i < out.length; i += 4) mix(out, p.data, i, d, i, 1, s.preserve)
  return Array.from({ length: 128 }, (_, x) => out[4 * (128 * 10 + x)]!)
}
const avg = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length
function metrics(a: number[]) {
  const mean = avg(a),
    dx = a.slice(1).map((v, i) => Math.abs(v - a[i]!))
  return {
    mean,
    contrast: Math.max(...a) - Math.min(...a),
    variance: avg(a.map((v) => (v - mean) ** 2)),
    energy: avg(dx.map((v) => v * v)),
    gradient: Math.max(...dx),
    width: a.filter((v) => v > 25 && v < 230).length,
    over: Math.max(0, Math.max(...a) - 190),
    under: Math.max(0, 70 - Math.min(...a)),
  }
}
const checker = (x: number, y: number) => gray((x + y) % 2 ? 190 : 70)
const edge = (x: number) => gray(x < 64 ? 70 : 190)
const line = (x: number) => gray(x === 64 ? 190 : 70)
const noise = (x: number, y: number) => gray(125 + ((x * 17 + y * 79 + x * y) % 7))
const baseline = { ...blur, radius: 0 }
test('A · normalized symmetric kernel and radius limits', () => {
  for (const r of [0, 0.1, 1, 1.5, 7, 100, 250]) {
    const k = kernel(r)
    expect(k.length).toBe(2 * Math.ceil(r) + 1)
    expect(k.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6)
    expect(k).toEqual(k.slice().reverse())
  }
  expect(() => kernel(NaN)).toThrow()
  expect(() => kernel(251)).toThrow()
  expect(settings.safeParse({ ...blur, radius: -1 }).success).toBe(false)
  expect(layerSettings.safeParse({ target: 'x', settings: smear }).success).toBe(false)
})
test('B · uniform RGB including partial alpha survives both passes', () => {
  const p = chart(() => [120, 150, 180, 128], 12, 8).copy({ x: 0, y: 0, width: 12, height: 8 })
  const out = p.data.slice(),
    data = gaussian(decode(p), 250).data
  for (let i = 0; i < out.length; i += 4) mix(out, p.data, i, data, i, 1, false)
  expect(out).toEqual(p.data)
})
test('C · signed high pass of a flat field is zero', () => {
  const p = chart(() => gray(150)).copy({ x: 0, y: 0, width: 32, height: 12 })
  expect(filtered(p, { ...sharp, sharpen: 'fbPass' })).toEqual(decode(p).data)
})
test('D · Amount 0 and radius 0 bypass', () => {
  expect(row({ ...sharp, amount: 0 }, checker)).toEqual(row(baseline, checker))
  expect(row(baseline, line)[64]).toBe(190)
})
test('E · linear unsharp and signed low side', () => {
  expect(unsharp(0.6, 0.5, 1)).toBeCloseTo(0.7, 8)
  expect(unsharp(0.4, 0.5, 1)).toBeCloseTo(0.3, 8)
})
test('directional and soft modes, color and luma protection', () => {
  expect(row({ ...blur, blur: 'fbDirectional', angle: 90 }, line)).toEqual(row(baseline, line))
  expect(row({ ...blur, blur: 'fbDirectional', angle: 0 }, line)[64]).toBeLessThan(190)
  expect(row({ ...blur, blur: 'fbSoft' }, line)[64]).toBeGreaterThan(row(blur, line)[64]!)
  for (const mode of ['fbEdge', 'fbSurface'] as const) {
    const protectedRow = row({ ...blur, blur: mode, edge: 100, threshold: 12 }, edge)
    expect(protectedRow[63]).toBe(70)
    expect(
      row({ ...blur, blur: mode, edge: 100, threshold: 255, lumaThreshold: 255 }, edge)[63],
    ).toBeGreaterThan(70)
  }
})
test('eleven charts · contrast, texture, noise, gradients, hue and halo', () => {
  const patterns = {
    flat: () => gray(128),
    checker,
    line,
    edge,
    noise,
    ramp: (x: number) => gray(x * 2),
    wide: (x: number) => gray(90 + x / 4),
    step: (x: number) => gray(x < 64 ? 0 : 255),
    stripes: (x: number) => gray(x % 4 < 2 ? 145 : 108),
  }
  const results = Object.entries(patterns).map(([name, fn]) => ({
    name,
    original: metrics(row(baseline, fn)),
    blur: metrics(row(blur, fn)),
    sharp: metrics(row(sharp, fn)),
  }))
  const compare = (s: Partial<Settings>, fn: Paint) =>
    metrics(row({ ...sharp, threshold: 0, amount: 250, ...s }, fn))
  const halo = compare({ halo: false }, edge),
    safe = compare({ limit: 100 }, edge)
  const raw = compare({ noise: false, halo: false }, noise),
    quiet = compare({ noise: true, halo: false }, noise)
  console.log('filter-charts', JSON.stringify({ results, halo, safe, raw, quiet }))
  expect(quiet.variance).toBeLessThan(raw.variance)
  expect(safe.over + safe.under).toBeLessThan(halo.over + halo.under)
  expect(metrics(row(sharp, edge)).contrast).toBeGreaterThan(120)
  expect(metrics(row(blur, checker)).energy).toBeLessThan(1)
  expect(metrics(row(blur, patterns.step)).width).toBeGreaterThan(0)
  expect(metrics(row(blur, patterns.step)).gradient).toBeLessThan(255)
})
test('large-radius auto approximation compared with exact sampled Gaussian', () => {
  const p = decode(
    chart((x) => gray(x < 160 ? 0 : 255), 320, 12).copy({ x: 0, y: 0, width: 320, height: 12 }),
  )
  const measure = (sigma: number) => {
    const start = performance.now(),
      d = gaussian(p, 60, sigma).data
    return { time: performance.now() - start, d }
  }
  const exact = measure(20),
    fast = measure(0)
  const errors = Array.from({ length: 320 }, (_, i) => Math.abs(exact.d[4 * i]! - fast.d[4 * i]!))
  console.log(
    'wide-kernel',
    JSON.stringify({
      exact: exact.time,
      fast: fast.time,
      mae: avg(errors),
      max: Math.max(...errors),
    }),
  )
  expect(Math.max(...errors)).toBeLessThan(0.04)
})
test('K · all static modes agree with full buffers across tile seams', () => {
  for (const s of [
    ...blurs.map((v) => ({ ...blur, blur: v, texture: true })),
    ...sharpens.map((v) => ({ ...sharp, sharpen: v })),
  ]) {
    const snap = chart((x, y) => [x % 256, y * 10, (x % 7) * 28, (x * 19 + y) % 256], 320, 20)
    const expected = filtered(snap.copy({ x: 0, y: 0, ...snap.size }), s)
    const field = new FilterField(snap, s, false, 1)
    for (const x of [0, 126, 127, 128, 129, 255, 256, 319]) {
      const t = field.tile(x, 10)
      for (let c = 0; c < 4; c++)
        expect(t.data[offset(t, x, 10) + c]).toBeCloseTo(expected[(3200 + x) * 4 + c]!, 6)
    }
    field.clear()
    expect(field.bytes).toBe(0)
  }
})
test('J · no hidden red in premultiplied blue circle, preserved alpha', () => {
  const p = chart((x, y) =>
    Math.hypot(x - 10, y - 10) < 6 ? [0, 0, 255, 128] : [255, 0, 0, 0],
  ).copy({ x: 0, y: 0, width: 21, height: 21 })
  const a = filtered(p, blur),
    out = p.data.slice()
  for (let i = 0; i < a.length; i += 4) {
    mix(out, p.data, i, a, i, 1, true)
    expect(out[i + 3]).toBe(p.data[i + 3])
    mix(out, p.data, i, a, i, 1, false)
    if (out[i + 3]) {
      expect(out[i]).toBe(0)
      expect(out[i + 2]).toBe(255)
    }
  }
})
const split = (x: number) => (x < 64 ? [240, 30, 0, 255] : [0, 20, 230, 255])
function stroke(s: Settings, from = 55, to = 74, coverage = 255, pressure = 1, fn: Paint = split) {
  const src = chart(fn),
    selection = build(src.size, coverage)
  const effect =
    s.tool === 'fbSmudge' ? new Smudge(src, s, ink, 1, false, selection) : new StaticFilter(src, s)
  const engine = new Stroke(
    {
      ...src.size,
      doc: src.size,
      selection,
      effect,
      mask: false,
      locked: false,
      matrix: identity,
      pressureAmount: true,
      read: (_k, x, y, width, height) => src.copy({ x, y, width, height }).data,
    },
    { ...tip, size: 16, hardness: 85, smoothing: 0, spacing: 10 },
    ink,
  )
  for (const x of [from, to])
    engine.path.add({
      ...point({ x: x + 0.5, y: 10.5 }),
      raw: pressure,
      pointerType: 'pen',
      pressure,
    })
  engine.path.finish()
  engine.flush()
  const bytes = engine.tiles.get(0)?.result.data ?? src.copy({ x: 0, y: 0, ...src.size }).data
  const at = (x: number) => Array.from(bytes.slice((1280 + x) * 4, (1281 + x) * 4))
  effect.clear()
  return { engine, at, bytes, effect }
}
test('F · no strength and no movement leave history empty', () => {
  expect(stroke({ ...smear, strength: 0 }).engine.changed).toBe(false)
  expect(stroke(smear, 64, 64).engine.changed).toBe(false)
})
test('G · opposite directions move color across the edge, repeatable', () => {
  const a = stroke(smear)
  expect(a.at(67)[0]).toBeGreaterThan(0)
  expect(stroke(smear, 74, 55).at(60)[2]).toBeGreaterThan(0)
  expect(stroke(smear).bytes).toEqual(a.bytes)
  expect((a.effect as Smudge).bytes).toBe(0)
})
test('H · foreground only with finger mode and load fades', () => {
  const plain = () => gray(96)
  expect(stroke(smear, 55, 74, 255, 1, plain).engine.changed).toBe(false)
  const paint = stroke({ ...smear, finger: true, fade: 3 }, 55, 90, 255, 1, plain)
  expect(paint.at(55)[0]).toBeGreaterThan(paint.at(90)[0]!)
})
test('I · fractional selection, zero coverage and synthetic pressure', () => {
  for (const s of [smear, blur, sharp]) {
    expect(stroke(s, 55, 74, 0).engine.changed).toBe(false)
    expect(stroke(s, 55, 74, 255, 1, edge).bytes).not.toEqual(
      stroke(s, 55, 74, 255, 0.1, edge).bytes,
    )
  }
  const red = filtered(chart(split).copy({ x: 0, y: 0, width: 128, height: 21 }), blur)[
    (1280 + 64) * 4
  ]!
  for (const v of [64, 128, 255])
    expect(stroke({ ...blur, strength: 100 }, 64, 64, v).at(64)[0]).toBe(
      Math.round(encode((red * v) / 255)),
    )
})
test('reservoir pickup, mixing, wetness, persistence and variants', () => {
  const move = (s: Partial<Settings>) => stroke({ ...smear, ...s }).bytes
  for (const key of ['pickup', 'mixing', 'wetness', 'persistence', 'drag'])
    expect(move({ [key]: 0 })).not.toEqual(move({ [key]: 100 }))
  expect(new Set(smudges.map((smudge) => move({ smudge }).join())).size).toBe(6)
})
test('adjustment cache checks every halo byte, settings, layer and budget', () => {
  const b = { x: 0, y: 0, width: 2, height: 1 },
    cache = new BackdropCache(20),
    one = new Uint8ClampedArray(8)
  const read = (input: Uint8ClampedArray, s = blur, id = 'A') =>
    cache.get(id, b, b, s, input, () => new Float32Array(2))
  const first = read(one)
  expect(read(one.slice())).toBe(first)
  const edit = one.slice()
  edit[7] = 1
  expect(read(edit)).not.toBe(first)
  expect(read(one, { ...blur, radius: 3 })).not.toBe(read(one))
  expect(read(one, blur, 'B')).not.toBe(read(one))
  expect(cache.used).toBe(16)
  cache.clear()
  expect(cache.used).toBe(0)
})
test('worker identity rejects a stale layer or sequence and returns signed detail', () => {
  const ticket: Ticket = {
    id: 5,
    view: 'fbDetailMap',
    document: 'doc',
    layer: 'l',
    revision: 2,
    width: 128,
    height: 21,
    radius: 5,
  }
  for (const patch of [{ id: 4 }, { revision: 1 }, { layer: 'old' }, { document: 'old' }])
    expect(validTicket(ticket, { ...ticket, ...patch })).toBe(false)
  const data = analyze(ticket, chart(edge).copy({ x: 0, y: 0, ...ticket }).data)
  expect(data[63 * 4]).toBeLessThan(128)
  expect(data[64 * 4]).toBeGreaterThan(128)
})
