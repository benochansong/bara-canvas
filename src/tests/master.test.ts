import { test, expect } from 'vitest'
import { Stroke } from '../engines/brush/engine'
import { point, diameter } from '../engines/brush/path'
import { erase } from '../engines/brush/erase'
import { accumulate } from '../engines/brush/composite'
import { base } from '../engines/brush/drawing'
import { identity } from '../engines/transform/matrix'
import { build } from '../engines/selection/mask'
import { lookup, standard } from '../engines/brush/pressure'
import { defaults } from '../engines/brush/profile'
import { Stabilizer } from '../engines/brush/dynamics'
const ink = { hex: '#1c7984', alpha: 100 }
function mark(
  width: number,
  size: number,
  tool: 'brush' | 'pencil',
  opacity = 100,
  coverage = 255,
  prev?: Uint8ClampedArray,
) {
  const doc = { width, height: width },
    settings = { ...base(tool), size, opacity, flow: 100, smoothing: 0, hardness: 100 }
  const s = new Stroke(
    {
      ...doc,
      doc,
      matrix: identity,
      locked: false,
      mask: false,
      tool,
      settings,
      selection: build(doc, coverage),
      read: () => prev?.slice() ?? new Uint8ClampedArray(width * width * 4),
    },
    settings,
    ink,
  )
  const x = width / 2 + 0.5
  for (const dx of tool === 'brush' ? [0, 6, -6, 0] : [0]) s.path.add(point({ x: x + dx, y: x }))
  s.path.finish()
  s.flush()
  return s.updated.get(0)?.data
}
test('Master · A–E repeated centers cap once and selection multiplies once', () => {
  const i = 4 * (32 * 64 + 32) + 3
  const first = mark(64, 10, 'brush', 50)!
  expect(first[i]).toBe(128)
  expect(mark(64, 10, 'brush', 50, 255, first)![i]).toBe(192)
  expect([0.1, 0.1, 0.1].reduce(accumulate, 0)).toBeCloseTo(1 - 0.9 ** 3, 10)
  expect(mark(64, 10, 'brush', 50, 128)![i]).toBe(64)
  expect(mark(64, 10, 'brush', 0)).toBeUndefined()
})
test.each([16, 32, 64, 128, 256])(
  'Master · %i px icons have exact, fully opaque pencil footprints',
  (width) => {
    for (const size of [1, 2, 3]) {
      const a = mark(width, size, 'pencil')!.filter((_, i) => i % 4 === 3)
      expect(a.filter(Boolean)).toEqual(new Uint8ClampedArray(size * size).fill(255))
      const start = (width - size + (size % 2)) / 2
      for (let j = 0; j < size; j++)
        for (let i = 0; i < size; i++) expect(a[(start + j) * width + start + i]).toBe(255)
    }
  },
)
test.each([0, 1, 25, 50, 64, 100, 128, 192, 254, 255])(
  'Master · %i source alpha, erasure and restore preserve unrelated bytes',
  (alpha) => {
    for (const opacity of [0, 10, 25, 50, 75, 100]) {
      const src = Uint8ClampedArray.of(128, 99, 70, alpha),
        out = src.slice()
      erase(opacity, false)(out, src, 0, 1)
      expect([...out]).toEqual([128, 99, 70, Math.round((alpha * (100 - opacity)) / 100)])
      erase(opacity, true, true)(out, src, 3, 1)
      expect(out[3]).toBe(Math.round(alpha + ((255 - alpha) * opacity) / 100))
    }
  },
)
test('Master · pressure levels, zoom and smoothing remain bounded and converge', () => {
  const levels = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1],
    s = { ...base('brush'), pressure: true, size: 100 }
  for (const p of levels)
    expect(diameter(s, lookup({ ...standard, curve: 'linear' })(p))).toBeCloseTo(10 + p * 90, 1)
  for (const zoom of [0.125, 0.25, 0.5, 1, 2, 4, 8, 16, 32])
    for (const smoothing of [0, 10, 25, 50, 75, 100]) {
      const d = { ...defaults(), smoothing }
      const st = new Stabilizer(s, { d, pressure: standard, zoom, seed: 1 })
      let prev = -1
      for (const p of levels) {
        const x = 100 * p,
          q = st.add({ ...point({ x, y: 1 }), pointerType: 'pen', pressure: p, raw: p })
        expect(q.x).toBeGreaterThanOrEqual(prev)
        expect(q.x).toBeLessThanOrEqual(x)
        prev = q.x
      }
      for (let i = 0; i < 80 && st.chase(); i++) continue
      expect(Math.abs(st.center!.x - 100) * zoom).toBeLessThan(0.11)
    }
})
test('A single tapered stamp keeps diameter and flow after a preview, a line still tapers', () => {
  const doc = { width: 64, height: 64 },
    s = { ...base('brush'), size: 22, flow: 50 },
    d = { ...defaults(), start: 7, end: 14, taperSize: 0, taperFlow: 0 }
  const make = () =>
    new Stroke(
      {
        ...doc,
        doc,
        matrix: identity,
        locked: false,
        mask: false,
        dynamics: { d, seed: 31, zoom: 1, pressure: standard },
        read: () => new Uint8ClampedArray(64 * 64 * 4),
      },
      s,
      ink,
    )
  for (const preview of [false, true]) {
    const op = make()
    op.path.add(point({ x: 32.5, y: 32.5 }))
    if (preview) op.flush()
    op.path.finish()
    op.flush()
    expect(op.path.last?.size).toBe(22)
    expect(op.updated.get(0)?.data[4 * (32 * 64 + 37) + 3]).toBe(128)
  }
  const line = make()
  line.path.add(point({ x: 4.5, y: 32.5 }))
  line.path.add(point({ x: 52.5, y: 32.5 }))
  line.path.finish()
  line.flush()
  expect(line.path.last?.size).toBeCloseTo(0.1)
  expect(line.updated.get(0)?.data[4 * (32 * 64 + 28) + 3]).toBeGreaterThan(0)
})
