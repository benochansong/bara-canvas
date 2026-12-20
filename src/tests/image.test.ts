import { it, expect } from 'vitest'
import { createDocument } from '../core/document/model'
import { layerDefaults, type Layer } from '../core/layer/model'
import { Command, type Action } from '../core/commands/layers'
import { begin, execute, travel } from '../core/history/timeline'
import { filters, filterRows, type Filter } from '../engines/image/filters'
import {
  units,
  size,
  fromPixels,
  toPixels,
  layout,
  resizeAxis,
  roundSize,
  density,
  power,
} from '../engines/image/units'
import {
  crop,
  cropSize,
  canvasSize,
  displacement,
  unionCanvas,
  resizedDocument,
  rotateImage,
  straighten,
  rotationBounds,
} from '../engines/image/geometry'
import {
  matrix,
  pt,
  mapQuad,
  rect,
  rotate,
  transformed,
  project,
  corners,
  type Quad,
} from '../engines/transform/matrix'
import { scanner, trimDefaults } from '../engines/image/scan'
const make = (width = 1920, height = 1080) =>
  createDocument(
    { width, height, name: 'image', resolution: 300, background: 'transparent', color: '' },
    crypto.randomUUID(),
  )
it('A · proportional resize changes nested transformed leaves and pivot once', () => {
  const doc = make(),
    l = transformed(doc.layers[1]!, rotate(37), pt(15, 60))
  const group: Layer = { ...layerDefaults('group', 1920, 1080), type: 'group', resourceId: null }
  const inside = { ...group, id: crypto.randomUUID(), parentId: group.id }
  doc.layers = [doc.layers[0]!, { ...l, parentId: inside.id }, inside, group]
  const to = resizeAxis(doc, 'width', 1280, 16 / 9)
  const result = resizedDocument(doc, to, 'stretchImage', 300)
  expect(result).toMatchObject(size(1280, 720))
  const next = result.layers[1]!
  expect(next.pivot).toEqual(pt(10, 40))
  expect(next.transform[0]).toBeCloseTo((l.transform[0] * 2) / 3)
  expect(next.resourceId).toBe(l.resourceId)
  expect(result.layers[2]).toMatchObject(size(1280, 720))
  expect(resizedDocument(doc, size(2048, 2048), 'stretchImage', 300)).toMatchObject(
    size(2048, 2048),
  )
  expect(() => resizedDocument(doc, size(0, 1000), 'stretchImage', 300)).toThrow()
})
it('B C · physical print, PPI and PPCM, percent, A4 both orientations', () => {
  const doc = make(3000, 2400)
  const next = resizedDocument(doc, doc, 'stretchImage', 150)
  expect(next.layers).toBe(doc.layers)
  expect(fromPixels(next.width, 'inches', 150, 1)).toBe(20)
  expect(fromPixels(next.height, 'inches', 150, 1)).toBe(16)
  expect(density(300 / 2.54, true)).toBeCloseTo(300)
  for (const unit of units)
    expect(toPixels(fromPixels(343.4, unit, 300, 731), unit, 300, 731)).toBeCloseTo(343.4, 10)
  const px = (mm: number) => Math.round(toPixels(mm, 'mm', 300, 1))
  expect([px(210), px(297), px(210)]).toEqual([2480, 3508, 2480])
  expect(toPixels(50, 'percentUnit', 300, 302)).toBe(151)
})
it('D · all anchors, relative, transparency and padding color', () => {
  const doc = make(1000, 1000),
    l = doc.layers[1]!
  l.x = 100
  l.y = 150
  for (let k = 0; k < 9; k++) {
    const next = canvasSize(doc, size(1400, 1400), k)
    expect(next.layers[1]).toMatchObject({
      width: 1000,
      height: 1000,
      x: 100 + (k % 3) * 200,
      y: 150 + Math.floor(k / 3) * 200,
    })
    expect(next.layers).toHaveLength(2)
  }
  const a = size(1920, 1080),
    b = size(a.width + 201, a.height + 101)
  expect(displacement(a, b, 4)).toEqual(pt(100, 50))
  expect(displacement(b, a, 4)).toEqual(pt(-100, -50))
  expect(canvasSize(doc, b, 4, '#ff0055').layers).toHaveLength(6)
})
it('E · nondestructive crop preserves source, reveal union, reject empty areas', () => {
  const doc = make(2000, 1500),
    q = rect(size(1200, 800), pt(200, 250))
  const next = crop(doc, q)
  expect(next).toMatchObject(size(1200, 800))
  expect(next.layers[1]).toMatchObject({ x: -200, y: -250, resourceId: doc.layers[1]!.resourceId })
  expect(unionCanvas(next, corners(next.layers[1]!))).toEqual({
    x: -200,
    y: -250,
    width: 2000,
    height: 1500,
  })
  expect(crop(doc, rect(doc))).toBe(doc)
  expect(() => crop(doc, rect(size(4, 5), pt(3000, 0)))).toThrow()
  expect(crop(doc, q, size(480, 320))).toMatchObject(size(480, 320))
})
function pixels(input: Uint8ClampedArray, w: number, h: number, method: Filter, linear = false) {
  const out = new Uint8ClampedArray(h * h * 4)
  filterRows(
    size(w, w),
    size(h, h),
    method,
    linear,
    (y) => input.subarray(4 * y * w, 4 * (y + 1) * w),
    (i, row) => out.set(row, i * h * 4),
  )
  return out
}
it('F · every 16px block is exactly one source pixel', () => {
  const input = Uint8ClampedArray.from({ length: 16 * 16 * 4 }, (_, i) =>
    i % 4 === 3 ? 255 : i % 4 === 0 ? i >> 2 : 0,
  )
  const result = pixels(input, 16, 256, 'nearest')
  let errors = 0
  for (let i = 0; i < 65536; i++)
    if (result[4 * i] !== Math.floor(i / 4096) * 16 + Math.floor((i % 256) / 16)) errors++
  expect(errors).toBe(0)
})
it.each(filters)('G · %s preserves flat color and rejects hidden green', (method) => {
  const flat = Uint8ClampedArray.from({ length: 64 }, (_, i) => [188, 47, 20, 197][i % 4]!)
  expect(pixels(flat, 4, 2, method, true)).toEqual(flat.slice(0, 16))
  const data = Uint8ClampedArray.from(
    { length: 16 * 16 * 4 },
    (_, i) => ((i >> 2) % 16 < 8 ? [255, 0, 0, 255] : [0, 255, 0, 0])[i % 4]!,
  )
  const result = pixels(pixels(data, 16, 7, method), 7, 16, method)
  for (let i = 0; i < result.length; i += 4)
    if (result[i + 3]) expect([...result.slice(i, i + 3)]).toEqual([255, 0, 0])
})
it('checkerboard area and sizing strategies', () => {
  const image = Uint8ClampedArray.from({ length: 64 }, (_, i) =>
    i % 4 === 3 || ((i >> 2) + (i >> 4)) % 2 ? 255 : 0,
  )
  expect(pixels(image, 4, 1, 'areaAverage')[0]).toBe(128)
  const fit = layout(size(1500, 900), size(2048, 2048), 'padImage')
  expect(fit.scale.width).toBeCloseTo(2048 / 1500)
  expect(fit.y).toBeCloseTo(409.6)
  expect(power(1500, 'nearPower')).toBe(1024)
  expect(power(1500, 'nextPower')).toBe(2048)
})
it('H · four 90 degree turns and two flips preserve asymmetric geometry', () => {
  const doc = make(173, 49)
  let next = doc
  for (let i = 0; i < 4; i++) next = rotateImage(next, 90, 'expandFit')
  for (let i = 0; i < 2; i++) next = rotateImage(next, 0, 'keepCanvas', 'flipX')
  expect(next).toMatchObject(size(173, 49))
  expect(matrix(next.layers[1]!)).toEqual(matrix(doc.layers[1]!))
  expect(straighten(pt(0, 0), pt(10, 10), false)).toBeCloseTo(45)
  expect(straighten(pt(0, 0), pt(0, 10), true)).toBeCloseTo(0)
  expect(rotationBounds(doc, 90, 'expandFit')).toEqual(size(49, 173))
})
it('I · rectify a projected grid, reject crossed corners', () => {
  const doc = make(250, 200)
  const q: Quad = [pt(11, 9), pt(225, 22), pt(201, 190), pt(43, 167)]
  const next = crop(doc, q, size(160, 140)),
    m = matrix(next.layers[1]!)
  mapQuad(m, q).forEach((p, i) => {
    expect(p.x).toBeCloseTo(rect(next)[i]!.x)
    expect(p.y).toBeCloseTo(rect(next)[i]!.y)
  })
  expect(project(m, q[0]).x).toBeCloseTo(0)
  expect(() => crop(doc, [q[0], q[2], q[1], q[3]])).toThrow()
  expect(roundSize(cropSize(q))).toEqual(cropSize(q))
})
it('trim scans, padding, individual sides and solid images', () => {
  const s = size(9, 9),
    bytes = new Uint8ClampedArray(9 * 9 * 4)
  const scan = scanner(s, { ...trimDefaults, padding: 1, left: false }, [])
  scan.visit(bytes, 0)
  expect(scan.result()).toBeUndefined()
  bytes[40 * 4 + 3] = 255
  scan.visit(bytes, 0)
  expect(scan.result()).toEqual({ x: 0, y: 3, width: 6, height: 3 })
  const color = scanner(s, { ...trimDefaults, mode: 'customColor' }, [0, 0, 0, 0])
  color.visit(bytes, 0)
  expect(color.result()).toEqual({ x: 4, y: 4, width: 1, height: 1 })
})
it('geometry and resolution history restore exact layer references', () => {
  const doc = make(),
    s = begin(doc)
  for (const [key, next] of [
    ['size', resizedDocument(doc, size(1280, 720), 'stretchImage', 150)],
    ['canvasSize', canvasSize(doc, size(800, 300), 4)],
    ['rotateImage', rotateImage(doc, 90, 'expandFit')],
    ['cropImage', crop(doc, rect(size(500, 500)))],
    ['revealAll', canvasSize(doc, size(3000, 3000), 4)],
  ] as [Action, typeof doc][]) {
    const a = execute(s, new Command(key, s, { doc: next, selected: s.selected })),
      b = travel(a, 'undo'),
      c = travel(b, 'redo')
    expect(b.doc.layers).toBe(doc.layers)
    expect(c.doc.layers).toBe(next.layers)
    expect(c.doc.resolution).toBe(next.resolution)
    expect(c.doc.width).toBe(next.width)
  }
})
