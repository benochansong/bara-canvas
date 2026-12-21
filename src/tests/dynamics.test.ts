import { test, expect } from 'vitest'
import {
  standard,
  lookup,
  knots,
  normalize,
  calibrate,
  editPoint,
  pressureSchema,
  type Curve,
} from '../engines/brush/pressure'
import {
  turn,
  orientation,
  point,
  Tracker,
  eraser,
  batch,
  Capabilities,
  interpolate,
} from '../engines/brush/input'
import { preset, defaults, fileSchema, fresh, pens } from '../engines/brush/profile'
import { sampler, Stabilizer, random } from '../engines/brush/dynamics'
import { base } from '../engines/brush/drawing'
import { Stroke } from '../engines/brush/engine'
import { identity } from '../engines/transform/matrix'
import { build } from '../engines/selection/mask'
import {
  append,
  remove,
  saveProfiles,
  current,
  useProfiles,
  importProfile,
  updateProfile,
} from '../stores/dynamics'
const pen = (x: number, v: number, time = 0, y = 20.5) => ({
  ...point({ x, y }),
  pointerType: 'pen',
  raw: v,
  pressure: v,
  time,
})
const options = () => ({ pressure: standard, d: defaults(), zoom: 1, seed: 42 })
test('minimum, maximum, clipped, collapsed and non-finite ranges', () => {
  expect(normalize(0.5, 0.1, 0.9)).toBe(0.5)
  expect(normalize(-1)).toBe(0)
  expect(normalize(2)).toBe(1)
  expect(normalize(0.4, 0.8, 0.8)).toBe(0.4)
  expect(normalize(0.4, 0.8, 0.7)).toBe(0.4)
  for (const n of [NaN, Infinity, -Infinity]) expect(normalize(n)).toBe(1)
  expect(pressureSchema.safeParse({ ...standard, low: 0.999 }).success).toBe(false)
})
test.each([
  'linear',
  'soft',
  'verySoft',
  'medium',
  'firm',
  'veryFirm',
  'sCurve',
  'custom',
] as Curve[])('monotone bounded LUT and restored %s', (curve) => {
  const p = { ...standard, curve, points: knots(curve) }
  const f = lookup(p),
    g = lookup(JSON.parse(JSON.stringify(p)))
  expect(f(0)).toBe(0)
  expect(f(1)).toBe(1)
  let prior = 0
  for (let i = 0; i <= 4096; i++) {
    const x = f(i / 4096)
    if (x < prior || x > 1 || x !== g(i / 4096)) throw Error('curve')
    prior = x
  }
  if (curve === 'linear') expect(f(0.75)).toBe(0.75)
  if (curve === 'veryFirm') expect(f(0.5)).toBe(0.25)
  if (curve === 'soft') expect(f(0.5)).toBeGreaterThan(0.5)
  if (curve === 'firm') expect(f(0.5)).toBeLessThan(0.5)
})
test('control point order, duplicates, bounds and delete', () => {
  const a = knots('linear')
  expect(editPoint(a, -1, a[1])).toEqual(a)
  const b = editPoint(a, -1, { x: 0.3, y: 2 })
  expect(b[1]!.y).toBe(0.5)
  const c = editPoint(b, 1, { x: 0.7, y: -4 })
  expect(c[1]).toEqual({ x: 0.49, y: 0 })
  expect(editPoint(c, 1)).toEqual(a)
  expect(editPoint(a, 0)).toEqual(a)
  expect(lookup({ ...standard, points: [], curve: 'custom' })(0.2)).toBeCloseTo(0.2)
})
test('calibration rejects single outliers and insufficient samples', () => {
  const data = [0.12, 0.44, 0.85].map((n) => [0, ...Array(20).fill(n), 1])
  expect(calibrate(data)).toEqual({ low: 0.12, mid: 0.44, high: 0.85 })
  expect(calibrate([[0.2], [], []])).toBeUndefined()
  expect(calibrate(data.reverse())).toBeUndefined()
})
test('same pressure drives size, opacity, flow without accidental triple application', () => {
  const o = options(),
    s = { ...base('brush'), size: 100, opacity: 80, flow: 60 },
    c = o.d.controls
  for (const k of ['size', 'opacity', 'flow'] as const)
    c[k] = { ...c[k], source: 'pressure', enabled: true }
  const d = sampler(s, o)(pen(1, 0.5))
  expect(d.size).toBeCloseTo(55)
  expect(d.opacity! * s.opacity).toBe(40)
  expect(d.flow! * s.flow).toBe(30)
  o.pressure = { ...standard, enabled: false }
  expect(sampler(s, o)(pen(1, 0.5))).toMatchObject({ size: 100, opacity: 1, flow: 1 })
  expect(sampler(s, options())(point({ x: 1, y: 1 }))).toMatchObject({ size: 100, opacity: 1 })
})
test('zero, absent, invalid and noisy input', () => {
  const v = new Tracker({ ...standard, noise: 50 }, defaults())
  expect(v.next(pen(0, 0)).pressure).toBe(0)
  expect(v.next(pen(0, 1)).pressure).toBe(0.5)
  expect(
    v.next(point({ x: 0, y: 0 }, { pointerType: 'mouse', pressure: 0.5 } as PointerEvent)).pressure,
  ).toBe(1)
  for (const pressure of [NaN, Infinity, undefined]) {
    const p = point({ x: 0, y: 0 }, { pointerType: 'pen', pressure } as PointerEvent)
    expect(p.raw).toBeUndefined()
    expect(v.next(p).pressure).toBe(1)
  }
})
test('azimuth, vertical tilt hold, circular smoothing and shortest path', () => {
  expect(turn(359, 1)).toBe(2)
  const q = pen(1, 0.3)
  expect(orientation({ ...q, tiltX: 0, tiltY: 45 })).toEqual({ tilt: 0.5, bearing: 90 })
  expect(orientation({ ...q, altitude: Math.PI / 4, azimuth: Math.PI })).toEqual({
    tilt: 0.5,
    bearing: 180,
  })
  const tr = new Tracker(standard, { ...defaults(), angleSmooth: 0 })
  const a = tr.next({ ...q, tiltY: 30, twist: 359 }),
    b = tr.next({ ...q, tiltY: 0, twist: 1 })
  expect(b.bearing).toBe(90)
  expect(interpolate(a, b, 0.5).rotation).toBe(0)
  expect(tr.next({ ...q, twist: 0 }).rotation).toBe(0)
})
test('capability unknown is distinct from unavailable and observed', () => {
  const c = new Capabilities()
  c.observe(pen(0, 0))
  expect(c.rotation).toBe('unavailable')
  c.observe({ ...pen(0, 0), twist: 0 })
  expect(c.rotation).toBe('unknown')
  c.observe({ ...pen(0, 0.25), twist: 1 })
  expect(c.rotation).toBe('observed')
})
test('zero dt, CSS speed, first and current directions', () => {
  const v = new Tracker(standard, { ...defaults(), angleSmooth: 0 })
  v.next(pen(0, 1))
  expect(v.next(pen(5, 1)).velocity).toBe(0)
  const q = v.next(pen(5, 1, 10, 30.5))
  expect(q.initial).toBe(0)
  expect(q.direction).toBe(90)
  expect(q.velocity).toBeCloseTo(1000 * (1 - Math.exp(-10 / 16)))
})
test('batch sorted, duplicate events filtered while pressure changes remain', () => {
  const a = { pointerId: 1, timeStamp: 1, pressure: 0.3 } as PointerEvent,
    b = { ...a, pressure: 0.7 },
    c = { ...b, timeStamp: 2 }
  expect(batch({ ...c, getCoalescedEvents: () => [c, a, a, b] } as PointerEvent)).toEqual([a, b, c])
  expect(
    batch({
      ...a,
      getCoalescedEvents: () => {
        throw Error()
      },
    } as PointerEvent),
  ).toHaveLength(1)
})
test('tip and buttons distinguish pen eraser from mouse or side button', () => {
  for (const [pointerType, button, buttons, on] of [
    ['pen', 5, 0, true],
    ['pen', 0, 33, true],
    ['pen', 2, 2, false],
    ['mouse', 5, 32, false],
  ] as const)
    expect(eraser({ pointerType, button, buttons } as PointerEvent)).toBe(on)
})
test('lazy radius, screen scale and catch up', () => {
  const o = options()
  o.zoom = 2
  o.d.mode = 'lazy'
  o.d.radius = 20
  const v = new Stabilizer(base('brush'), o)
  v.add(pen(0, 1))
  expect(v.add(pen(5, 1)).x).toBe(0)
  expect(v.add(pen(50, 1)).x).toBe(40)
  expect(v.chase()!.x).toBeGreaterThan(40)
  o.d.radius = 0
  expect(v.add(pen(80, 1)).x).toBe(80)
  o.d.mode = 'advanced'
  o.d.smoothing = 90
  expect(v.add(pen(90, 1)).x).toBeLessThan(85)
  expect(v.add({ ...pen(100, 1), velocity: 6000 }).x).toBeGreaterThan(96)
})
test('jitter is repeatable, varies by channel, disabled for pixel perfect', () => {
  const o = options()
  for (const c of Object.values(o.d.controls)) {
    c.enabled = true
    c.jitter = 95
  }
  const run = () => sampler(base('brush'), o)(pen(2, 0.7))
  expect(run()).toEqual(run())
  expect(random(23, 1, 2)).not.toBe(random(23, 1, 3))
  expect(sampler(base('pencil'), o, true, true)(pen(2, 0.7)).size).toBe(1)
})
const size = { width: 180, height: 48 }
function make(
  tool: 'brush' | 'eraser' | 'pencil' = 'brush',
  mask = false,
  locked = false,
  coverage = 255,
) {
  const s = { ...base(tool), size: 9, smoothing: 0 }
  const o = options()
  o.d.controls.opacity = { ...o.d.controls.opacity, enabled: true, source: 'pressure' }
  const stroke = new Stroke(
    {
      ...size,
      tool,
      settings: s,
      doc: size,
      matrix: identity,
      dynamics: o,
      mask,
      locked,
      selection: build(size, coverage),
      read: () =>
        new Uint8ClampedArray(180 * 48 * (mask ? 1 : 4)).fill(
          mask || tool === 'eraser' ? 255 : locked ? 128 : 0,
        ),
    },
    s,
    { hex: '#000000', alpha: 100 },
  )
  const at = (x: number) =>
    stroke.tiles.get(0)!.result.data[(180 * 20 + x) * (mask ? 1 : 4) + (mask ? 0 : 3)]
  return { stroke, at, o, s }
}
test.each(['brush', 'pencil', 'eraser'] as const)('%s scales selection only once', (tool) => {
  const { stroke, at } = make(tool, false, false, 128)
  stroke.path.add(pen(30.5, 0.5))
  stroke.path.finish()
  stroke.flush()
  expect(at(30)).toBe(tool === 'eraser' ? 191 : 64)
})
test('decreasing opacity cannot lighten prior coverage while stationary', () => {
  const { stroke, at } = make()
  for (const p of [0.1, 0.8, 0.25]) stroke.path.add(pen(30.5, p))
  stroke.path.finish()
  stroke.flush()
  expect(at(30)).toBe(204)
})
test('locked alpha and mask use separate storage', () => {
  for (const mask of [true, false]) {
    const { stroke, at } = make('brush', mask, !mask)
    stroke.path.add(pen(30.5, 0.5))
    stroke.flush()
    expect(at(30)).toBe(128)
  }
})
test('end taper replays from originals exactly once with live flushes', () => {
  function run(live: boolean) {
    const o = options()
    o.d.end = 40
    o.d.taperOpacity = 0
    const s = { ...base('brush'), size: 7, flow: 20, smoothing: 0 }
    const stroke = new Stroke(
      {
        ...size,
        doc: size,
        matrix: identity,
        dynamics: o,
        mask: false,
        locked: false,
        read: () => new Uint8ClampedArray(180 * 48 * 4),
      },
      s,
      { hex: '#ff7700', alpha: 100 },
    )
    for (const x of [10, 30, 70, 120, 150]) {
      stroke.path.add(pen(x + 0.5, 0.6))
      if (live) stroke.flush()
    }
    stroke.path.finish()
    stroke.flush()
    return stroke.tiles.get(0)!.result.data
  }
  const data = run(true)
  expect(data).toEqual(run(false))
  expect(data[(20 * 180 + 150) * 4 + 3]).toBeLessThan(data[(20 * 180 + 90) * 4 + 3]!)
})
test('dynamic spacing, no holes and no extra release at last position', () => {
  const { stroke, o } = make()
  o.d.controls.size = { ...o.d.controls.size, enabled: true, source: 'pressure' }
  stroke.path.add(pen(10.5, 0.2))
  stroke.path.add(pen(160.5, 1, 40))
  stroke.path.finish()
  stroke.flush()
  const data = stroke.tiles.get(0)!.result.data
  for (let x = 10; x <= 160; x++) expect(data[(20 * 180 + x) * 4 + 3]).toBeGreaterThan(0)
  expect(stroke.path.metrics.dabs).toBeGreaterThan(170)
})
test('strict import, round trip, switching, default, reset and delete', () => {
  const p = fresh('studio')
  expect(append(p)).toBe(true)
  expect(current().name).toBe('studio')
  const before = useProfiles.getState()
  for (const v of [
    '{',
    JSON.stringify({ profile: p, version: 2 }),
    JSON.stringify({ profile: { ...p, pressure: { ...standard, low: 5 } }, version: 1 }),
  ])
    expect(importProfile(v)).toBe(false)
  expect(before).toBe(useProfiles.getState())
  expect(importProfile(JSON.stringify({ version: 1, profile: p }))).toBe(true)
  saveProfiles({ home: 1 })
  updateProfile(fresh('reset'))
  remove()
  expect(current().name).toBe('studio')
  for (const k of pens) {
    const pen = preset(k)
    p.tools[pen.tool] = pen.d
    expect(fileSchema.safeParse({ profile: p, version: 1 }).success).toBe(true)
  }
})
