import { expect, test } from 'vitest'
import {
  empty,
  mapping,
  modes,
  interpolation,
  type Slot,
  type Mode,
} from '../engines/clone/mapping'
import { Snapshot } from '../engines/clone/sampler'
import { blend, type RGB } from '../engines/blend/math'
import { Stroke } from '../engines/brush/engine'
import { defaults } from '../engines/brush/settings'
import { point } from '../engines/brush/input'
import { build } from '../engines/selection/mask'
import { identity } from '../engines/transform/matrix'
const target = { x: 400, y: 300, session: 'doc' }
const slot: Slot = {
  ...empty(),
  source: { point: { x: 100, y: 100 }, session: 'src', layer: 'base', revision: '1', createdAt: 1 },
}
test('A B H · identity and inverse scale, independent target anchor and adjustment', () => {
  expect(mapping(slot, target).point(450, 350)).toEqual({ x: 150, y: 150 })
  expect(mapping({ ...slot, sx: 200, sy: 200 }, target).point(420, 300)).toEqual({ x: 110, y: 100 })
  expect(mapping({ ...slot, dx: 5, dy: -7 }, target).point(450, 350)).toEqual({ x: 155, y: 143 })
  const anchored = { ...slot, anchor: { ...target, x: 500, y: 500 } }
  const second = { ...target, x: 600, y: 500 }
  expect(mapping(anchored, second).point(600, 500)).toEqual({ x: 200, y: 100 })
  expect(mapping({ ...anchored, aligned: false }, second).point(610, 500)).toEqual({
    x: 110,
    y: 100,
  })
  expect(mapping(anchored, { ...second, session: 'other' }).point(600, 500)).toEqual({
    x: 100,
    y: 100,
  })
  expect(() => mapping({ ...slot, sx: 0 }, target)).toThrow()
  expect(() => mapping({ ...slot, rotation: NaN }, target)).toThrow()
  expect(() => mapping(empty(), target)).toThrow()
})
test('combined rotation, anisotropic scaling and both flips', () => {
  const m = mapping({ ...slot, rotation: 90, sx: 200, sy: 50, flipX: true, flipY: true }, target)
  expect(m.point(400, 300)).toEqual({ x: 100, y: 100 })
  expect(m.point(410, 340).x).toBeCloseTo(80, 8)
  expect(m.point(410, 340).y).toBeCloseTo(120, 8)
})
test.each(interpolation)(
  'I · %s transparent fringes and exact samples across tile boundaries',
  (k) => {
    const s = new Snapshot({ width: 600, height: 3 }, (box) => {
      const data = new Uint8ClampedArray(box.width * box.height * 4)
      for (let j = 0; j < box.height; j++)
        for (let i = 0; i < box.width; i++)
          data.set(i + box.x < 256 ? [255, 0, 0, 255] : [0, 255, 0, 0], 4 * (i + j * box.width))
      return { ...box, data }
    })
    const rgb: RGB = [0, 0, 0],
      read = s.sample(k)
    expect(read(255.5, 1.5, rgb)).toBe(1)
    expect(rgb).toEqual([1, 0, 0])
    expect(read(256.5, 1.5, rgb)).toBe(0)
    expect(read(-0.01, 1, rgb)).toBe(0)
    expect(read(600, 2, rgb)).toBe(0)
    if (k !== 'clNearest') {
      expect(read(256, 1.5, rgb)).toBeCloseTo(0.5, 8)
      expect(rgb).toEqual([1, 0, 0])
    }
    expect(s.fetched).toBe(2)
    s.clear()
    expect(s.bytes).toBe(0)
  },
)
test('J · immutable overlapping source, reads span the tile boundary, bounded cache', () => {
  const size = { width: 768, height: 1 }
  const initial = Uint8ClampedArray.from({ length: 3072 }, (_, i) =>
    i % 4 === 3 ? 255 : Math.floor(i / 4) % 251,
  )
  const data = initial.slice()
  const s = new Snapshot(
    size,
    (b) => ({ ...b, data: initial.slice(4 * b.x, 4 * (b.x + b.width)) }),
    1,
  )
  const read = s.sample('clNearest'),
    rgb: RGB = [0, 0, 0]
  for (let i = 10; i < 768; i++) {
    read(i - 10, 0.5, rgb)
    data[4 * i] = rgb[0] * 255
  }
  for (let i = 10; i < 768; i++) expect(data[i * 4]).toEqual(initial[(i - 10) * 4])
  expect(s.peak).toBe(1024)
  expect(s.fetched).toBe(3)
})
const color: RGB = [0.25, 0.5, 0.75]
function stamp(
  alpha: number,
  opacity: number,
  sel: number,
  locked = false,
  dest = 0,
  mask = false,
  mode: Mode = 'normal',
  flow = 100,
) {
  const size = { width: 32, height: 32 },
    settings = { ...defaults, size: 20, spacing: 10, opacity, flow, smoothing: 0 }
  const stroke = new Stroke(
    {
      ...size,
      doc: size,
      locked,
      mask,
      matrix: identity,
      selection: build(size, sel),
      clone: {
        mode,
        read: (_x, _y, out) => {
          out[0] = color[0]
          out[1] = color[1]
          out[2] = color[2]
          return alpha
        },
      },
      read: () => new Uint8ClampedArray(32 * 32 * (mask ? 1 : 4)).fill(dest),
    },
    settings,
    { hex: '#ff0000', alpha: 100 },
  )
  for (const x of [16, 22, 12, 16]) stroke.path.add(point({ x: x + 0.5, y: 16.5 }))
  stroke.path.finish()
  stroke.flush()
  const i = (16 * 32 + 16) * (mask ? 1 : 4)
  return stroke.tiles.get(0)!.result.data.slice(i, i + (mask ? 1 : 4))
}
test.each([
  [1, 50, 255, 128],
  [0.5, 50, 255, 64],
  [1, 50, 128, 64],
  [1, 100, 64, 64],
  [1, 100, 0, 0],
] as const)('C D E · alpha %d, opacity %d, selection %d', (alpha, opacity, sel, want) => {
  expect(stamp(alpha, opacity, sel)[3]).toBe(want)
})
test('F G · no source, locked alpha, mask luma and flow cap', () => {
  expect(stamp(0, 100, 255, false, 137)).toEqual(new Uint8ClampedArray(4).fill(137))
  expect(stamp(1, 100, 255, true, 0)[3]).toBe(0)
  expect(stamp(1, 100, 255, true, 106)[3]).toBe(106)
  expect(stamp(1, 100, 255, false, 0, true)[0]).toBe(
    Math.round(255 * (0.25 * 0.3 + 0.5 * 0.59 + 0.75 * 0.11)),
  )
  const v = stamp(1, 40, 255, false, 0, false, 'normal', 10)[3]!
  expect(v).toBeGreaterThan(10)
  expect(v).toBeLessThanOrEqual(102)
})
test.each(modes)('opaque clone %s follows blend engine', (mode) => {
  const p = stamp(1, 100, 255, true, 153, false, mode)
  const c = blend(mode, [0.6, 0.6, 0.6], color)
  expect(Array.from(p.slice(0, 3))).toEqual(c.map((v) => Math.round(255 * v)))
})
