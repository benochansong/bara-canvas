import { it, expect } from 'vitest'
import {
  centered,
  documentToScreen,
  screenToDocument,
  viewportToDevice,
  deviceToViewport,
  getVisibleDocumentBounds,
  documentPoint,
} from '../engines/render/coordinates'
import { visibleTiles } from '../engines/render/tiles'
import { bounds, documentDamage, layerBounds } from '../engines/render/regions'
import { changeView, parseZoom, stepZoom } from '../engines/render/viewport'
import { RenderCache } from '../engines/render/cache'
import { RenderScheduler } from '../engines/render/scheduler'
import { createDocument } from '../core/document/model'
import { sanitizeDisplay } from '../stores/display'

const doc = createDocument(
  { name: 'Test', background: 'transparent', width: 1031, height: 777, color: '' },
  'image',
)
const area = { width: 723, height: 612 }
it.each([1, 1.25, 1.5, 2])('keeps screen, CSS and buffer coordinates distinct at DPR %s', (dpr) => {
  const rect = { x: 87.5, y: 140, width: 851, height: 641 }
  const point = { x: 234.4, y: 301.2 }
  const view = { zoom: 1.25, pan: { x: -6, y: 80 }, autoFit: false }
  const screen = documentToScreen(point, rect, doc, area, view)
  const round = screenToDocument(
    deviceToViewport(viewportToDevice(screen, dpr), dpr),
    rect,
    doc,
    area,
    view,
  )
  expect(round.x).toBeCloseTo(point.x, 10)
  expect(round.y).toBeCloseTo(point.y, 10)
})
it('bounds pan and preserves the wheel anchor for repeated zoom pairs', () => {
  const anchor = { x: 101.25, y: 200 }
  let view = centered()
  const initial = documentPoint(anchor, doc, area, view)
  for (let i = 0; i < 200; i++) {
    view = changeView(doc, area, view, 1.37, anchor)
    view = changeView(doc, area, view, 1, anchor)
  }
  expect(documentPoint(anchor, doc, area, view).x).toBeCloseTo(initial.x, 8)
  const extreme = changeView(doc, area, { ...view, pan: { x: 1e9, y: -1e9 } }, 1)
  expect(getVisibleDocumentBounds(doc, area, extreme)).toMatchObject({ width: 24, height: 24 })
})
it('validates percentages and advances discrete zoom steps', () => {
  expect(parseZoom('12.5%')).toBe(0.125)
  expect(parseZoom('9999')).toBe(32)
  expect(parseZoom('0.1')).toBe(0.01)
  expect(parseZoom('1e6')).toBeUndefined()
  expect(stepZoom(1, 1)).toBe(1.25)
  expect(stepZoom(0.125, -1)).toBe(0.1)
  expect(sanitizeDisplay({ limit: 999999 }).limit).toBe(96)
})
it('tiles cover odd dimensions exactly with sample gutters', () => {
  const tiles = visibleTiles(doc, bounds(doc))
  expect(tiles.length).toBe(6)
  expect(tiles.reduce((sum, t) => sum + t.rect.width * t.rect.height, 0)).toBe(1031 * 777)
  expect(tiles.find((t) => t.col === 2 && t.row === 1)?.rect).toMatchObject({
    width: 7,
    height: 265,
  })
  expect(tiles[0]!.priority).toBeLessThan(tiles.at(-1)!.priority)
  expect(visibleTiles(doc, { x: 511, y: 512, width: 2, height: 2 })).toHaveLength(2)
  expect(visibleTiles(doc, { x: 1031, y: 0, width: 100, height: 200 })).toEqual([])
})
it('ignores metadata but covers both old and transformed positions', () => {
  const a = doc.layers[1]!
  expect(
    documentDamage(doc, {
      ...doc,
      name: 'New',
      layers: doc.layers.map((l) => ({ ...l, name: 'Layer' })),
    }),
  ).toBeNull()
  const before = { ...a, width: 50, height: 30 }
  const after: typeof before = { ...before, x: 110, y: 15, transform: [0, 1, -1, 0, 0, 0] }
  expect(layerBounds(after)).toEqual({ x: 80, y: 15, width: 30, height: 50 })
  expect(documentDamage({ ...doc, layers: [before] }, { ...doc, layers: [after] })).toMatchObject({
    kind: 'region',
    rects: [layerBounds(before), layerBounds(after)],
  })
})
it('enforces LRU, damage and session isolation, disposing only derived buffers', () => {
  const cache = new RenderCache(8)
  const add = (id: string, session: string, x: number) => {
    const canvas = { width: 1, height: 1 } as HTMLCanvasElement
    cache.put(id, { session, canvas, tile: true, sample: { x, y: 0, width: 1, height: 1 } })
    return canvas
  }
  const first = add('one', 'a', 0),
    second = add('two', 'a', 10)
  expect(cache.get('one')).toBe(first)
  add('three', 'b', 0)
  expect(second.width).toBe(0)
  cache.invalidate('a', {
    kind: 'region',
    layers: [],
    rects: [{ x: 0, y: 0, width: 2, height: 2 }],
  })
  expect(first.width).toBe(0)
  expect(cache.stats('b').count).toBe(1)
  cache.clear('b')
  expect(cache.bytes).toBe(0)
})
it('runs the latest high priority job, defers new work and cancels stale work', () => {
  let callback: FrameRequestCallback = () => {}
  const scheduler = new RenderScheduler(
    (fn) => {
      callback = fn
      return 1
    },
    () => {},
  )
  const events: number[] = []
  const a = {},
    b = {},
    c = {}
  scheduler.schedule(a, 0, () => events.push(0))
  scheduler.schedule(b, 1, () => events.push(2))
  scheduler.schedule(a, 2, () => {
    events.push(1)
    scheduler.schedule(a, 2, () => events.push(3))
  })
  scheduler.schedule(c, 3, () => events.push(4))
  scheduler.cancel(c)
  callback(1)
  expect(events).toEqual([1, 2])
  callback(2)
  expect(events).toEqual([1, 2, 3])
  scheduler.dispose()
  expect(scheduler.pending).toBe(0)
})
