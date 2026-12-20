import { expect, it, describe } from 'vitest'
import { createDocument } from '../core/document/model'
import { layerDefaults, type Layer } from '../core/layer/model'
import { Command } from '../core/commands/layers'
import { begin, execute, travel } from '../core/history/timeline'
import {
  identity,
  pt,
  project,
  inverse,
  mul,
  rotate,
  scale,
  translate,
  shear,
  rect,
  corners,
  reference,
  transformed,
  around,
  homography,
  manipulate,
  normalized,
  matrix,
  decompose,
  mapQuad,
  type Quad,
} from '../engines/transform/matrix'
import {
  targets,
  applyMatrix,
  snap,
  snapTargets,
  hits,
  arrange,
  alignments,
} from '../engines/transform/selection'
const document = () =>
  createDocument({ name: 'test', width: 1000, height: 700, color: '', background: 'transparent' })
const image = (x = 0, y = 0, w = 80): Layer => ({
  ...layerDefaults('test', w, 50),
  x,
  y,
  type: 'image',
  resourceId: crypto.randomUUID(),
})
const state = (...layers: Layer[]) =>
  begin({ ...document(), layers, activeLayerId: layers.at(-1)!.id })
const close = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  expect(a.x).toBeCloseTo(b.x, 7)
  expect(a.y).toBeCloseTo(b.y, 7)
}
describe('document transforms', () => {
  it('B · position, history, resource identity', () => {
    const l = image(100, 200),
      t = state(l),
      next = execute(t, new Command('moveLayer', t, applyMatrix(t, translate(50, -30))))
    expect(next.doc.layers[0]).toMatchObject({ x: 150, y: 170, resourceId: l.resourceId })
    const restored = travel(next, 'undo')
    expect(restored.doc.layers[0]).toBe(l)
    expect(travel(restored, 'redo').doc.layers).toBe(next.doc.layers)
  })
  it('C · immutable pivot, four turns and double flips', () => {
    const l = image(10, 23),
      p = pt(-8, 14)
    for (const op of [rotate(90), scale(-1, 1), scale(1, -1)]) {
      let n = l
      for (let i = 0; i < 4; i++) {
        const m = around(p, op)
        n = transformed(n, m)
        close(project(m, p), p)
      }
      expect(matrix(n)).toEqual(matrix(l))
    }
  })
  it('composition, shear, decomposition, inversion', () => {
    const m = mul(translate(-300, 27), mul(rotate(61), mul(shear(0.4, 0), scale(2, 3))))
    const p = pt(120, -7)
    close(project(inverse(m), project(m, p)), p)
    expect(decompose(corners(transformed(image(), m))).rotation).toBeCloseTo(61)
    expect(matrix(image())).toEqual(identity)
  })
  it('D · opposite anchor on rotated and unrotated layers, center scale and edge skew', () => {
    for (const a of [0, 38]) {
      const q = corners(transformed(image(), rotate(a))),
        dest = pt(100, 131)
      for (const op of ['scale', 'skew'] as const) {
        const m = manipulate(q, 8, dest, op, false)
        close(project(m, q[0]), q[0])
        if (op === 'scale') close(project(m, q[2]), dest)
      }
      const c = reference(q)
      const m = manipulate(q, 8, dest, 'scale', true, c)
      close(project(m, c), c)
      const d = decompose(mapQuad(m, q))
      expect(d.width / d.height).toBeCloseTo(80 / 50)
    }
  })
  it('E · nested mixed selection is transformed once, parent locks apply to leaves', () => {
    const outer: Layer = { ...layerDefaults('outer', 200, 200), type: 'group', resourceId: null }
    const group = { ...outer, id: crypto.randomUUID(), parentId: outer.id }
    const l = { ...image(), parentId: group.id }
    const t = state(l, group, outer)
    t.selected = [outer.id, group.id, l.id]
    const moved = applyMatrix(t, mul(rotate(90), scale(2)))
    expect(moved.doc.layers[0]!.transform).toEqual([0, 2, -2, 0, 0, 0])
    const child = applyMatrix({ ...moved, selected: [l.id] }, translate(100, 0))
    expect(child.doc.layers[0]!.x).toBe(100)
    expect(hits(t.doc.layers, pt(2, 2), 1, true, () => 255)).toEqual([outer])
    outer.positionLock = true
    expect(() => applyMatrix(t, identity)).toThrow()
  })
  it('F · distortion, perspective, collinearity, no crossed edges', () => {
    const q = rect(image()),
      to: Quad = [pt(0, 0), pt(120, 9), pt(94, 73), pt(-10, 65)]
    const m = homography(q, to)
    q.forEach((p, i) => close(project(m, p), to[i]!))
    const [a, b, c] = [1, 2, 3].map((x) => project(m, pt(x * 10, 12))) as [
      (typeof q)[0],
      (typeof q)[0],
      (typeof q)[0],
    ]
    expect((a.y - b.y) * (b.x - c.x)).toBeCloseTo((a.x - b.x) * (b.y - c.y))
    expect(() => homography(q, [to[0], to[2], to[1], to[3]])).toThrow()
    for (const k of ['perspective', 'distort'] as const) {
      const z = mapQuad(manipulate(q, 0, pt(6, 0), k, false), q)
      expect(z[1].x).toBeCloseTo(k === 'perspective' ? 74 : 80)
    }
  })
  it('rejects invalid values, poles, zero scale', () => {
    for (const m of [scale(0), scale(NaN), translate(Infinity, 0), scale(20000)])
      expect(() => normalized(m, image())).toThrow()
    expect(() => normalized([1, 0, 0, 0, 1, 0, -1, 0, 1], image())).toThrow()
  })
  it('inverse alpha hit, transparent pass-through, hidden exclusion', () => {
    const l = image()
    for (const m of [
      identity,
      rotate(40),
      scale(-1, 1),
      shear(0.2, 0),
      homography(rect(l), [pt(0, 0), pt(100, 2), pt(70, 45), pt(-8, 31)]),
    ]) {
      const top = transformed(image(), m),
        p = project(m, pt(9, 10))
      expect(
        hits([top], p, 4, false, (_, point) => {
          close(point, pt(9, 10))
          return 5
        }),
      ).toEqual([top])
      expect(hits([top], p, 4, false, () => 3)).toEqual([])
      expect(hits([{ ...top, visible: false }], p, 1, false, () => 255)).toEqual([])
    }
    expect(hits([l, image()], pt(2, 3), 1, false, (v) => (v === l ? 10 : 0))).toEqual([l])
  })
  it('snap thresholds in screen pixels, own layers excluded', () => {
    const a = image(111),
      b = image(77)
    const t = state(a, b),
      c = snapTargets(t)
    expect(c.x).not.toContain(77)
    for (const v of [0, 111, 151, 191, 500, 1000]) {
      const box = { x: v + 2, y: 3, width: 0, height: 0 }
      expect(snap(box, c, 2).delta.x).toBe(-2)
      expect(snap(box, c, 4).delta.x).toBe(0)
    }
  })
  it('all alignments and spacing, unequal widths and key layer', () => {
    const t = state(image(0, 20, 10), image(25, 60, 20), image(110, 89, 40))
    t.selected = t.doc.layers.map((l) => l.id)
    for (const op of alignments)
      expect(targets(arrange(t, op, 'keyLayer').state).leaves.at(-1)!.x).toBe(110)
    expect(arrange(t, 'gapX', 'selectionArea').state.doc.layers[1]!.x).toBe(50)
    expect(arrange(t, 'gapX', 'selectionArea', 15).state.doc.layers[1]!.x).toBe(25)
    for (const l of arrange(t, 'alignBoth', 'documentArea').state.doc.layers)
      close(reference(corners(l)), pt(500, 350))
  })
})
