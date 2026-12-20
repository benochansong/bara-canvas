import { describe, expect, it } from 'vitest'
import { layerDefaults } from '../core/layer/model'
import {
  baseline,
  dependencies,
  filtersSchema,
  newFilter,
  filterTypes,
  packInstance,
  wireSmart,
  type Asset,
  type SmartLayer,
} from '../engines/smart/model'
import { applyFilters } from '../engines/smart/filters'
import { compare } from '../engines/smart/links'
import {
  corners,
  reference,
  decompose,
  transformed,
  scale,
  rotate,
} from '../engines/transform/matrix'
import { replaceFrame, resetFrame } from '../engines/smart/resources'
const id = () => crypto.randomUUID()
const asset: Asset = {
  id: id(),
  name: 'Shape',
  version: 1,
  revision: 1,
  kind: 'embedded',
  content: new Blob(['a']),
  format: 'PNG',
  original: false,
  filename: 'Shape.png',
  edited: false,
  width: 80,
  height: 40,
  modified: 4,
  bytes: 1,
  updated: 4,
  children: [],
  depth: 1,
}
const base = layerDefaults('Instance', 80, 40)
const l: SmartLayer = {
  ...base,
  type: 'image',
  resourceId: id(),
  smart: {
    asset,
    baseline: baseline({ ...base, type: 'image', resourceId: id() }),
    policy: 'fit',
    filters: [],
  },
}
describe('Smart sources and instances', () => {
  it('serializes stable metadata without inline binaries', () => {
    const packed = packInstance(l.smart)
    expect(packed.asset).not.toHaveProperty('content')
    expect(wireSmart.safeParse({ ...packed, asset: { ...packed.asset, version: 2 } }).success).toBe(
      false,
    )
    expect(() => packInstance({ ...l.smart, asset: { ...asset, original: true } })).toThrow()
  })
  it('rejects direct and transitive cycles', () => {
    expect(() => dependencies([asset], [asset.id])).toThrow('smartCycle')
    expect(() => dependencies([{ ...asset, children: ['parent'] }], ['parent', id()])).toThrow(
      'smartCycle',
    )
    expect(() => dependencies([], ['parent', 'parent'])).toThrow('smartCycle')
  })
  it('bounds depth and deduplicates descendants', () => {
    expect(dependencies([asset, asset], Array.from({ length: 15 }, id))).toEqual({
      children: [asset.id],
      depth: 2,
    })
    expect(() => dependencies([asset], Array.from({ length: 16 }, id))).toThrow('smartDepth')
  })
  it('distinguishes timestamp, file size and name', () => {
    for (const [name, size, date, status] of [
      ['Shape.png', 1, 4, 'AVAILABLE'],
      ['Shape.png', 2, 4, 'MODIFIED'],
      ['Shape.png', 1, 5, 'MODIFIED'],
      ['File.png', 1, 4, 'MODIFIED'],
    ] as const)
      expect(compare(asset, { name, size, lastModified: date } as File)).toBe(status)
  })
  it.each(['stretch', 'fit', 'actual', 'preserve', 'fill'] as const)(
    'replaces using %s',
    (policy) => {
      const out = replaceFrame(l, id(), asset, policy, 20, 20)
      const shape = decompose(corners(out))
      expect(shape.width).toBe(
        policy === 'fit' ? 40 : policy === 'actual' || policy === 'preserve' ? 20 : 80,
      )
      expect(shape.height).toBe(policy === 'actual' || policy === 'preserve' ? 20 : 40)
      if (policy !== 'preserve') expect(reference(corners(out))).toEqual({ x: 40, y: 20 })
      expect(out.id).toBe(l.id)
    },
  )
  it('keeps perspective corners after a proportional replacement', () => {
    const v = { ...l, projection: [0.003, 0.002] as [number, number] }
    const next = replaceFrame(v, id(), asset, 'fit', 160, 80)
    corners(v).forEach((p, i) => {
      expect(corners(next)[i]!.x).toBeCloseTo(p.x)
      expect(corners(next)[i]!.y).toBeCloseTo(p.y)
    })
  })
  it('distinguishes placement reset from restoring pixel dimensions', () => {
    const moved = transformed(transformed(l, scale(0.05)), rotate(22)) as SmartLayer
    expect(corners(resetFrame(moved, 'smartReset'))).toEqual(corners(l))
    expect(decompose(corners(resetFrame(moved, 'smartScale'))).width).toBeCloseTo(80)
    expect(decompose(corners(resetFrame(moved, 'smartRotation'))).rotation).toBeCloseTo(0)
    expect(decompose(corners(resetFrame(moved, 'smartSize'))).height).toBeCloseTo(40)
  })
  it.each(filterTypes)('applies %s without mutating input or disabled pixels', (type) => {
    const px = new Uint8ClampedArray([255, 127, 0, 255, 0, 0, 0, 0, 95, 90, 20, 255])
    const next = px.slice(),
      filter = newFilter(type)
    applyFilters(next, 3, [{ ...filter, enabled: false }])
    expect(next).toEqual(px)
    applyFilters(next, 3, [filter])
    expect(next).not.toEqual(px)
    expect(px[7]).toBe(0)
    if (type === 'gaussianBlur') {
      expect(next[7]).toBeGreaterThan(0)
      expect(next[4]).toBeGreaterThanOrEqual(95)
    }
    expect(filtersSchema.safeParse([filter, filter]).success).toBe(false)
  })
})
