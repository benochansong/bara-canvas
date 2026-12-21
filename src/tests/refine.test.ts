import { chord } from '../workspace/layout/shortcuts'
import { patchColor } from '../engines/refine/output'
import { expect, test } from 'vitest'
import {
  defaults,
  brushDefaults,
  mark,
  initOutput,
  type Frame,
  type Stroke,
  type Job,
} from '../engines/refine/model'
import { paint, footprint, enforce } from '../engines/refine/brush'
import { build, at, pixels, full } from '../engines/selection/mask'
import { alpha, createEngine, globalMask } from '../engines/refine/engine'
import { maps, decontaminate, projection } from '../engines/refine/analysis'
import { same } from '../engines/lasso/raster'
import { readPlane } from '../engines/selection/filters'
import { onion } from '../engines/refine/preview'
import { targetSize, coverageMask, pixels as apply } from '../engines/refine/output'
import { attached, inDocument, coverage } from '../engines/clipboard/mask'
import { layerDefaults, type Layer } from '../core/layer/model'
import { matrix, project } from '../engines/transform/matrix'
const doc = { width: 96, height: 80 },
  n = doc.width * doc.height,
  empty = build(doc)
const a = pixels(doc, { ...doc, x: 0, y: 0 }, (x) => (x < 48 ? 255 : 0))
const f: Frame = { working: a, fg: empty, bg: empty, settings: defaults }
const s: Stroke = {
  tool: 'smBrush',
  points: [mark({ x: 60, y: 40 })],
  brush: { ...brushDefaults, size: 12 },
}
const plane = (m = empty) => readPlane(m, 0, 0, 96, 80)
function source(edge = 52) {
  const data = new Uint8ClampedArray(4 * n)
  for (let i = 0; i < n; i++) data.set(i % 96 < edge ? [240, 20, 40, 255] : [0, 240, 0, 255], i * 4)
  return { ...doc, data }
}
const signal = new AbortController().signal
const query: Job = {
  sessionId: 'a',
  sourceRevision: '0',
  documentId: 'b',
  revision: 1,
  taskId: 1,
  priority: 'stroke',
  processingRegion: a.box,
  frame: f,
  diagnostic: 'smOff',
  finalAlpha: false,
}
test('brush paints one continuous pressure-aware footprint, preserving source', () => {
  const stamp = paint(f, s)
  expect(at(stamp.working, 60, 40)).toBe(255)
  expect(at(a, 60, 40)).toBe(0)
  const line = footprint(doc, { ...s, points: [...s.points, mark({ x: 92, y: 40 })] })
  for (let x = 60; x <= 92; x++) expect(at(line, x, 40)).toBeGreaterThan(180)
  expect(footprint(doc, { ...s, brush: { ...s.brush, opacity: 50 } }).peak).toBe(128)
  expect(footprint(doc, { ...s, points: [mark({ x: 60, y: 40 }, 0.2)] }).count).toBeLessThan(
    footprint(doc, s).count,
  )
  expect(
    at(paint(stamp, { ...s, brush: { ...s.brush, mode: 'smSubtract' } }).working, 60, 40),
  ).toBe(0)
})
test('protection last input wins, reversible and independent of mask', async () => {
  let frame = f
  for (const mode of ['smFG', 'smBG', 'smFG', 'smErase'] as const) {
    frame = paint(frame, { ...s, brush: { ...s.brush, mode } })
    expect(at(await globalMask(frame, signal), 60, 40)).toBe(mode === 'smFG' ? 255 : 0)
    expect(frame.working).toBe(a)
  }
  expect(enforce(a, empty, empty)).toBe(a)
})
test('smart radii, candidate maps, protected trimap and confidence fallback', () => {
  const fg = plane(),
    bg = plane()
  fg[50] = 255
  bg[47] = 255
  const img = source()
  const m = maps(img, plane(a), { ...defaults, radius: 8, smart: true, min: 2, max: 12 }, fg, bg)
  expect(m.labels[50]).toBe(255)
  expect(m.labels[47]).toBe(0)
  expect(m.labels[48 + 96 * 40]).toBe(128)
  expect(m.radius.every((v) => v >= 2 && v <= 12)).toBe(true)
  for (const data of Object.values(m)) expect(data.length).toBe(n)
  const flat = source(100)
  expect(maps(flat, plane(a), { ...defaults, radius: 8 }, plane(), plane()).estimate).toEqual(
    plane(a),
  )
  expect(projection(flat.data, 1, 2, 3).confidence).toBe(0)
})
test('localized edge brush recovers real contrast only inside painted band', async () => {
  const r = await createEngine()(
    { ...query, stroke: { ...s, tool: 'smRefine', points: [mark({ x: 49, y: 40 })] } },
    async () => source(),
    () => {},
    signal,
  )
  expect(at(r.frame!.working, 50, 40)).toBeGreaterThan(200)
  expect(at(r.frame!.working, 50, 10)).toBe(0)
  expect(at(a, 50, 40)).toBe(0)
})
test('local lasso, intersection and empty state', async () => {
  for (const tool of ['smFree', 'smPolygon', 'smHybrid'] as const) {
    const frame = paint(f, {
      ...s,
      tool,
      brush: { ...s.brush, operation: 'intersect' },
      points: [mark({ x: 10, y: 10 }), mark({ x: 90, y: 10 }), mark({ x: 10, y: 70 })],
    })
    expect(at(frame.working, 15, 15)).toBe(255)
    expect(at(frame.working, 52, 16)).toBe(0)
  }
  expect(await globalMask({ ...f, working: empty }, signal)).toBe(empty)
  expect(await globalMask(f, signal)).toBe(a)
})
test('global changes always start at the baseline and retain fractional coverage', async () => {
  const run = (feather: number, shift = 0) =>
    globalMask({ ...f, settings: { ...defaults, feather, shift } }, signal)
  const preview = await run(10)
  await run(20)
  expect(same(await run(10), preview)).toBe(true)
  expect(at(preview, 48, 40)).toBeGreaterThan(0)
  expect((await run(0, -50)).count).toBeLessThan(a.count)
  expect((await run(0, 50)).count).toBeGreaterThan(a.count)
  expect(a.sum).toBe((255 * n) / 2)
})
test('estimated green spill fades with amount and never changes alpha', () => {
  const src = source(48),
    i = 47 + 96 * 40
  src.data.set([120, 130, 20, 255], 4 * i)
  const o = { ...defaults, decontaminate: true, luma: false },
    m = maps(src, plane(a), o, plane(), plane())
  const run = (amount: number) => {
    const out = src.data.slice()
    decontaminate(src, plane(a), m, { ...o, amount }, out)
    return out
  }
  expect(run(0)).toEqual(src.data)
  expect(run(100)[i * 4 + 1]!).toBeLessThan(run(40)[i * 4 + 1]!)
  expect(run(100)[i * 4 + 3]).toBe(255)
})
test('independent and final alpha, onion, trimmed dimensions and invisible output', () => {
  expect(alpha(128, 128, false)).toBe(64)
  expect(alpha(128, 128, true)).toBe(128)
  expect(onion(128, 0, 50)).toBe(64)
  expect(onion(128, 255, 50)).toBe(128)
  const p = source()
  p.data[3] = 128
  const half = build(doc, 128)
  expect(at(coverageMask(half, p), 0, 0)).toBe(255)
  apply(p, half, false)
  expect(p.data[3]).toBe(64)
  expect(p.data[0]).toBe(240)
  expect(() => apply(p, empty, false)).toThrow('smEmpty')
  const b = apply(source(), a, true)
  expect(
    targetSize(source(), b, {
      ...initOutput(),
      target: 'smPNG',
      trim: true,
      padding: 2,
      scale: 200,
    }),
  ).toMatchObject({ width: 104, height: 168 })
  expect(() =>
    targetSize(source(), b, { ...initOutput(), target: 'smPNG', padding: 2000, scale: 800 }),
  ).toThrow()
})
test('document masks map exactly on rotated, reflected and translated layers', () => {
  const l: Layer = {
    ...layerDefaults('tile', 96, 80),
    type: 'raster',
    resourceId: null,
    x: 96,
    transform: [0, 1, -1, 0, 0, 0],
  }
  const mask = attached(l, a),
    read = coverage(inDocument(l, mask))
  expect(read(24.5, 3.5)).toBe(1)
  expect(read(50.5, 3.5)).toBe(0)
  const flip: Layer = { ...l, x: 120, transform: [-2, 0, 0, 2, 0, 0] }
  const pt = project(matrix(flip), { x: 5, y: 71 })
  expect(coverage(inDocument(flip, mask))(pt.x, pt.y)).toBe(1)
  expect(coverage(inDocument(l, attached(l, full(doc))))(95.5, 79.5)).toBe(1)
})

test('Option R resolves by physical key even when the layout produces a symbol', () => {
  expect(
    chord({ key: '®', code: 'KeyR', shiftKey: false, metaKey: true, ctrlKey: false, altKey: true }),
  ).toBe('Ctrl+Alt+R')
})
test('temporary reduced feather preview is never used as the full size input', async () => {
  const engine = createEngine()
  const q = { ...query, frame: { ...f, settings: { ...defaults, feather: 7 } } }
  const run = (k?: number) =>
    engine(
      { ...q, draftScale: k },
      async () => source(),
      () => {},
      signal,
    )
  expect((await run(4)).result!.mask).toMatchObject({ width: 24, height: 20 })
  const actual = (await run()).result!.mask
  expect(same(actual, await globalMask(q.frame, signal))).toBe(true)
  expect(actual.width).toBe(96)
})
test('color patches are clipped to the high zoom viewport, including the alpha byte', () => {
  const p = { width: 2, height: 1, data: new Uint8ClampedArray([10, 30, 5, 128, 8, 9, 2, 120]) }
  patchColor(
    p,
    [
      {
        x: 255,
        y: 512,
        width: 3,
        height: 1,
        data: new Uint8ClampedArray([43, 80, 20, 255, 80, 5, 30, 255, 40, 10, 30, 0]),
      },
    ],
    1,
    256,
    512,
  )
  expect([...p.data]).toEqual([80, 5, 30, 128, 8, 9, 2, 120])
})
