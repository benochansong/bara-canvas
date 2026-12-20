import { it, expect, afterEach } from 'vitest'
import { createDocument } from '../core/document/model'
import { layerDefaults, type Layer } from '../core/layer/model'
import { Command } from '../core/commands/layers'
import { LayerTree } from '../core/layer/tree'
import { Chains, editClips, clipSelection } from '../core/layer/clipping'
import { editLinks, linkIndex } from '../core/layer/links'
import { Dependencies } from '../core/layer/dependencies'
import { captureComp, materialize, compStatus } from '../core/layer/comps'
import { applyMatrix, hits, targets } from '../engines/transform/selection'
import {
  translate,
  rotate,
  scale,
  transformed,
  around,
  pt,
  matrix,
  project,
  mul,
  type Matrix,
} from '../engines/transform/matrix'
import { resources } from '../services/resources'
import { link, clip, toggleIndependent, previewChain } from '../services/relationships'
import { useWorkspace, current, displayDoc } from '../stores/workspace'
import { documentDamage } from '../engines/render/regions'
import { requiredFeatures } from '../engines/file/project/migration'
import { plan } from '../core/layer/operations'
const state = useWorkspace.getState(),
  tab = () => current(useWorkspace.getState())!
function open(n = 4) {
  const d = createDocument({
    name: 'Layer',
    width: 800,
    height: 600,
    background: 'transparent',
    color: '',
  })
  const source = resources.add({ width: 100, height: 100, close() {} } as ImageBitmap)
  const layers: Layer[] = Array.from({ length: n }, (_, i) => ({
    ...layerDefaults('L' + i, 100, 100),
    x: i * 20,
    type: 'image',
    resourceId: source,
  }))
  state.add({ ...d, layers, activeLayerId: layers[0]!.id })
  return layers.map((l) => l.id)
}
function move(m: Matrix) {
  const t = tab()
  state.record(t.session, new Command('moveLinked', t, applyMatrix(t, m)))
}
const positions = () => tab().doc.layers.map((l) => [l.x, l.y])
function connect(ids: string[]) {
  state.selectLayers(ids)
  link(tab(), { op: 'linkLayers' })
}
afterEach(() => {
  for (const t of useWorkspace.getState().tabs) state.close(t.doc.id)
})
it('links extend, merge, reject duplicate changes, clear and undo without paint', () => {
  const ids = open(5),
    original = tab()
  connect(ids.slice(0, 2))
  connect(ids.slice(1, 3))
  expect(tab().doc.links![0]!.ids).toHaveLength(3)
  connect(ids.slice(3))
  expect(tab().doc.links).toHaveLength(2)
  connect(ids)
  const all = tab()
  expect(all.doc.links).toHaveLength(1)
  connect(ids)
  expect(tab().past.length).toBe(all.past.length)
  expect(documentDamage(original.doc, tab().doc)).toBeNull()
  link(tab(), { op: 'clearLinks' })
  expect(tab().doc.links).toBeUndefined()
  state.history('undo')
  expect(tab().doc.links).toBe(all.doc.links)
  state.history('redo')
  expect(tab().doc.links).toBeUndefined()
})
it('E F H · independent, linked, partial unlink and temporary motion are reversible', () => {
  const ids = open(3)
  state.selectLayer(ids[1]!)
  clip(tab(), 'createClip')
  move(translate(100, 0))
  expect(positions()).toEqual([
    [0, 0],
    [120, 0],
    [40, 0],
  ])
  connect(ids)
  state.selectLayer(ids[0]!)
  move(translate(150, 80))
  expect(positions()).toEqual([
    [150, 80],
    [270, 80],
    [190, 80],
  ])
  state.history('undo')
  expect(positions()).toEqual([
    [0, 0],
    [120, 0],
    [40, 0],
  ])
  const group = tab().doc.links![0]!,
    old = tab()
  toggleIndependent(tab(), group.id)
  expect(tab().stateId).toBe(old.stateId)
  move(translate(5, 0))
  toggleIndependent(tab(), group.id)
  expect(positions()).toEqual([
    [5, 0],
    [120, 0],
    [40, 0],
  ])
  state.selectLayer(ids[1]!)
  link(tab(), { op: 'unlinkActive' })
  state.selectLayer(ids[0]!)
  move(translate(10, 0))
  expect(positions()).toEqual([
    [15, 0],
    [120, 0],
    [50, 0],
  ])
  state.history('undo')
  state.history('undo')
  expect(tab().doc.links![0]!.ids).toHaveLength(3)
  state.history('redo')
  state.history('redo')
  expect(tab().doc.links![0]!.ids).toEqual([ids[0], ids[2]])
  link(tab(), { op: 'unlinkGroup' })
  expect(tab().doc.links).toBeUndefined()
})
it('G · different transformed parents, hidden members and no double application', () => {
  const ids = open(2)
  for (const [i, m] of [rotate(30), scale(2)].entries()) {
    state.selectLayer(ids[i]!)
    state.perform({ kind: 'groupLayers' })
    move(m)
  }
  const groups = tab().doc.layers.filter((l) => l.type === 'group')
  state.edit(ids[1]!, false)
  connect([...ids, groups[0]!.id])
  state.selectLayer(ids[0]!)
  const before = targets(tab()).leaves
  expect(before).toHaveLength(2)
  move(translate(50, 0))
  for (const [i, l] of targets(tab()).leaves.entries()) {
    const p = project(matrix(before[i]!), pt(25, 14)),
      q = project(matrix(l), pt(25, 14))
    expect(q.x - p.x).toBeCloseTo(50)
    expect(q.y - p.y).toBeCloseTo(0)
  }
  expect(targets(tab()).leaves[1]?.visible).toBe(false)
})
it('common pivot, rotation, scale and flip preserve relative transforms', () => {
  const ids = open(2)
  connect(ids)
  state.selectLayer(ids[0]!)
  for (const m of [around(pt(40, 20), rotate(37)), scale(2), scale(-1, 1)]) {
    const expected = tab().doc.layers.map((l) => mul(m, matrix(l)))
    move(m)
    tab().doc.layers.forEach((l, i) =>
      matrix(l).forEach((n, j) => expect(n).toBeCloseTo(expected[i]![j]!, 6)),
    )
  }
  link(tab(), { op: 'updateLink', policy: 'move', enabled: true, name: 'Motion' })
  const b = tab().doc.layers[1]
  move(rotate(20))
  expect(tab().doc.layers[1]).toBe(b)
  move(translate(1, 1))
  expect(tab().doc.layers[1]).not.toBe(b)
})
it('locked targets reject an entire linked edit and leave redo intact', () => {
  const ids = open(3)
  connect(ids)
  state.perform({ kind: 'lock', key: 'positionLock', value: true }, [ids[1]!])
  state.selectLayer(ids[0]!)
  state.edit(ids[2]!, false)
  state.history('undo')
  const prior = tab()
  expect(() => move(translate(5, 3))).toThrow()
  expect(tab()).toBe(prior)
  toggleIndependent(tab(), tab().doc.links![0]!.id)
  move(translate(5, 3))
  expect(positions()[0]).toEqual([5, 3])
})
it('I · release middle, rebase, undo all, delete base, restore dependencies', () => {
  const ids = open()
  state.selectLayers(ids.slice(1))
  clip(tab(), 'createClip')
  const before = tab()
  expect(before.doc.layers.slice(1).every((l) => l.clip?.base === ids[0])).toBe(true)
  clip(tab(), 'releaseClip', [ids[2]!])
  expect(tab().doc.layers[3]!.clip?.base).toBe(ids[2])
  state.history('undo')
  expect(tab().doc.layers).toBe(before.doc.layers)
  clip(tab(), 'releaseChain', [ids[1]!])
  expect(tab().doc.layers.some((l) => l.clip)).toBe(false)
  state.history('undo')
  state.selectLayer(ids[0]!)
  state.perform({ kind: 'deleteLayer' })
  expect(tab().doc.layers.some((l) => l.clip)).toBe(false)
  state.history('undo')
  expect(tab().doc.layers).toBe(before.doc.layers)
  expect(new Dependencies(new LayerTree(tab().doc.layers)).invalidate(ids[0]!).size).toBe(4)
})
it('duplicates independent chain and links, cleans singletons, forks document IDs', () => {
  const ids = open(3)
  clip(tab(), 'createClip', ids.slice(1))
  connect(ids)
  state.perform({ kind: 'duplicateLayer' })
  const d = tab().doc
  expect(d.links).toHaveLength(2)
  expect(d.links![0]!.id).not.toBe(d.links![1]!.id)
  expect(d.layers[5]!.clip?.base).toBe(d.layers[3]!.id)
  state.selectLayer(ids[1]!)
  state.perform({ kind: 'duplicateLayer' })
  expect(linkIndex(tab().doc.links).has(tab().doc.activeLayerId)).toBe(false)
  state.duplicate('copy')
  expect(tab().doc.links![0]!.id).not.toBe(d.links![0]!.id)
  const copied = tab().doc.links![0]!.ids
  expect(copied).toHaveLength(ids.length)
  expect(copied.every((id) => !ids.includes(id) && tab().doc.layers.some((l) => l.id === id))).toBe(
    true,
  )
  expect(tab().doc.layers[1]!.clip?.base).toBe(copied[0])
  state.selectLayers(copied.slice(1))
  state.perform({ kind: 'deleteLayer' })
  expect(tab().doc.links).toHaveLength(1)
})
it('drag retarget, chain movement, reorder and invalid reference guards', () => {
  const ids = open(5)
  clip(tab(), 'createClip', ids.slice(1, 3))
  state.selectLayer(ids[2]!)
  state.perform({ kind: 'moveDown' })
  expect(tab().doc.layers[1]!.id).toBe(ids[2])
  state.history('undo')
  state.perform({ kind: 'drop', target: ids[4]!, where: 'above' })
  expect(tab().doc.layers.at(-1)?.clip?.base).toBe(ids[4])
  state.history('undo')
  state.selectLayers(ids.slice(0, 3))
  state.perform({ kind: 'front' })
  expect(
    tab()
      .doc.layers.slice(-3)
      .map((l) => l.id),
  ).toEqual(ids.slice(0, 3))
  const tree = new LayerTree(tab().doc.layers)
  expect(() => editClips(tree, [tree.layers[0]!.id], 'createClip')).toThrow()
  expect(
    () =>
      new Chains(
        new LayerTree(
          tree.layers.map((l) => (l.clip ? { ...l, clip: { ...l.clip, base: 'missing' } } : l)),
        ),
      ),
  ).toThrow()
  const g = editLinks(tab().doc, ids, { op: 'linkLayers' }).links![0]!
  expect(() => linkIndex([g, g], tree)).toThrow()
  expect(() => linkIndex([{ ...g, ids: [g.reference, 'invalid'] }], tree)).toThrow()
  expect(() => plan(tab().doc, ids, { kind: 'drop', target: ids[1]!, where: 'above' })).toThrow()
})
it('comps capture optional relationships and upgrades require feature flags', () => {
  const ids = open(3)
  connect(ids)
  clip(tab(), 'createClip', ids.slice(1))
  const c = captureComp(tab().doc, 'Version')
  link(tab(), { op: 'clearLinks' })
  clip(tab(), 'releaseChain')
  const next = materialize(tab().doc, c)
  expect(next.links![0]!.ids).toEqual(ids)
  expect(next.layers[2]!.clip?.base).toBe(ids[0])
  expect(requiredFeatures(next.layers)).toContain('layerRelationsV1')
  const old = captureComp(tab().doc, 'Old', '', {
    visibility: true,
    appearance: false,
    position: false,
    effects: false,
  })
  expect(materialize(next, old).links).toBe(next.links)
})
it('hidden base, original preview, clipped isolation and alpha-aware picking', () => {
  const ids = open(2)
  state.selectLayer(ids[1]!)
  clip(tab(), 'createClip')
  const old = tab()
  const pick = (x: number) =>
    hits(displayDoc(tab()).layers, pt(x, 30), 1, false, () => 255).map((l) => l.id)
  expect(pick(110)).toEqual([])
  expect(pick(60)).toEqual([ids[1], ids[0]])
  previewChain(tab(), 'originalContent')
  expect(pick(110)).toEqual([ids[1]])
  previewChain(tab(), 'alphaPreview')
  expect(displayDoc(tab()).layers[0]!.clipView).toBe('alphaPreview')
  previewChain(tab())
  expect(tab().doc).toBe(old.doc)
  state.edit(ids[0]!, false)
  expect(pick(60)).toEqual([])
  state.history('undo')
  const selected = clipSelection(new LayerTree(tab().doc.layers), [ids[1]!], 'clippedResult')
  expect(selected.layers[0]!.clipView).toBe('clippedResult')
})
it('transformed bases test actual source pixels and respect opacity thresholds', () => {
  const ids = open(2)
  clip(tab(), 'createClip', [ids[1]!])
  const [a, b] = tab().doc.layers
  const base = transformed(a!, scale(0.5)),
    read = () => 128
  expect(hits([base, b!], pt(61, 1), 1, false, read)).toHaveLength(0)
  expect(hits([base, b!], pt(22, 1), 80, false, read).map((l) => l.id)).toEqual([a!.id])
})

it('detects stale link-only commands and incompatible saved clip order', () => {
  const ids = open(3)
  const old = plan(tab().doc, [ids[0]!], { kind: 'duplicateLayer' })!
  connect(ids)
  expect(state.applyStack(tab().session, old)).toBe(false)
  clip(tab(), 'createClip', [ids[1]!])
  const c = captureComp(tab().doc, 'mask')
  state.selectLayer(ids[1]!)
  state.perform({ kind: 'front' })
  expect(compStatus(tab().doc, c).incompatible).toBeGreaterThan(0)
})
it('solo and alpha previews inside a clipped group never produce dangling edges', () => {
  const ids = open(3)
  state.selectLayers(ids.slice(1))
  state.perform({ kind: 'groupLayers' })
  const group = tab().doc.activeLayerId
  clip(tab(), 'createClip', [group])
  clip(tab(), 'createClip', [ids[2]!])
  state.selectLayer(ids[2]!)
  state.patch(tab().session, (t) => ({ ...t, solo: ids[2] }))
  expect(new Chains(new LayerTree(displayDoc(tab()).layers)).byBase.size).toBe(0)
  previewChain(tab(), 'alphaPreview')
  const tree = new LayerTree(displayDoc(tab()).layers)
  expect(() => new Chains(tree)).not.toThrow()
  expect(tree.get(ids[1]!).clipView).toBe('alphaPreview')
  expect(tree.get(group).clip).toBeUndefined()
})
it('checks isolation against base coverage without picking the mask or changing the tab', () => {
  const ids = open(2)
  clip(tab(), 'createClip', [ids[1]!])
  const layers = displayDoc(
    { ...tab(), isolation: { ids: [ids[1]!], mode: 'hideOthers' } },
    true,
  ).layers
  expect(hits(layers, pt(26, 32), 1, false, () => 255).map((l) => l.id)).toEqual([ids[1]])
  expect(hits(layers, pt(110, 32), 1, false, () => 255)).toHaveLength(0)
})
