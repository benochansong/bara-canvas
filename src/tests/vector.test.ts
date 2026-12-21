import { test, expect } from 'vitest'
import { begin } from '../core/history/timeline'
import { createDocument } from '../core/document/model'
import { applyMatrix } from '../engines/transform/selection'
import { toggleLink, world } from '../engines/vector/model'
import { project } from '../engines/transform/matrix'
import { keyFor, verifyKeys, reserved } from '../workspace/layout/shortcuts'
import { pt, identity, translate, scale, mul, around, rotate } from '../engines/transform/matrix'
import {
  anchor,
  component,
  path,
  shape,
  mapPath,
  copyPath,
  createVector,
  vectorSchema,
  validateVectors,
  pathSchema,
  type Part,
  type Path,
} from '../engines/vector/model'
import {
  evaluate,
  split,
  extent,
  tangent,
  arcLength,
  curvature,
  nearest,
  handle,
  remove,
  reverse,
  insert,
  pieces,
  auto,
  convert,
  type Cubic,
} from '../engines/vector/bezier'
import { merge, trace, traceDefaults } from '../engines/vector/contours'
import { hit } from '../engines/vector/hit'
import { combinedAlpha, scan, selection, raster, pointWeight } from '../engines/vector/raster'
import { at } from '../engines/selection/mask'
import { layerDefaults } from '../core/layer/model'

const c: Cubic = [pt(0, 0), pt(0, 8), pt(8, 8), pt(8, 0)]
const curve = component([
  { ...anchor(c[0]), out: c[1] },
  { ...anchor(c[3]), in: c[2] },
])
const rect = (x = 0, y = 0, width = 8, height = 8, op: Part['op'] = 'wind') =>
  shape({ x, y, width, height }, false, op)
const make = (...parts: Part[]) => path('Path', parts)
const size = { width: 12, height: 12 }
const raw = (p: Path) => scan(p, identity, 12, 12)
const src = { ...layerDefaults('Object', 12, 12), type: 'raster' as const, resourceId: null }
const v = createVector(src, make(rect()))
test.each([
  [0, 0, 0],
  [0.5, 4, 6],
  [1, 8, 0],
])('cubic at %f is exact', (t, x, y) => expect(evaluate(c, t!)).toEqual(pt(x!, y!)))
test('de Casteljau shares one point and exact controls', () => {
  const [a, b] = split(c, 0.5)
  expect(a).toEqual([pt(0, 0), pt(0, 4), pt(2, 6), pt(4, 6)])
  expect(a[3]).toEqual(b[0])
})
test.each([0.01, 0.33, 0.5, 0.95])('shape invariant for split at %f', (t) => {
  const [a, b] = split(c, t)
  for (let i = 0; i <= 100; i++) {
    const k = i / 100,
      d = k < t ? evaluate(a, k / t) : evaluate(b, (k - t) / (1 - t))
    expect(Math.hypot(d.x - evaluate(c, k).x, d.y - evaluate(c, k).y)).toBeLessThan(1e-10)
  }
})
test('tangent, curvature and integrated length', () => {
  expect(tangent(c, 0.5)).toEqual(pt(12, 0))
  expect(curvature(c, 0.5)).toBeCloseTo(-1 / 3, 9)
  expect(Math.abs(arcLength(c, 0.001) - 16)).toBeLessThan(0.002)
})
test('extrema exclude control hull excess', () =>
  expect(extent(c)).toEqual({ x: 0, y: 0, width: 8, height: 6 }))
test('nearest point refines a non-sampled parameter', () => {
  const v = nearest(c, evaluate(c, 0.371))
  expect(v.d).toBeLessThan(1e-7)
  expect(v.t).toBeCloseTo(0.371, 7)
})
test('insert and remove preserve curve and initial references', () => {
  const p = insert(curve, 0, 0.3)
  expect(p.anchors).toHaveLength(3)
  expect(curve.anchors).toHaveLength(2)
  expect(p.anchors[1]?.kind).toBe('smooth')
  const q = remove(p, new Set([p.anchors[1]!.id]), true)
  pieces(q)[0]!.forEach((a, i) => {
    expect(a.x).toBeCloseTo(c[i]!.x, 10)
    expect(a.y).toBeCloseTo(c[i]!.y, 10)
  })
  expect(insert(curve, 0, 0)).toBe(curve)
})
test.each([
  ['corner', -4, 0],
  ['smooth', 0, -4],
  ['symmetric', 0, -2],
] as const)('%s control relation', (k, x, y) => {
  const a = { ...anchor(pt(0, 0), k), in: pt(-4, 0) }
  expect(handle(a, 'out', pt(0, 2)).in).toEqual(pt(x, y))
  expect(handle(a, 'out', pt(0, 2), true).in).toEqual(a.in)
  expect(convert(a, 'corner').in).toBeNull()
})
test('zero tangents, repeated anchors and tiny curves stay finite', () => {
  const p = pt(1, 1),
    a = handle(anchor(p, 'smooth'), 'in', p)
  expect(curvature([p, p, p, p], 0.5)).toBe(0)
  expect(nearest([p, p, p, pt(1 + 1e-10, 1)], p).d).toBe(0)
  expect(pathSchema.safeParse(make(auto(component([a, a, anchor(p)], true)))).success).toBe(true)
  expect(raw(make(component([a, a, a], true))).some(Boolean)).toBe(false)
})
test('open one or two point contours have no fill or implicit closing side', () => {
  const a = component([anchor(pt(2, 2))])
  expect(raw(make(a, curve)).some(Boolean)).toBe(false)
  expect(pieces(a)).toHaveLength(0)
  expect(pathSchema.safeParse(make({ ...curve, closed: true })).success).toBe(false)
  const closed = rect()
  expect(pieces(closed)).toHaveLength(4)
  expect(remove(closed, new Set(closed.anchors.slice(0, 2).map((a) => a.id))).closed).toBe(false)
})
test('reversal swaps controls and is involutive', () => {
  expect(reverse(curve).anchors[0]!.out).toEqual(c[2])
  expect(reverse(reverse(curve))).toEqual(curve)
})
test('nonzero, reversed holes and evenodd differ on nested contours', () => {
  const p = make(rect(), rect(2, 2, 4, 4))
  expect(raw(p)[39]).toBe(255)
  expect(raw({ ...p, rule: 'evenodd' })[39]).toBe(0)
  expect(raw(make(rect(), reverse(rect(2, 2, 4, 4))))[39]).toBe(0)
})
test.each([
  ['add', 255, 255, 255],
  ['subtract', 255, 0, 0],
  ['intersect', 0, 255, 0],
  ['exclude', 255, 0, 255],
] as const)('region %s and permanent geometry agree', (op, a, b, d) => {
  const p = make(rect(), rect(4, 0, 8, 8, op)),
    r = raw(p)
  expect([r[2], r[6], r[10]]).toEqual([a, b, d])
  expect(raw(merge(p))).toEqual(r)
})
test('coincident and adjacent rectangles can merge without doubled boundaries', () => {
  for (const x of [0, 6]) {
    const p = make(rect(0, 0, 6), rect(x, 0, 6, 8, 'add'))
    expect(raw(merge(p))).toEqual(raw(p))
  }
})
test('ambiguous point contact, empty intersection and open merges reject atomically', () => {
  for (const p of [
    make(rect(), rect(8, 8)),
    make(rect(), rect(9, 9, 2, 2, 'intersect')),
    make(rect(), curve),
  ]) {
    const before = structuredClone(p)
    expect(() => merge(p)).toThrow('vxUnsupported')
    expect(p).toEqual(before)
  }
})
test('self crossing bow tie fills only its two lobes', () => {
  const r = raw(
    make(
      component(
        [pt(0, 0), pt(8, 8), pt(0, 8), pt(8, 0)].map((p) => anchor(p)),
        true,
      ),
    ),
  )
  expect(r[3]).toBe(255)
  expect(r[36]).toBe(0)
  expect(r[87]).toBe(255)
})
test('negative and far away geometry is clipped', () => {
  expect(raw(make(rect(-5, -5, 6, 6), rect(9e7, 9e7))).filter(Boolean)).toHaveLength(1)
})
test('screen scaled hit priority and transformed handles', () => {
  const p = mapPath(make(curve), mul(translate(10, 20), scale(2, 2))),
    a = p.parts[0]!.anchors[0]!
  expect(a.out).toEqual(pt(10, 36))
  expect(hit(p, pt(10, 36), 4, [a.id])?.handle).toBe('out')
  expect(hit(p, pt(10, 20), 4)?.anchor).toBe(a.id)
  expect(hit(p, pt(18, 32), 4)?.t).toBeCloseTo(0.5, 7)
  expect(hit(p, pt(18, 34), 4)).toBeUndefined()
  expect(hit(make(rect()), pt(4, 4), 8, [], true)?.inside).toBe(true)
})
test('multi-hole selection traces to an editable path with area conserved', () => {
  const p = make(rect(0, 0, 12, 12), reverse(rect(2, 2, 3, 3)), reverse(rect(7, 7, 3, 3))),
    m = raster(p, identity, size)
  expect(m.count).toBe(126)
  const r = trace(m, traceDefaults, 'trace')
  expect(r.path.parts).toHaveLength(3)
  expect(r.error).toBeLessThan(1e-9)
  expect(raw(r.path)).toEqual(raw(p))
  expect(trace(m, { ...traceDefaults, holes: false }, 'solid').path.parts).toHaveLength(1)
})
test('AA integrates fractional width and no AA samples only the center', () => {
  const p = make(rect(0.75, 0))
  expect(raw(p)[0]).toBe(64)
  expect(scan(p, identity, 12, 12, false)[0]).toBe(0)
})
test('curved coverage matches across translated tile seams', () => {
  const p = make(shape({ x: 1.375, y: 0.02, width: 516, height: 15 }, true))
  const full = scan(p, identity, 520, 16),
    left = scan(p, identity, 256, 16),
    right = scan(p, translate(-256, 0), 264, 16)
  for (let y = 0; y < 16; y++) {
    expect(full.slice(y * 520, (y + 1) * 520)).toEqual(
      Uint8Array.from([
        ...left.slice(y * 256, y * 256 + 256),
        ...right.slice(y * 264, y * 264 + 264),
      ]),
    )
  }
})
test('initial vector state, independent IDs and deep controls', () => {
  expect(v).toMatchObject({ density: 1, feather: 0, inverted: false, linked: true, enabled: true })
  const p = make(curve),
    q = copyPath(p)
  expect(q.id).not.toBe(p.id)
  expect(q.parts[0]!.anchors[0]!.out).not.toBe(p.parts[0]!.anchors[0]!.out)
})
test.each([
  [false, false, 1, 255, 255],
  [true, false, 1, 255, 0],
  [true, true, 1, 0, 255],
  [true, true, 0.5, 128, 255],
  [true, true, 0, 255, 255],
] as const)('enabled %s inverse %s density %s', (enabled, inverted, density, a, b) => {
  const vm = { ...v, enabled, inverted, density },
    m = selection(vm, identity, size, true)
  expect(at(m, 1, 1)).toBe(a)
  expect(at(m, 10, 10)).toBe(b)
  expect(Math.round(255 * pointWeight({ ...src, vectorMask: vm }, pt(1, 1)))).toBe(a)
  expect(at(selection(vm, identity, size, false), 1, 1)).toBe(255)
})
test('feather disperses while raw path and dual mask product stay intact', () => {
  const m = selection({ ...v, feather: 2 }, identity, size, true)
  expect(at(m, 8, 4)).toBeGreaterThan(0)
  expect(at(m, 7, 4)).toBeLessThan(255)
  expect(combinedAlpha(200, 0.5, 0.25)).toBe(25)
  expect(v.feather).toBe(0)
})
test('reject duplicate IDs, singular transforms, horizon crossings and malformed ranges', () => {
  const f = (p: Path) => validateVectors([{ ...src, vectorMask: v }], { version: 1, saved: [p] })
  expect(() => f(v.path)).toThrow()
  expect(() => f(copyPath(v.path))).not.toThrow()
  expect(() =>
    validateVectors([{ ...src, vectorMask: { ...v, transform: [1, 0, 0, 0, 1, 0, 1, 0, -3] } }]),
  ).toThrow()
  for (const patch of [
    { density: 1.1 },
    { feather: -1 },
    { transform: Array(9).fill(0) },
    { version: 22 },
    { extra: 1 },
  ]) {
    expect(vectorSchema.safeParse({ ...v, ...patch }).success).toBe(false)
  }
})
test('pre-vector custom keys keep priority and selection shortcut round-trips', () => {
  const defs = [
    { id: 'pen', key: 'pen', category: 'tools', defaultKey: 'P' },
    { id: 'undo', key: 'undo', category: 'edit', defaultKey: 'Ctrl+Z' },
    { id: 'vxSelect', key: 'vxSelect', category: 'tools', defaultKey: 'Ctrl+Enter' },
  ] as const
  const keys = verifyKeys({ undo: 'P' }, [...defs])
  expect(keyFor(defs[0], keys)).toBe('')
  expect(keyFor(defs[1], keys)).toBe('P')
  expect(keyFor(defs[2], keys)).toBe('Ctrl+Enter')
  expect(reserved('Enter')).toBe(true)
})
test('45 degree rectangle preserves integrated area within one pixel', () => {
  const r = scan(make(rect(25, 25, 50, 50)), around(pt(50, 50), rotate(45)), 100, 100)
  expect(Math.abs(2500 - r.reduce((n, v) => n + v, 0) / 255)).toBeLessThan(1)
  expect(r.filter((v) => v > 0 && v < 255).length).toBeGreaterThan(100)
})
test('small circular cutout and thin curved band have fractional pixels', () => {
  const disk = (r: number) => shape({ x: 6 - r, y: 6 - r, width: 2 * r, height: 2 * r }, true)
  const band = raw(make(disk(5), reverse(disk(4.5))))
  expect(band.some((v) => v > 0 && v < 255)).toBe(true)
  expect(band[78]).toBe(0)
  const hole = raw(make(rect(0, 0, 12, 12), reverse(disk(0.75))))
  expect(hole[78]).toBeLessThan(230)
  expect(hole[78]).toBeGreaterThan(0)
})
test.each([true, false])(
  'nested mixed selection maps linked masks once, child linked %s',
  (linked) => {
    const outer = { ...layerDefaults('Outer', 80, 80), type: 'group' as const, resourceId: null }
    const parent = { ...outer, id: crypto.randomUUID(), parentId: outer.id }
    const child = { ...src, resourceId: crypto.randomUUID(), parentId: parent.id, x: 8, y: 3 }
    const original = createVector(child, make(rect()))
    const layers = [
      { ...child, vectorMask: linked ? original : toggleLink(child, original) },
      { ...parent, vectorMask: createVector(parent, make(rect())) },
      { ...outer, vectorMask: createVector(outer, make(rect())) },
    ]
    const t = begin({
      ...createDocument({
        name: 'Groups',
        width: 80,
        height: 80,
        background: 'transparent',
        color: '',
      }),
      layers,
      activeLayerId: outer.id,
    })
    t.selected = layers.map((a) => a.id)
    const mat = mul(translate(30, 5), mul(rotate(90), scale(-1, 2)))
    const after = applyMatrix(t, mat)
    for (const l of after.doc.layers) {
      const pos = project(world(l, l.vectorMask!), pt(1, 2))
      const target = l.id === child.id && !linked ? pt(1, 2) : project(mat, pt(1, 2))
      expect(pos.x).toBeCloseTo(target.x, 8)
      expect(pos.y).toBeCloseTo(target.y, 8)
    }
  },
)
