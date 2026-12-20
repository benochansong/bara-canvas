import { it, expect } from 'vitest'
import { createDocument } from '../core/document/model'
import { layerDefaults, type Layer } from '../core/layer/model'
import { Command, type EditState } from '../core/commands/layers'
import {
  pt,
  rect,
  transformed,
  rotate,
  around,
  decompose,
  translate,
} from '../engines/transform/matrix'
import { alignments } from '../engines/transform/selection'
import { defaults, guide } from '../engines/precision/model'
import { initial } from '../engines/precision/snap'
import { gridPresets } from '../engines/precision/layouts'
import { dist } from '../engines/precision/math'
import { selection } from '../engines/clipboard/mask'
import {
  objects,
  middle,
  edge,
  features,
  alphaRect,
  layerBox,
  plain,
} from '../engines/alignment/bounds'
import {
  angleDelta,
  angleSnap,
  orbit,
  curve,
  distributePath,
  pathTable,
} from '../engines/alignment/path'
import { SpatialIndex, collisions, clearance, separates } from '../engines/alignment/spatial'
import { options, solve, type Options } from '../engines/alignment/solver'
import {
  registry,
  resolve,
  lattice,
  matchingAngle,
  distances,
  type Hold,
} from '../engines/alignment/snap'
import { standard, schema, presets } from '../engines/alignment/config'
import { makeStyle, makeFx } from '../engines/styles/model'
const doc = createDocument({
  name: 'Layout',
  width: 1000,
  height: 800,
  resolution: 300,
  color: '#000000',
  background: 'transparent',
})
const base = options(doc)
function item(x: number, y = 0, w = 100, h = 100): Layer {
  return { ...layerDefaults('a', w, h), x, y, type: 'image', resourceId: crypto.randomUUID() }
}
function scene(...layers: Layer[]): EditState {
  const selected = layers.map((v) => v.id)
  return {
    doc: { ...doc, activeLayerId: selected.at(-1)!, layers: [doc.layers[0]!, ...layers] },
    selected,
  }
}
const read = (s: EditState) => objects(s).items.map((i) => i.box)
it('transparent padding with alpha threshold and fully transparent input', () => {
  const b = alphaRect(
    1000,
    1000,
    (x, y) => (x >= 300 && y >= 300 && x < 700 && y < 700 ? 255 : 1),
    2,
  )
  expect(b).toEqual({ x: 300, y: 300, width: 400, height: 400 })
  expect(alphaRect(20, 20, () => 0, 1).width).toBe(0)
})
it('transform, stroke and shadow bounds can differ', () => {
  const l = { ...item(0), style: makeStyle(makeFx('stroke'), makeFx('dropShadow')) }
  expect(layerBox(l, plain)?.width).toBe(100)
  expect(layerBox(l, { ...plain, stroke: true })?.width).toBeGreaterThan(100)
  expect(layerBox(l, { ...plain, effects: true })?.width).toBeGreaterThan(
    layerBox(l, { ...plain, stroke: true })!.width,
  )
  expect(layerBox(transformed(l, rotate(45)), plain)!.width).toBeCloseTo(Math.sqrt(2) * 100, 8)
})
it.each(alignments.slice(0, 7))('align %s to document', (op) => {
  const v = scene(item(15.7, 25, 200, 100))
  const i = alignments.indexOf(op),
    out = solve(v, op, base)
  const b = features(out.items[0]!.box)
  if (i < 3) expect(b.left).toBe([0, 400, 800][i])
  else if (i < 6) expect(b.top).toBe([0, 350, 700][i - 3])
  else
    expect(b).toMatchObject({
      left: 400,
      right: 600,
      top: 350,
      bottom: 450,
      center: { x: 500, y: 400 },
    })
  expect(v.doc.layers[1]!.x).toBe(15.7)
})
it('selection bounds, selection area, custom and guide references', () => {
  const v = scene(item(-40), item(300))
  expect(solve(v, 'alignLeft', base).items[1]!.box.x).toBe(-40)
  expect(
    solve(
      { ...v, selectionMask: { ...selection(100, 80), transform: translate(400, 300) } },
      'alignLeft',
      { ...base, ref: 'precSelection' },
    ).items[0]!.box.x,
  ).toBe(400)
  expect(
    solve(v, 'alignTop', { ...base, ref: 'alCustom', custom: { ...base.custom, y: 17.4 } })
      .items[1]!.box.y,
  ).toBeCloseTo(17.4)
  v.doc.precision = { ...defaults(doc), guides: [guide(14, 0, 90)] }
  expect(solve(v, 'alignLeft', { ...base, ref: 'guideManager' }).items[0]!.box.x).toBe(14)
})
it('key is fixed even when locked, an unrelated lock blocks the batch', () => {
  const a = { ...item(101), locked: true },
    s = scene(a, item(220), item(450), item(580))
  const q = solve(s, 'alignLeft', { ...base, key: a.id })
  expect(q.after.doc.layers[1]).toBe(a)
  expect(q.items.every((i) => i.box.x === 101)).toBe(true)
  expect(() => solve(s, 'alignRight', { ...base, ref: 'documentArea' })).toThrow('lockedTransform')
})
it('parent selection dominates selected child, rotated child moves once and auto flow respects padding', () => {
  const g: Layer = { ...layerDefaults('group', 1, 1), type: 'group', resourceId: null }
  const a = { ...transformed(item(45), rotate(15)), parentId: g.id },
    b = { ...item(160, 50, 75, 50), parentId: g.id }
  const s = scene(a, b, g)
  expect(objects(s).items).toHaveLength(1)
  const m = solve(s, 'alMove', { ...base, position: pt(3.5, 2) })
  expect(m.after.doc.layers[1]!.x - a.x).toBeCloseTo(3.5, 8)
  const auto = solve(s, 'alAuto', { ...base, flow: { ...base.flow, align: 'center', gap: 20 } })
  expect(auto.items).toHaveLength(2)
  expect(clearance(auto.items[0]!.box, auto.items[1]!.box, 'x')).toBeCloseTo(20, 8)
  expect(auto.content!.width).toBeCloseTo(auto.items[0]!.box.width + 75 + 20 + 32, 8)
  const child = solve({ ...s, selected: [b.id] }, 'alignLeft', { ...base, ref: 'alParent' })
  expect(child.items[0]!.box.x).toBeCloseTo(objects(s).items[0]!.box.x, 8)
})
it('linked leaves move once and one command restores all transforms', () => {
  const s = scene(item(10), item(50), item(200))
  s.doc.links = [
    {
      id: crypto.randomUUID(),
      type: 'motion',
      policy: 'transform',
      ids: s.selected.slice(0, 2),
      reference: s.selected[0]!,
      name: 'Pair',
      enabled: true,
      createdAt: 1,
      modifiedAt: 1,
      revision: 1,
    },
  ]
  const a = solve(s, 'alMove', { ...base, position: pt(4, 3) })
  expect(a.items).toHaveLength(2)
  const cmd = new Command(a.type, s, a.after),
    v = cmd.execute(s)
  expect(v.doc.layers.map((l) => l.x)).toEqual([0, 14, 54, 204])
  expect(cmd.undo(v).doc.layers).toBe(s.doc.layers)
  expect(cmd.redo(s).doc.links).toBe(s.doc.links)
})
it.each(alignments.slice(7, 13))('ordered distribution %s', (op) => {
  const q = scene(...[270, 40, 0, 300].map((n) => item(n - 5, n - 5, 10, 10)))
  const k = alignments.indexOf(op) < 10 ? 'x' : 'y'
  const result = solve(q, op, base)
  expect(result.items.map((i) => middle(i.box)[k])).toEqual([200, 100, 0, 300])
})
it.each([0, 1])('actual outer gaps %s', (i) => {
  const q = i
    ? scene(item(0), item(20), item(55), item(600))
    : scene(item(0), item(40, 0, 200), item(300, 0, 50), item(650, 0, 150))
  const b = read(solve(q, 'gapX', base).after)
  for (let j = 1; j < 4; j++) expect(clearance(b[j - 1]!, b[j]!, 'x')).toBe(100)
})
it('negative gaps, vertical gaps, key expansion and clearance', () => {
  const s = scene(item(0, 0), item(200, 220), item(420, 450))
  const out = solve(s, 'gapY', { ...base, gap: -8, key: s.selected[1] })
  expect(out.negative).toBe(true)
  expect(out.items[1]!.box.y).toBe(220)
  expect(out.items[0]!.box.y).toBe(128)
  expect(solve(s, 'gapY', { ...base, gap: 24 }).items[2]!.box.y).toBe(248)
  expect(collisions(objects(s).items, 170).count).toBe(1)
})
it('match width, height, size, rotation, transform and aspect', () => {
  for (const match of [
    'alWidth',
    'alHeight',
    'alSize',
    'alRotation',
    'alTransform',
    'alRatio',
  ] as Options['match'][]) {
    const a = transformed(item(0, 0, 200, 100), rotate(20)),
      s = scene(a, item(500, 400, 80, 35))
    const v = solve(s, 'alMatch', { ...base, match, key: a.id }),
      b = v.items[1]!,
      ref = v.items[0]!
    if (match === 'alWidth' || match === 'alSize') expect(b.box.width).toBeCloseTo(ref.box.width, 7)
    if (match === 'alHeight' || match === 'alSize')
      expect(b.box.height).toBeCloseTo(ref.box.height, 7)
    if (match === 'alRotation' || match === 'alTransform')
      expect(decompose(b.quad).rotation).toBeCloseTo(20, 7)
    if (match === 'alRatio')
      expect(b.box.width / b.box.height).toBeCloseTo(ref.box.width / ref.box.height, 7)
  }
})
it.each([12, 24])('radial and circular distribution %s', (n) => {
  const a = orbit(base.orbit, n)
  expect(a[1]!.degrees).toBe(360 / n)
  expect(new Set(a.map((i) => i.degrees)).size).toBe(n)
  expect(orbit({ ...base.orbit, distribution: 'arcLength' }, n)).toEqual(a)
  const q = solve(scene(...Array.from({ length: n }, (_, i) => item(i, 0, 20, 20))), 'alRadial', {
    ...base,
    orientation: 'tangent',
  })
  expect(q.after.doc.layers).toHaveLength(n + 1)
  expect(q.hits.count).toBe(0)
})
it('partial arc endpoints and circular angle wrapping', () => {
  expect(orbit({ ...base.orbit, end: 180 }, 4).map((v) => v.degrees)).toEqual([0, 60, 120, 180])
  expect(Math.abs(angleDelta(359, 1))).toBe(2)
  expect(angleSnap(46, 15)).toBe(45)
  expect(matchingAngle(359, [1])).toBe(361)
})
it('Bezier arc length table with nonuniform speed and closest point', () => {
  const table = curve({ ...base.path, points: [pt(0, 0), pt(1, 0), pt(2, 0), pt(100, 0)] })
  expect(table.total).toBeCloseTo(100)
  expect(table.sample(50).point.x).toBeCloseTo(50)
  expect(table.closest(pt(99, 3)).distance).toBeCloseTo(3)
  const values = distributePath(curve(base.path), 12, 0, 0, 0, 0, false)
  expect(values[0]!.point).toEqual(base.path.points[0])
  expect(dist(values.at(-1)!.point, base.path.points[3]!)).toBeLessThan(1e-7)
  expect(() => pathTable([pt(0, 0), pt(0, 0)])).toThrow()
})
it('closed paths do not repeat their starting point', () => {
  const t = curve({ ...base.path, kind: 'ellipse', radius: 100, ry: 100, tolerance: 0.001 })
  expect(t.total).toBeCloseTo(2 * Math.PI * 100, 2)
  const values = distributePath(t, 4, 0, 0, 0, 0, true)
  expect(values[0]!.point).not.toEqual(values[3]!.point)
})
it('index updates, removal, neighbor distances and rotated overlap', () => {
  const items = objects(scene(item(0), item(124), item(650))).items
  const a = items[0]!,
    b = items[1]!,
    index = new SpatialIndex(items)
  expect(index.axis('x', 0, 1)[0]?.target).toBe(a)
  expect(distances(a.box, [b], doc)[1]!.to.x).toBe(124)
  index.update(a.id, { ...a, box: { ...a.box, x: 800 } })
  expect(index.axis('x', 0, 1)).toHaveLength(0)
  expect(index.query(a.box)).toHaveLength(0)
  index.update(b.id)
  expect(index.query(b.box)).toHaveLength(0)
  expect(separates(a.quad, b.quad)).toBe(true)
  expect(separates(a.quad, rect(a.box, a.box))).toBe(false)
  expect(
    collisions(
      objects(scene(item(20), transformed(item(65), around(pt(100, 100), rotate(30))))).items,
      0,
      'quad',
    ).count,
  ).toBe(1)
})
const snap = {
  ...standard,
  grid: false,
  canvas: false,
  canvasCenter: false,
  spacing: false,
  corners: false,
  pivot: false,
  marks: false,
}
const moving = { x: 198, y: 208, width: 10, height: 10 }
it('independent axes and sticky release at nine CSS pixels', () => {
  const a = scene(item(100, 20), item(70, 165, 20, 100), item(700))
  a.selected = a.selected.slice(-1)
  const r = registry(a, snap, initial),
    hold: Hold = {}
  const fit = resolve(moving, r, 1, snap, hold)
  expect(fit.delta).toEqual(pt(2, 2))
  expect(fit.feedback.winners[0]?.box).not.toBe(fit.feedback.winners[1]?.box)
  const noY = { ...moving, y: 510, width: 0, height: 0 }
  expect(resolve({ ...noY, x: 192 }, r, 1, snap, hold).delta.x).toBe(8)
  expect(resolve({ ...noY, x: 191 }, r, 1, snap, hold).delta.x).toBe(0)
  expect(resolve({ ...noY, x: 198 }, r, 4, snap).delta.x).toBe(0)
  expect(resolve({ ...noY, x: 198.5 }, r, 4, snap).delta.x).toBe(1.5)
  expect(resolve({ ...noY, x: 194 }, r, 1, snap).delta.x).toBe(6)
})
it('coupled diagonal guide intersections, independent priorities, pixels and grid', () => {
  const a = scene(item(42))
  a.doc.precision = { ...defaults(doc), guides: [guide(100, 100, 45), guide(100, 100, 135)] }
  const r = registry(a, snap, initial),
    b = { x: 99, y: 99, width: 0, height: 0 }
  const h = resolve(b, r, 1, { ...snap, guidePriority: 10 })
  expect(h.feedback.winners[0]?.kind).toBe('intersection')
  const fx = resolve({ ...b, x: 20.3, y: 41.7 }, r, 1, { ...snap, guides: false, pixel: true })
  expect(fx.delta.x).toBeCloseTo(-0.3)
  expect(fx.delta.y).toBeCloseTo(0.3)
  const g = resolve({ ...b, x: 19, y: 19 }, r, 1, { ...snap, grid: true, guides: false })
  expect(g.delta).toEqual(pt(1, 1))
})
it('iso, polar ray, origin, ring and division point candidates', () => {
  const a = gridPresets(doc)[17]!.value
  expect(lattice(a.origin, doc, a).points).toEqual([a.origin])
  const q = lattice(pt(a.origin.x + a.x + 1, a.origin.y + 1), doc, a)
  expect(q.points.some((v) => dist(v, pt(a.origin.x + a.x, a.origin.y)) < 1e-8)).toBe(true)
  const iso = gridPresets(doc)[15]!.value
  expect(lattice(pt(0, 0), doc, iso).lines.length).toBe(3)
})
it('smart spacing matches previous 32px gap and has two labels', () => {
  const s = scene(item(10), item(142), item(600))
  s.selected = s.selected.slice(-1)
  const result = resolve({ ...moving, x: 273, y: 40 }, registry(s, snap, initial), 1, {
    ...snap,
    spacing: true,
  })
  expect(result.delta.x).toBe(1)
  expect(result.feedback.hints.slice(0, 2).map((v) => dist(v.from, v.to))).toEqual([32, 32])
})
it('snap presets have valid distinct settings', () => {
  expect(presets()).toHaveLength(10)
  for (const p of presets()) schema.parse(p.value)
  expect(schema.safeParse({ ...standard, release: 4 }).success).toBe(false)
  expect(edge(moving, 'x', 0.5)).toBe(203)
})
