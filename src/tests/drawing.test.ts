import { expect, test } from 'vitest'
import { erase } from '../engines/brush/erase'
import { base, preset, type Drawing, type Tool } from '../engines/brush/drawing'
import { background, matches, protection } from '../engines/brush/background'
import { line, snapped } from '../engines/brush/pencil'
import { point } from '../engines/brush/path'
import { Stroke, type PaintTarget } from '../engines/brush/engine'
import { build } from '../engines/selection/mask'
import { identity, translate, mul, rotate, scale, project } from '../engines/transform/matrix'
const ink = { hex: '#32c5ff', alpha: 100 },
  doc = { width: 512, height: 512 }
function stroke(
  tool: Tool,
  patch: Partial<Drawing> = {},
  target: Partial<PaintTarget> = {},
  positions = [[100.8, 100.4]],
) {
  const s = { ...base(tool), ...patch }
  const engine = new Stroke(
    {
      ...doc,
      doc,
      matrix: identity,
      tool,
      settings: s,
      locked: false,
      mask: false,
      read: () => new Uint8ClampedArray(256 * 256 * 4).fill(tool === 'pencil' ? 0 : 255),
      ...target,
    },
    s,
    ink,
  )
  for (const [x, y] of positions) engine.path.add(point({ x: x!, y: y! }))
  engine.path.finish()
  engine.flush()
  return engine
}
function channel(engine: Stroke, x: number, y: number, k = 3) {
  return engine.updated.get((x >> 8) + (y >> 8) * 32)?.data[4 * ((y % 256) * 256 + (x % 256)) + k]
}
for (const size of [1, 2, 3, 4, 5, 8, 16, 32, 64]) {
  test('integer square footprint ' + size, () => {
    const e = stroke('pencil', { size })
    const tile = e.updated.get(0)!.data
    expect(tile.filter((v, i) => i % 4 === 3 && v === 255)).toHaveLength(size * size)
    const x = 100 - Math.floor(size / 2)
    expect(channel(e, x, x)).toBe(255)
    expect(channel(e, x + size, x)).toBe(0)
    expect(channel(e, 100, 100, 0)).toBe(50)
  })
}
test('Bresenham has no repeated diagonal or missing boundary pixels', () => {
  const p: number[] = []
  line({ x: 1, y: 1 }, { x: 500, y: 333 }, (v) => p.push(v.x))
  expect(new Set(p).size).toBe(499)
  const e = stroke('pencil', { opacity: 50 }, {}, [
    [0, 0],
    [511, 511],
    [0, 0],
  ])
  for (let i = 0; i < 512; i++) expect(channel(e, i, i)).toBe(128)
  expect(channel(e, 120, 119)).toBe(0)
})
test('corner trimming never removes original colors and optional sharp turns survive', () => {
  const e = stroke('pencil', {}, { read: () => new Uint8ClampedArray(256 * 256 * 4).fill(90) }, [
    [1, 1],
    [2, 1],
    [2, 2],
  ])
  expect(channel(e, 2, 1)).toBe(90)
  expect(channel(e, 2, 2)).toBe(255)
  expect(
    channel(
      stroke('pencil', {}, {}, [
        [1, 1],
        [10, 1],
        [10, 10],
      ]),
      10,
      1,
    ),
  ).toBe(255)
  expect(
    channel(
      stroke('pencil', { trim: false }, {}, [
        [1, 1],
        [2, 1],
        [2, 2],
      ]),
      2,
      1,
    ),
  ).toBe(255)
})
test('transformed source cells retain exact alignment and line snapping', () => {
  const matrix = mul(translate(400, 40), mul(rotate(15), scale(-2, 0.5)))
  const { x, y } = project(matrix, { x: 40.5, y: 160.5 })
  expect(channel(stroke('pencil', {}, { matrix }, [[x, y]]), 40, 160)).toBe(255)
  expect(
    snapped({ x: 1, y: 1 }, point({ x: 2, y: 10 }), { ...base('pencil'), snap: 'drHorizontal' }).y,
  ).toBe(1)
})
test('auto erase tests an opaque seed once, ignores clear pixels and supports tolerance', () => {
  const s = base('pencil')
  expect(matches(s, [50, 197, 255, 255], ink)).toBe(true)
  expect(matches(s, [50, 197, 255, 0], ink)).toBe(false)
  expect(matches({ ...s, exact: false, tolerance: 5 }, [51, 197, 255, 255], ink)).toBe(true)
})
for (const [a, opacity, selection, result] of [
  [255, 100, 255, 0],
  [255, 50, 255, 128],
  [128, 50, 255, 64],
  [255, 50, 128, 191],
  [255, 100, 0, 255],
] as const) {
  test('Erase ' + [a, opacity, selection].join('/'), () => {
    const src = Uint8ClampedArray.of(33, 80, 112, a),
      dst = src.slice()
    erase(opacity, false)(dst, src, 0, selection / 255)
    expect([...dst]).toEqual([33, 80, 112, result])
  })
}
test('erase caps repeated passes, feather applies once, restore approaches full and pencil eraser isolates pixels', () => {
  const e = stroke('eraser', { opacity: 50 }, { selection: build(doc, 128) }, [
    [100, 100],
    [110, 100],
    [100, 100],
  ])
  expect(channel(e, 100, 100)).toBe(191)
  const p = stroke('eraser', preset('drPixel').settings)
  expect(channel(p, 100, 100)).toBe(0)
  expect(channel(p, 101, 100)).toBe(255)
  const m = Uint8ClampedArray.of(128)
  erase(50, true, true)(m, m.slice(), 0, 1)
  expect(m[0]).toBe(192)
  const soft = stroke('eraser', preset('drSoft').settings)
  expect(channel(soft, 100, 100)).toBeLessThan(channel(soft, 150, 100)!)
})
test('color gate uses connected island and protects foreground for all four metrics', () => {
  const s = base('backgroundEraser'),
    fg = { hex: '#ffffff', alpha: 100 }
  for (const metric of ['cwNormalized', 'cw76', 'mgLight', 'cwAlpha'] as const)
    expect(protection({ ...s, metric, protect: true }, fg)(255, 255, 255, 255)).toBe(1)
  const read = ({ x, width, height }: { x: number; width: number; height: number }) => {
    const data = new Uint8ClampedArray(4 * width * height).fill(255)
    for (let i = 0; i < width * height; i++)
      if (x + (i % width) === 102) data.fill(0, i * 4, i * 4 + 3)
    return { data, width, height }
  }
  for (const limit of ['drConnected', 'drAll'] as const) {
    const gate = background(doc, { ...s, tolerance: 0, limit }, ink, fg, read)
    const e = stroke('backgroundEraser', s, { gate })
    expect(channel(e, 100, 100)).toBe(0)
    expect(channel(e, 102, 100)).toBe(255)
    expect(channel(e, 104, 100)).toBe(limit === 'drAll' ? 0 : 255)
  }
})
test('magic region and partial selection scale only once', () => {
  const s = stroke('magicEraser', {}, { region: build(doc, 128), selection: build(doc, 128) })
  expect(channel(s, 200, 200)).toBe(191)
})
