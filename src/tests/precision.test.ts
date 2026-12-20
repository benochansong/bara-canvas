import { expect, it } from 'vitest'
import { layerDefaults } from '../core/layer/model'
import { createDocument } from '../core/document/model'
import { Command } from '../core/commands/layers'
import { pt, rect } from '../engines/transform/matrix'
import { viewportToDevice, deviceToViewport, zoomAt } from '../engines/render/coordinates'
import {
  defaults,
  guide,
  annotation,
  precisionSchema,
  indexed,
  type Mark,
  type Unit,
} from '../engines/precision/model'
import {
  screenToDocument,
  documentToScreen,
  screenToViewport,
  viewportToScreen,
  documentToViewport,
  viewportToDocument,
  documentToLayer,
  layerToDocument,
  documentToRuler,
  rulerToDocument,
  documentToPhysical,
  physicalToDocument,
  documentToScaledDrawing,
  scaledDrawingToDocument,
  read,
  geometry,
  calibrate,
  readings,
  ticks,
  clipped,
  intersection,
  nearest,
} from '../engines/precision/math'
import {
  basis,
  handles,
  polarPoint,
  polarStep,
  spacing,
  printFrames,
  range,
} from '../engines/precision/grid'
import { labels } from '../engines/precision/draw'
import {
  layout,
  layoutPresets,
  layoutBase,
  gridPresets,
  group,
  spans,
} from '../engines/precision/layouts'
import { resolve, snapBox, initial, gridPoints } from '../engines/precision/snap'
const doc = { width: 1920, height: 1080, resolution: 300 }
const area = { width: 918, height: 672 },
  offset = { x: 88.25, y: 41.75, width: 1130, height: 770 }
const p = defaults(doc),
  f = { ...initial, snapDocument: false },
  o = pt(0, 0)
const segment = (points: Mark['points'], kind: Mark['kind'] = 'distance'): Mark => ({
  id: crypto.randomUUID(),
  kind,
  points,
  direction: 'interior',
})
function close(a: { x: number; y: number }, b: typeof a) {
  expect(a.x).toBeCloseTo(b.x, 8)
  expect(a.y).toBeCloseTo(b.y, 8)
}
it.each([0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 4, 8, 16, 32])(
  'coordinates, ruler labels and zoom anchor × %s',
  (zoom) => {
    const v = { zoom, autoFit: false, pan: pt(-802.1234, 163.5) }
    const d = pt(-543.423, 917.00004),
      q = documentToViewport(d, doc, area, v)
    const screen = documentToScreen(d, offset, doc, area, v)
    close(viewportToScreen(q, offset, area), screen)
    close(screenToViewport(screen, offset, area), q)
    close(screenToDocument(screen, offset, doc, area, v), d)
    close(viewportToDocument(q, doc, area, v), d)
    for (const ratio of [1, 1.25, 1.5, 2, 3])
      close(deviceToViewport(viewportToDevice(q, ratio), ratio), q)
    close(documentToViewport(d, doc, area, zoomAt(v, area, zoom * 1.5, q)), q)
    const ruler = labels(q.x, area.width, zoom, 1, false, (t) => t.length * 8)
    expect(ruler.length).toBeLessThan(25)
    let right = 0
    for (const tick of ruler) {
      if (!tick.text) continue
      expect(tick.x).toBeGreaterThan(right)
      expect((tick.x - q.x) / zoom).toBeCloseTo(+tick.text, 7)
      right = tick.x + tick.text.length * 8
    }
  },
)
it('layer affine and ruler inverses do not round input', () => {
  const l = {
    ...layerDefaults('a', 64, 64),
    type: 'image' as const,
    resourceId: crypto.randomUUID(),
    transform: [0.4, 0.5, 0.2, 1, 45, -17] as [number, number, number, number, number, number],
  }
  const a = pt(123.456789, -999.12345)
  close(layerToDocument(documentToLayer(a, l), l), a)
  close(rulerToDocument(documentToRuler(a, pt(45, -10)), pt(45, -10)), a)
})
it.each([
  ['px', 300],
  ['mm', 25.4],
  ['cm', 2.54],
  ['m', 0.0254],
  ['in', 1],
  ['pt', 72],
  ['pc', 6],
  ['%', 50],
] as [Unit, number][])('unit %s at 300 PPI', (u, n) => {
  expect(documentToPhysical(300, u, 300, 600)).toBeCloseTo(n, 10)
  expect(physicalToDocument(n, u, 300, 600)).toBeCloseTo(300, 10)
})
it('suffixes, percent by axis and PPI-only changes', () => {
  expect(read('50%', 'px', 300, 1920)).toBe(960)
  expect(read('50%', 'mm', 300, 1080)).toBe(540)
  expect(read('25.4mm', 'px', 300, 1)).toBeCloseTo(300)
  expect(read('-1in', 'mm', 300, 1)).toBe(-300)
  expect(read('2.54cm', 'pt', 300, 1)).toBeCloseTo(300)
  expect(read('12pt', 'in', 300, 1)).toBe(read('1pc', 'px', 300, 1))
  expect(documentToPhysical(600, 'mm', 300)).toBeCloseTo(50.8, 10)
  expect(documentToPhysical(3000, 'mm', 150)).toBeCloseTo(508, 10)
  expect(() => read('abc', 'mm', 72, 1)).toThrow()
  expect(ticks(8, 1 / 300, true).major).toBe(0.03125)
})
it('line projections, clipping and parallel rejection', () => {
  const h = guide(0, 12.4, 0),
    v = guide(8, 0, 90),
    b = { ...o, width: 20, height: 15 }
  close(intersection(h, v)!, pt(8, 12.4))
  expect(intersection(h, h)).toBeUndefined()
  close(nearest(pt(2, 4), guide(0, 0, 45)), pt(3, 3))
  close(clipped(v, b)![0], pt(8, 0))
  close(clipped(h, b)![1], pt(20, 12.4))
  expect(clipped(guide(0, 16, 0), b)).toBeUndefined()
})
it('group visibility and locking do not overwrite local flags', () => {
  const owner = group('guide', '#000000'),
    g = { ...guide(4, 0, 90), group: owner.id }
  const s = { ...p, guides: [g], groups: [{ ...owner, locked: true, visible: false }] }
  expect(indexed(s)[0]).toMatchObject({ locked: true, visible: false })
  expect(g.visible).toBe(true)
  expect(precisionSchema.safeParse({ ...s, groups: [] }).success).toBe(false)
  expect(precisionSchema.safeParse({ ...s, guides: [g, g] }).success).toBe(false)
})
it('layout uses 118px columns and no cumulative rounding', () => {
  expect(spans(1920, 120, 120, 12, 24)[0]).toEqual([120, 238])
  expect(spans(1920, 120, 120, 12, 24).at(-1)![1]).toBe(1800)
  expect(spans(1000, 0, 0, 7, 2).at(-1)![1]).toBeCloseTo(1000, 10)
  expect(() => layout(doc, { ...layoutBase, gutterX: 1000 }, 'x')).toThrow('layoutInvalid')
})
it('25 layout and 24 grid templates generate valid document data', () => {
  expect(layoutPresets()).toHaveLength(25)
  expect(gridPresets(doc)).toHaveLength(24)
  for (const entry of layoutPresets()) {
    const { guides, owner } = layout(doc, entry.value, entry.name)
    expect(precisionSchema.parse({ ...p, guides, groups: [owner] }).guides.length).toBeGreaterThan(
      0,
    )
  }
  for (const { value: grid } of gridPresets(doc)) precisionSchema.parse({ ...p, grid })
})
it.each(['rect', 'graph', 'pixel', 'isometric', 'icon', 'dot', 'engineering'] as const)(
  'rotated lattice round trip · %s',
  (type) => {
    const g = { ...p.grid, type, rotate: 21, origin: pt(-50, 123) },
      m = basis(g, doc)
    close(m.local(m.at(3, -9)), pt(3, -9))
    close(gridPoints(m.at(3, -9), doc, g)[0]!, m.at(3, -9))
    if (type === 'pixel') close(m.at(3, 4), pt(3, 4))
  },
)
it('game diamond, standard iso, physical baseline, perspective handles and grid LOD', () => {
  const presets = gridPresets(doc)
  const game = basis(presets[16]!.value, doc),
    iso = basis(presets[15]!.value, doc)
  expect(game.u.y / game.u.x).toBeCloseTo(0.5, 10)
  expect(iso.u.y).toBeCloseTo(0.5, 10)
  expect(spacing(presets[20]!.value, doc).y).toBeCloseTo(50, 9)
  const g = { ...p.grid, type: 'perspective' as const }
  expect(handles(g).left!.x).toBeLessThan(0)
  expect(handles({ ...g, points: 1 }).right).toBeUndefined()
  expect(handles({ ...g, points: 3 }).third).toBeDefined()
  expect(range(-1e9, 1e9, 1e-7, 4, 10).length).toBeLessThan(60)
})
it.each([24, 36, 72])('polar points and snap · %s spokes', (rays) => {
  const grid = { ...p.grid, type: 'polar' as const, rays, origin: pt(900, 450) }
  expect(polarStep(grid)).toBe(360 / rays)
  const a = polarPoint(grid, doc, 1, 3)
  close(resolve(a, doc, { ...p, grid }, 1, { ...f, grid: true })!.point, a)
})
it('zoom tolerant guide, document, pixel, lattice and bounds snapping', () => {
  const s = { ...p, guides: [guide(23, 0, 90), guide(0, 35, 0)] }
  close(resolve(pt(25, 36), doc, s, 2, f)!.point, pt(23, 35))
  expect(resolve(pt(27, 44), doc, s, 2, f)).toBeUndefined()
  expect(resolve(pt(22.799999, 100), doc, s, 30, f)).toBeUndefined()
  close(resolve(pt(22.8, 100), doc, s, 30, f)!.point, pt(23, 100))
  close(resolve(pt(4, 10), doc, p, 1, initial)!.point, pt(0, 10))
  close(resolve(pt(2.2, 6.8), doc, p, 1, { ...f, snapPixel: true })!.point, pt(2, 7))
  close(resolve(pt(22, 38), doc, p, 2, { ...f, grid: true })!.point, pt(20, 40))
  close(snapBox({ x: 22, y: 112, width: 8, height: 12 }, doc, s, 2, f)!.delta, pt(1, 0))
})
it('distance, inner, directed, outer and degenerate angles', () => {
  expect(geometry(segment([o, pt(3, 4)])).distance).toBe(5)
  const a = segment([pt(1, 0), o, pt(0, -1)], 'angle')
  expect(geometry(a).angle).toBe(90)
  expect(geometry({ ...a, direction: 'directed' }).angle).toBe(270)
  expect(geometry({ ...a, direction: 'exterior' }).angle).toBe(270)
  expect(() => geometry({ ...a, points: [o, o, o] })).toThrow()
})
it('signed polygon, perimeter, calibration, scale area squared and intersections', () => {
  const a = segment(rect({ width: 100, height: 50 }), 'area')
  expect(geometry(a)).toMatchObject({ area: 5000, perimeter: 300 })
  const bad = segment([o, pt(20, 10), pt(10, 0), pt(10, 30)], 'area')
  expect(() => geometry(bad)).toThrow()
  expect(precisionSchema.safeParse({ ...p, marks: [bad] }).success).toBe(false)
  const s = { ...p, unit: 'mm' as const, mode: 'drawing' as const, denominator: 50 }
  const px = physicalToDocument(10, 'mm', 300)
  expect(readings(segment(rect({ width: px, height: px }), 'area'), s, doc).area).toBeCloseTo(
    250000,
    7,
  )
  expect(documentToScaledDrawing(px * 2.5, { ...s, denominator: 100 }, 300)).toBeCloseTo(2500, 8)
  expect(scaledDrawingToDocument(500, s, 300)).toBeCloseTo(px, 9)
  const calibrated = {
    ...s,
    mode: 'calibrated' as const,
    mmPerPixel: calibrate(500, 5, 'm'),
    unit: 'm' as const,
  }
  expect(readings(segment([o, pt(250, 0)]), calibrated, doc).distance).toBeCloseTo(2.5, 10)
  expect(
    readings(segment(rect({ width: 200, height: 100 }), 'area'), calibrated, doc).area,
  ).toBeCloseTo(2, 10)
})
it('dimension updates, print margins, spine, bleed, safe and no pixel change on history', () => {
  const m = segment([o, pt(3, 4)])
  expect(readings({ ...m, dimension: annotation('diameter', 'px') }, p, doc).value).toBe(
    'Ø 10.00 px',
  )
  const frames = printFrames(doc, { ...p.print, spine: 12 })
  expect(frames[1]!.x).toBeCloseTo((-3 * 300) / 25.4, 9)
  expect(frames[2]!.y).toBeCloseTo((3 * 300) / 25.4, 9)
  expect(frames[3]!.x).toBeCloseTo((15 * 300) / 25.4, 9)
  expect(frames[4]!.width).toBeCloseTo((12 * 300) / 25.4, 9)
  const a = createDocument({ ...doc, name: 'x', background: 'white', color: '#fff' }),
    state = { doc: a, selected: [a.activeLayerId] }
  const c = new Command('precNew', state, {
    ...state,
    doc: { ...a, precision: { ...p, guides: [guide(5, 2, 45)] } },
  })
  const applied = c.execute(state)
  expect(applied.doc.layers).toBe(a.layers)
  expect(c.undo(applied).doc.precision).toBeUndefined()
  expect(c.redo(c.undo(applied)).doc.precision).toBe(applied.doc.precision)
})
