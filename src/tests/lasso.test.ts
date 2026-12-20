import { describe, test, expect, vi } from 'vitest'
import { raster, same, solve, type Job } from '../engines/lasso/raster'
import { pathBudget, sanitize } from '../engines/lasso/persistence'
import { processPath, Sampler } from '../engines/lasso/sampling'
import { calculate, stop } from '../engines/lasso/worker'
import {
  History,
  valid,
  clean,
  box,
  hit,
  constrain,
  within,
  shift,
  segment,
  spliceEdge,
  node,
  velocity,
  reframePath,
  type Node,
  type SavedPath,
} from '../engines/lasso/path'
import { builtins, defaults, schema } from '../engines/lasso/settings'
import { build, combine, invert, at, full } from '../engines/selection/mask'
import { feather } from '../engines/selection/filters'
import { contours } from '../engines/selection/contours'
import { pt, translate } from '../engines/transform/matrix'
const s = { width: 517, height: 411 },
  rect = (x: number, y: number, w: number, h: number) => [
    point(x, y),
    point(x + w, y),
    point(x + w, y + h),
    point(x, y + h),
  ]
const point = (x: number, y: number) => node(pt(x, y))
const r = rect(100, 100, 200, 150)
const triangle = [point(0, 0), point(100, 0), point(0, 100)]
const mask = (p: Node[], aa = false, rule = defaults.rule) => raster(s, p, { aa, rule, radius: 0 })
const save: SavedPath = {
  id: crypto.randomUUID(),
  name: 'Test',
  version: 1,
  revision: 1,
  created: 10,
  closed: true,
  points: r,
  original: box(r),
  aa: false,
  rule: 'evenodd',
  radius: 0,
}
const job: Job = { ...s, points: r, settings: defaults, mode: 'replace' }
describe('Lasso geometry', () => {
  test('A · 200 × 150', () => {
    const a = mask(r)
    expect(a.sum).toBe(30000 * 255)
    expect(a.box).toEqual(box(r))
    expect(a.count).toBe(30000)
  })
  test('B · half open scan and analytic diagonal coverage', () => {
    const a = mask(triangle, true)
    expect(Math.abs(a.sum / 255 - 5000)).toBeLessThan(0.2)
    expect(at(a, 50, 49)).toBe(128)
    expect(mask(triangle).count).toBe(4950)
    expect(at(mask(triangle), 50, 49)).toBe(0)
    expect(same(a, mask([...triangle].reverse(), true))).toBeTruthy()
  })
  test('C · inner hole', () => {
    const a = combine(mask(rect(0, 0, 200, 200)), mask(rect(50, 50, 100, 100)), 'subtract')
    expect(a.sum).toBe(30000 * 255)
    expect(at(a, 51, 51)).toBe(0)
    expect(contours(a).length).toBeGreaterThanOrEqual(8)
  })
  test('D · closure threshold in CSS pixels', () => {
    expect(within(pt(0, 0), pt(2, 0), 4, 8)).toBe(true)
    expect(within(pt(0, 0), pt(2.01, 0), 4, 8)).toBe(false)
  })
  test('F · retain all anchors with processing disabled', () => {
    expect(processPath(r, defaults)).toBe(r)
    expect(processPath(r, { ...defaults, simplify: 10 })).toEqual(r)
  })
  test('G · exact double invert', () => {
    const m = mask(triangle, true)
    expect(same(m, invert(invert(m)))).toBe(true)
  })
  test('zero area, duplicates and invalid coordinates', () => {
    expect(clean([...r, r[3]!, r[0]!])).toEqual(r)
    for (const p of [
      [],
      r.slice(0, 2),
      [point(0, 0), point(1, 1), point(3, 3)],
      [...r, point(NaN, 5)],
      [...r, point(1, Infinity)],
    ])
      expect(() => mask(p)).toThrow('lpInvalid')
  })
  test('crossings with zero signed area are valid', () => {
    const bow = [point(0, 0), point(100, 100), point(0, 100), point(100, 0)]
    expect(valid(bow)).toBeTruthy()
    expect(Math.abs(mask(bow, true).sum / 255 - 5000)).toBeLessThan(0.4)
    expect(processPath(bow, { ...defaults, simplify: 1 })).toBe(bow)
  })
  test('winding and even-odd differ on repeated loops', () => {
    expect(mask([...r, ...r], true).count).toBe(0)
    expect(same(mask([...r, ...r], true, 'nonzero'), mask(r))).toBeTruthy()
    expect(() => solve({ ...job, points: [...r, ...r] })).toThrow('lpEmpty')
  })
  test('tile seam, clip, near vertical and near horizontal edges', () => {
    const a = mask(rect(-100, -10, 800, 500), true)
    expect(same(a, full(s))).toBe(true)
    const b = mask(rect(255.5, 255.5, 260, 140), true)
    expect([at(b, 255, 255), at(b, 256, 255), at(b, 256, 256), at(b, 512, 257)]).toEqual([
      64, 128, 255, 255,
    ])
    const c = mask([point(0, 0), point(515, 0.1), point(515.01, 400), point(0.1, 400)], true)
    expect(at(c, 256, 0)).toBeGreaterThan(200)
    expect(at(c, 0, 256)).toBeGreaterThan(200)
  })
  test('subpixel slivers and small triangles', () => {
    expect(mask(rect(2.3, 10, 0.2, 20), true).sum).toBe(51 * 20)
    expect(mask([point(3, 3), point(4, 3), point(3, 4)], true).sum).toBe(128)
  })
  test('feather only the new mask before combining', () => {
    const old = mask(rect(0, 0, 24, 24))
    const a = mask(r, true)
    expect(feather(a, 0)).toBe(a)
    for (const mode of ['replace', 'add', 'subtract', 'intersect'] as const) {
      const b = solve({ ...job, old, mode, settings: { ...defaults, radius: 3 } }).mask!
      expect(same(b, combine(old, feather(a, 3), mode))).toBe(true)
    }
    expect(solve({ ...job, old: a }).unchanged).toBeTruthy()
    expect(at(feather(a, 3), 100, 100)).toBeGreaterThan(0)
  })
  test('selection history ignores identity only when all bytes are identical', () => {
    expect(same(mask(r), mask(rect(101, 100, 200, 150)))).toBeFalsy()
    expect(same(build(s), mask(rect(-100, -100, 5, 5)))).toBeTruthy()
  })
})
describe('Lasso editing and sampling', () => {
  test('angle presets, custom step and scroll limits', () => {
    for (const a of [1, 5, 10, 15, 22.5, 30, 45, 60, 90, 7.5]) {
      const q = constrain(pt(0, 0), pt(4, 3), a)
      expect(Math.hypot(q.x, q.y)).toBeCloseTo(5)
      expect((Math.atan2(q.y, q.x) * 180) / Math.PI / a).toBeCloseTo(Math.round(36.87 / a))
    }
    expect([0, 16, 32, 90, 100].map((v) => velocity(v, 100, 32, 600))).toEqual([
      600, 150, 0, -283.59375, -600,
    ])
  })
  test('freehand off, smooth, pressure independent and terminal anchor', () => {
    const read = (x: number, time: number) => ({
      x,
      y: 0,
      time,
      pressure: 0.6,
      tiltX: 14,
      tiltY: 21,
      pointerType: 'pen',
    })
    const a = new Sampler(read(0, 0)),
      b = new Sampler(read(0, 0))
    expect(a.next(read(0, 2), defaults, 1)).toBeUndefined()
    expect(a.next(read(10, 10), { ...defaults, amount: 0 }, 1)!.x).toBe(10)
    expect(b.next(read(10, 10), { ...defaults, amount: 80 }, 1)!.x).toBeLessThan(10)
    expect(b.next(read(13, 11), defaults, 1, true)).toEqual({ ...point(13, 0), k: 'anchor' })
  })
  test('simplify freehand, preserve endpoints and corners', () => {
    const p = segment(r, 0, 'free')
    expect(p).toHaveLength(11)
    expect(processPath(p, { ...defaults, simplify: 0.2 })).toHaveLength(4)
    p[3]!.y = 90
    const smooth = processPath(p, { ...defaults, smooth: 70, corner: 85 })
    expect(smooth[3]!.y).toBeGreaterThan(90)
    expect(smooth[0]).toEqual(p[0])
    expect(smooth.at(-1)).toEqual(p.at(-1))
    expect(processPath(p, { ...defaults, simplify: 20, corner: 20 })).toContain(p[3])
  })
  test('point and segment selection, insertion, replacement, move', () => {
    expect(hit(r, pt(101, 102), 5).point).toBe(0)
    expect(hit(r, pt(150, 98), 3).edge).toBe(0)
    expect(shift(r, [0, 1], pt(0, 10)).map((p) => p.y)).toEqual([110, 110, 250, 250])
    expect(spliceEdge(r, 3, [point(100, 180)], 'line').at(-1)).toEqual(point(100, 180))
    expect(segment(r, 1, 'smooth')[4]!.x).toBeGreaterThan(300)
  })
  test('one local record per segment and close, reopen, branch', () => {
    const h = new History()
    h.push({ closed: false, points: r })
    h.push({ closed: true, points: r })
    h.travel()
    expect(h.value.closed).toBe(false)
    h.travel(true)
    expect(h.value.closed).toBe(true)
    h.travel()
    h.push({ closed: false, points: triangle })
    expect(h.after).toEqual([])
  })
  test('fifteen functional preset configurations', () => {
    expect(builtins).toHaveLength(15)
    expect(
      new Set(builtins.map((v) => JSON.stringify(schema.parse({ ...defaults, ...v })))).size,
    ).toBe(15)
  })
  test('isolate malformed saved paths, keep valid ones and reframe', () => {
    expect(
      sanitize([
        { ...save, closed: false },
        { ...save, version: 2 },
        { ...save, points: [...r, point(1e20, 1)] },
        { ...save, points: Array(pathBudget + 1) },
        save,
        save,
      ]),
    ).toEqual([save])
    expect(reframePath(save, translate(7, 3)).points[0]).toEqual(point(107, 103))
  })
  test('cancel late worker reply and fall back safely', async () => {
    const work = { ...job, width: 1200, height: 1000 }
    let send = () => {}
    class Fake {
      onmessage?: (e: unknown) => void
      terminate() {}
      postMessage(data: { id: number }) {
        send = () => this.onmessage?.({ data: { id: data.id, result: solve(job) } })
      }
    }
    vi.stubGlobal('Worker', Fake)
    try {
      const result = calculate(work)
      stop()
      send()
      expect(await result).toBeUndefined()
      vi.stubGlobal('Worker', undefined)
      expect((await calculate(work))?.mask?.sum).toBe(30000 * 255)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
