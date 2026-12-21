import { expect, test } from 'vitest'
import { type Layer, layerDefaults } from '../core/layer/model'
import { alpha, at, build, pixels } from '../engines/selection/mask'
import { packMask, unpackMask } from '../engines/selection/persistence'
import { coverage, inDocument } from '../engines/clipboard/mask'
import { identity, rotate, scale, transformed, translate } from '../engines/transform/matrix'
import {
  createMask,
  linkMask,
  editMask,
  shiftMask,
  maskMix,
  projectedMask,
  migrateMask,
} from '../engines/masks/raster'
import { paint, accumulate } from '../engines/brush/composite'
import { defaults } from '../engines/brush/settings'
const l: Layer = { ...layerDefaults('Mask', 523, 260), type: 'raster', resourceId: null }
const rect = { x: 254, y: 3, width: 5, height: 4 }
const partial = pixels(l, rect, (x) => [0, 64, 128, 192, 255][x - 254] ?? 0)
const mask = createMask(l, l, 'lmShowSelection', partial)
test.each([
  ['lmReveal', 255],
  ['lmHide', 0],
] as const)('%s stores only the default', (op, base) => {
  const m = createMask(l, l, op)
  expect(m.pixels).toMatchObject({ base, bytes: 0, tiles: {} })
  expect(m.linked).toBe(true)
  expect(coverage(m)(257, 33)).toBe(base / 255)
})
test('Selection and inverse include soft edge across tiles and explicit empty selection', () => {
  const hide = createMask(l, l, 'lmHideSelection', partial)
  for (let x = 254; x <= 258; x++) expect(at(mask.pixels!, x, 3) + at(hide.pixels!, x, 3)).toBe(255)
  expect(at(mask.pixels!, 256, 3)).toBe(128)
  expect(() => createMask(l, l, 'lmShowSelection')).toThrow()
  expect(createMask(l, l, 'lmShowSelection', build(l)).pixels?.count).toBe(0)
})
test.each([0, 64, 128, 192, 255])('Linear coverage %i and independent final alpha', (value) => {
  expect(alpha(128, value, false)).toBe(Math.round((128 * value) / 255))
  expect(alpha(128, value, true)).toBe(Math.min(128, value))
  expect(maskMix(0, 255, value)).toBe(value)
})
test.each(['#000000', '#ffffff', '#808080'])('Mask ink %s, opacity and flow', (hex) => {
  const dst = Uint8ClampedArray.of(100)
  paint({ ...defaults, opacity: 50 }, { hex, alpha: 100 }, false, true)(
    dst,
    dst.slice(),
    0,
    accumulate(0.5, 0.5),
  )
  expect(dst[0]).toBe(Math.round(100 + (parseInt(hex.slice(1, 3), 16) - 100) * 0.375))
})
test('Inversion includes sparse default, double inversion is exact, fills never mutate the source', () => {
  const inv = editMask(l, mask, undefined, 'invert')
  expect(coverage(inv)(0, 0)).toBe(1)
  const restored = editMask(l, inv, undefined, 'invert')
  expect(restored).toEqual(mask)
  const changed = editMask(l, inv, partial, 255)
  expect(at(changed.pixels!, 256, 3)).toBe(64)
  expect(at(mask.pixels!, 256, 3)).toBe(128)
  expect(editMask(l, mask, build(l), 0)).toBe(mask)
  expect(editMask(l, mask, undefined, 128).pixels?.bytes).toBe(0)
  expect(maskMix(64, 191, 128)).toBe(128)
})
test('Unlink and relink do not move pixels when layer and document coordinates differ', () => {
  const moved = transformed(l, translate(22, 30))
  const fixed = linkMask(moved, mask, false)
  expect(coverage(fixed)(278, 33)).toBeCloseTo(128 / 255)
  expect(linkMask(moved, fixed, true).transform).toEqual(identity)
  const shifted = shiftMask(fixed, 6, 7)
  expect(at(projectedMask(l, moved, shifted), 284, 40)).toBe(128)
  expect(at(projectedMask(l, moved, shifted), 278, 33)).toBe(0)
})
test.each([rotate(37), scale(2), scale(-1, 1)].map((transform) => ({ transform })))(
  'A document selection remains fixed on creation under transform %#',
  ({ transform }) => {
    const v = transformed(l, transform)
    const a = createMask(v, l, 'lmShowSelection', partial)
    expect(coverage(inDocument(v, a))(256.5, 3.5)).toBeCloseTo(128 / 255, 8)
  },
)
test('Mask file v1 tile round trip, default, truncation and migration', () => {
  const bytes = packMask(partial)
  expect(unpackMask(bytes, partial.id)).toEqual(partial)
  expect(() => unpackMask(bytes.slice(0, -1), partial.id)).toThrow()
  const v = migrateMask({ ...mask, enabled: undefined, linked: undefined })
  expect(v).toMatchObject({ enabled: true, linked: false })
  expect(v.pixels).toBe(partial)
  expect(migrateMask(v)).toBe(v)
  expect(() => build({ width: 10000, height: 10000 })).toThrow()
})
