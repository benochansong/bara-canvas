import { expect, it, afterEach } from 'vitest'
import { createDocument } from '../core/document/model'
import { layerDefaults, type Layer } from '../core/layer/model'
import {
  Chains,
  baseBelow,
  editClips,
  resolveStacks,
  setClip,
  siblingIndex,
  clipSelection,
} from '../core/layer/clipping'
import { plan } from '../core/layer/operations'
import { LayerTree, MAX_DEPTH } from '../core/layer/tree'
import { Dependencies } from '../core/layer/dependencies'
import { capabilities } from '../core/layer/registry'
import { interpolateGroup } from '../engines/render/groups'
import { coverageSource, stamp } from '../engines/render/clipping'
import { documentDamage } from '../engines/render/regions'
import { attached } from '../engines/clipboard/mask'
import { pixels, build } from '../engines/selection/mask'
import { createVector, path, shape } from '../engines/vector/model'
import { combinedAlpha } from '../engines/vector/raster'
import { makeFx, makeStyle } from '../engines/styles/model'
import {
  bounds,
  mapQuad,
  rect,
  rotate,
  scale,
  translate,
  mul,
  inverse,
  project,
  homography,
} from '../engines/transform/matrix'
import { placement } from '../engines/transform/clipped'
import { applyMatrix } from '../engines/transform/selection'
import { resources } from '../services/resources'
import { stackAction } from '../services/relationships'
import { useWorkspace, current } from '../stores/workspace'
import { requiredFeatures, restoreGroups } from '../engines/file/project/migration'
import { encode, decode } from '../engines/file/project/codec'
import { pack, unpack } from '../engines/file/project/compression'
import { json, checksums } from '../engines/file/project/validation'
import { centered } from '../engines/render/coordinates'

const size = { width: 40, height: 20 },
  box = { ...size, x: 10, y: 20 }
const layer = (name: string): Layer => ({
  ...layerDefaults(name, 40, 20),
  type: 'raster',
  resourceId: null,
})
const group = (): Layer => ({
  ...layerDefaults('Group', 40, 20),
  type: 'group',
  composition: 'passThrough',
  resourceId: null,
})
const doc = (layers: Layer[]) => ({
  ...createDocument({ ...size, name: 'Stack', background: 'transparent', color: '' }),
  layers,
  activeLayerId: layers.at(-1)!.id,
})
function stack() {
  const base = layer('base'),
    a = setClip(layer('a'), base.id),
    b = setClip(layer('b'), base.id),
    c = layer('c')
  const layers = [base, a, b, c],
    tree = new LayerTree(layers)
  return { base, a, b, c, tree, layers, d: doc(layers) }
}
const s = useWorkspace.getState(),
  tab = () => current(useWorkspace.getState())!
afterEach(() => {
  for (const t of useWorkspace.getState().tabs) s.close(t.doc.id)
})
it('01–04 · create, nearest base, release middle, release all and preserve originals', () => {
  const { base, a, b, c, tree } = stack()
  expect(baseBelow(tree, c)).toBe(base)
  const many = editClips(tree, [c.id], 'createClip')
  expect(new Chains(new LayerTree(many)).chain(a).map((l) => l.id)).toEqual([
    base.id,
    a.id,
    b.id,
    c.id,
  ])
  const next = editClips(new LayerTree(many), [b.id], 'releaseClip')
  expect(next[3]!.clip?.base).toBe(b.id)
  expect(editClips(new LayerTree(many), [a.id], 'releaseChain').every((l) => !l.clip)).toBe(true)
  expect(c.clip).toBeUndefined()
  expect(() => editClips(tree, [base.id], 'createClip')).toThrow('badClip')
  expect(() =>
    editClips(new LayerTree([base, { ...c, locked: true }]), [c.id], 'createClip'),
  ).toThrow('protectedLayer')
})
it.each([0, 64, 128, 191, 255])('05–14 · normalized alpha %i, no second mask or style', (a) => {
  const g = group()
  g.pasteMask = attached(g, build(size, a))
  g.vectorMask = createVector(g, path('shape', [shape(box)]))
  g.opacity = 0.25
  g.fillOpacity = 0.5
  g.style = makeStyle(makeFx('stroke'))
  const src = coverageSource(g)
  expect(src.style).toBeUndefined()
  expect(src.pasteMask).toBe(g.pasteMask)
  expect(src.vectorMask).toBe(g.vectorMask)
  expect([src.opacity, src.fillOpacity, src.composition]).toEqual([1, 1, 'isolated'])
  expect(combinedAlpha(a, 0.5, 0.5)).toBeCloseTo(Math.round(a * 0.25), 0)
})
it('15–16 · solo coverage leaves the hidden base untouched', () => {
  const { base, a, b } = stack()
  base.visible = false
  const tree = new LayerTree([base, a, b])
  expect(clipSelection(tree, [a.id], 'alphaPreview').layers[0]!.visible).toBe(true)
  expect(clipSelection(tree, [a.id], 'originalContent').layers).toHaveLength(1)
  expect(base.visible).toBe(false)
})
it('17–19 · content translation, scale and rotation never move the base', () => {
  const { base, a } = stack()
  a.resourceId = crypto.randomUUID()
  const out = applyMatrix(
    { doc: doc([base, a]), selected: [a.id] },
    mul(translate(4, 3), mul(scale(2), rotate(90))),
  )
  expect(out.doc.layers[0]).toBe(base)
  expect(out.doc.layers[1]!.clip).toBe(a.clip)
  expect(out.doc.layers[1]!.transform[1]).toBeCloseTo(2)
  expect(out.doc.layers[1]!.x).toBeCloseTo(4)
})
it('Fit, Fill, Center and original dimensions use the masked extent', () => {
  const q = rect({ width: 100, height: 10 }),
    original = layer('original')
  expect(bounds(mapQuad(placement(q, box, 'cxFit'), q))).toEqual({
    x: 10,
    y: 28,
    width: 40,
    height: 4,
  })
  expect(bounds(mapQuad(placement(q, box, 'cxFill'), q))).toEqual({
    x: -70,
    y: 20,
    width: 200,
    height: 20,
  })
  expect(bounds(mapQuad(placement(q, box, 'cxCenter'), q))).toEqual({
    x: -20,
    y: 25,
    width: 100,
    height: 10,
  })
  expect(bounds(mapQuad(placement(q, box, 'cxReset', original), q))).toEqual(box)
  const rotated = mapQuad(rotate(32), q)
  const toSource = inverse(homography(q, mapQuad(placement(rotated, box, 'cxFill'), rotated)))
  for (const p of rect(box, box)) {
    const v = project(toSource, p)
    expect(Math.abs(v.x - 50)).toBeLessThanOrEqual(50.00001)
    expect(Math.abs(v.y - 5)).toBeLessThanOrEqual(5.00001)
  }
})
it('20–21 · whole stack movement, internal drop, automatic attachment, explicit detach, retarget', () => {
  const { base, a, b, c, d } = stack()
  expect(plan(d, [base.id], { kind: 'moveUp' })!.after.layers).toEqual([c, base, a, b])
  expect(plan(d, [b.id], { kind: 'drop', target: a.id, where: 'below' })!.after.layers).toEqual([
    base,
    b,
    a,
    c,
  ])
  expect(
    plan(d, [c.id], { kind: 'drop', target: base.id, where: 'above' })!.after.layers[1]!.clip?.base,
  ).toBe(base.id)
  expect(
    plan(d, [a.id], { kind: 'drop', target: c.id, where: 'above', detach: true })!.after.layers.at(
      -1,
    )!.clip,
  ).toBeUndefined()
  expect(
    plan(d, [a.id], { kind: 'drop', target: c.id, where: 'above' })!.after.layers.at(-1)!.clip
      ?.base,
  ).toBe(c.id)
})
it('22–26,38,45 · independent pixels, masks, vectors, styles and one undo for the stack', () => {
  const { base, a, b } = stack()
  base.pasteMask = attached(
    base,
    pixels(size, { ...size, x: 0, y: 0 }, (x) => x * 5),
  )
  base.vectorMask = createVector(base, path('ring', [shape(box, true)]))
  base.style = makeStyle(makeFx('stroke'))
  s.add(doc([base, a, b]))
  const before = tab()
  stackAction(before, 'cxDuplicate')
  const copy = tab().doc.layers[3]!
  expect(copy.id).not.toBe(base.id)
  expect(copy.vectorMask!.id).not.toBe(base.vectorMask.id)
  expect(copy.vectorMask!.path.id).not.toBe(base.vectorMask.path.id)
  expect(copy.pasteMask!.id).not.toBe(base.pasteMask.id)
  expect(copy.pasteMask!.pixels!.tiles).not.toBe(base.pasteMask.pixels!.tiles)
  expect(copy.style!.effects[0]!.id).not.toBe(base.style.effects[0]!.id)
  expect(
    tab()
      .doc.layers.slice(4)
      .every((l) => l.clip?.base === copy.id),
  ).toBe(true)
  s.history('undo')
  expect(tab().doc.layers).toEqual(before.doc.layers)
  expect(tab().selected).toEqual(before.selected)
  s.history('redo')
  expect(tab().doc.layers[3]).toEqual(copy)
})
it.each([0, 0.25, 0.5, 0.75, 1])('27–31 · premultiplied backdrop interpolation %f', (t) => {
  const b = new Uint8ClampedArray([255, 0, 0, 64]),
    c = new Uint8ClampedArray([0, 0, 255, 192])
  interpolateGroup(b, c, t)
  const alpha = 64 * (1 - t) + 192 * t
  expect([...c]).toEqual([
    ...new Uint8ClampedArray([(255 * 64 * (1 - t)) / alpha, 0, (255 * 192 * t) / alpha, alpha]),
  ])
  interpolateGroup(b, c, 1, new Uint8ClampedArray(4))
  expect(c).toEqual(b)
  expect(combinedAlpha(combinedAlpha(255, 0.5, 0.5), 0.5, 1)).toBe(31.875)
})
it('32–35 · isolated/pass, nested groups, locked members and stable move/ungroup', () => {
  const { base, a, b, d } = stack()
  const g = group()
  const tree = new LayerTree([g])
  expect(capabilities(tree, g).opacity).toBe(true)
  expect(capabilities(tree, g).blendMode).toBe(false)
  const after = plan({ ...d, layers: [...d.layers, g] }, [base.id], {
    kind: 'drop',
    target: g.id,
    where: 'inside',
  })!.after
  expect(after.layers.filter((l) => l.parentId === g.id)).toHaveLength(3)
  const undo = plan({ ...d, ...after }, [g.id], { kind: 'ungroup' })!.after
  expect(undo.layers.at(-1)!.clip?.base).toBe(base.id)
  expect(() =>
    plan({ ...d, activeLayerId: base.id, layers: [base, { ...a, locked: true }, b] }, [base.id], {
      kind: 'front',
    }),
  ).toThrow('protectedLayer')
})
it('36–37 · never retarget orphaned or cyclic clips, guard excessive depth and duplicate ids', () => {
  const { base, a, b, c, d } = stack()
  const after = plan({ ...d, layers: [c, base, a, b] }, [base.id], { kind: 'deleteLayer' })!.after
  expect(after.layers.every((l) => !l.clip)).toBe(true)
  expect(plan(d, [a.id], { kind: 'deleteLayer' })!.after.layers[1]!.clip?.base).toBe(base.id)
  for (const layers of [[setClip(base, a.id), a], [setClip(base, base.id)], [a], [base, base]])
    expect(() => new Chains(new LayerTree(layers))).toThrow()
  const nested: Layer[] = []
  for (let i = 0; i <= MAX_DEPTH; i++)
    nested.unshift({ ...group(), parentId: nested[0]?.id ?? null })
  expect(() => new LayerTree(nested)).toThrow()
  expect(() => build({ width: 10000, height: 10000 }, 255)).toThrow('invalidSize')
})
it('39–40 · native round trip, strict writes and read-only repair of checksum-valid cycles', async () => {
  const { base, a } = stack()
  const g = group()
  g.width = g.height = 1
  g.opacity = 0.5
  g.pasteMask = attached(g, build(size, 128))
  base.parentId = a.parentId = g.id
  const d = { ...doc([base, a, g]), width: 1, height: 1 }
  expect(requiredFeatures(d.layers)).toContain('groupCompositingV1')
  const preview = new Blob([
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFAAH/VscvDQAAAABJRU5ErkJggg==',
      'base64',
    ),
  ])
  const snapshot = { doc: d, view: centered(1), assets: {}, appVersion: '4.4.0-alpha', preview }
  const file = await encode(snapshot)
  expect((await decode(file, 8192)).doc.layers[2]!.composition).toBe('passThrough')
  const files = await unpack(await file.arrayBuffer())
  const rows = JSON.parse(new TextDecoder().decode(files['layers.json']))
  rows[0].clip = { ...rows[1].clip, base: a.id }
  files['layers.json'] = json(rows)
  files['checksums.json'] = json(await checksums(files))
  const restored = await decode(new Blob([new Uint8Array(pack(files))]), 8192)
  expect(restored.repairs).toBe(2)
  expect(restored.doc.dirty).toBe(true)
  await expect(
    encode({ ...snapshot, doc: { ...d, layers: [setClip(base, a.id), a, g] } }),
  ).rejects.toThrow()
  const old = { ...g, opacity: 1 }
  restoreGroups([old], [], [])
  expect(old.composition).toBe('isolated')
})
it('41–42 · reuse spans, invalidate changed child and constrain clip damage', () => {
  const { base, a } = stack(),
    g = group()
  base.parentId = a.parentId = g.id
  base.width = 5
  base.pasteMask = attached(base, build(size, 128))
  const d = doc([base, a, g]),
    next = { ...d, layers: [base, { ...a, x: 4 }, g] }
  const index = siblingIndex(d.layers)
  expect(resolveStacks(index.get(g.id)!)).toBe(resolveStacks(siblingIndex(d.layers).get(g.id)!))
  expect(stamp(g, index)).not.toBe(stamp(g, siblingIndex(next.layers)))
  expect(stamp(base, index)).toBe(stamp(base, siblingIndex(next.layers)))
  const graph = new Dependencies(new LayerTree(d.layers))
  expect(graph.invalidate('mask:' + base.pasteMask.id)).toContain(a.id)
  const damage = documentDamage(d, next)
  if (damage?.kind !== 'region') throw Error('region')
  expect(damage.rects.every((r) => r.width <= 5)).toBe(true)
})
it('43–45 · a cancelled copy leaves no resources or source mutations', () => {
  const { d, base } = stack(),
    before = structuredClone(d),
    count = resources.count
  const copy = plan(d, [base.id], { kind: 'drop', target: base.id, where: 'below', copy: true })!
  expect(copy.after.layers).toHaveLength(7)
  expect(d).toEqual(before)
  expect(resources.count).toBe(count)
})
