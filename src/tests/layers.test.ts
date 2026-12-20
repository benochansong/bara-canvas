import { it, expect, afterEach } from 'vitest'
import { LayerTree, rangeSelection, soloLayers } from '../core/layer/tree'
import { plan } from '../core/layer/operations'
import { createDocument } from '../core/document/model'
import { current, useWorkspace } from '../stores/workspace'
import { mergePlan } from '../services/merge'
import { documentDamage } from '../engines/render/regions'
const state = useWorkspace.getState,
  tab = () => current(state())!
const create = () =>
  state().add(
    createDocument({ width: 10, height: 10, name: 'Test', color: '', background: 'transparent' }),
  )
const act = state().perform
const id = () => tab().doc.activeLayerId
const list = () => tab().doc.layers
afterEach(() => {
  for (const t of state().tabs) state().close(t.doc.id)
})
it('range, additive and toggle selection are independent of edits', () => {
  const ids = ['a', 'b', 'c', 'd']
  expect(rangeSelection([], ids, 'c', 'a', false, true)).toEqual(ids.slice(0, 3))
  expect(rangeSelection(['d'], ids, 'a', 'b', true, true)).toEqual(['d', 'a', 'b'])
  expect(rangeSelection(['d'], ids, 'a', 'd', true)).toEqual([])
  create()
  const first = tab()
  state().selectLayers([])
  state().selectLayer('x')
  expect(tab().stateId).toBe(first.stateId)
  expect(tab().selected).toEqual([])
})
it('creates lazy rasters and undoable structural edits through the last deletion', () => {
  create()
  for (const kind of [
    'newLayer',
    'duplicateLayer',
    'moveDown',
    'groupLayers',
    'ungroup',
    'deleteLayer',
    'deleteLayer',
    'deleteLayer',
  ] as const) {
    const before = tab()
    act({ kind })
    const after = tab()
    expect(after.stateId).not.toBe(before.stateId)
    state().history('undo')
    expect(tab().doc.layers).toEqual(before.doc.layers)
    expect(tab().selected).toEqual(before.selected)
    state().history('redo')
    expect(tab().doc.layers).toEqual(after.doc.layers)
  }
  expect(list()).toHaveLength(1)
  expect(list()[0]?.resourceId).toBeNull()
})
it('maintains nested postorder on duplicate, rejects cycles, missing and foreign parents', () => {
  create()
  act({ kind: 'newGroup' })
  const outer = id()
  act({ kind: 'newGroup' })
  const inner = id()
  act({ kind: 'newLayer' })
  const leaf = id()
  state().selectLayers([outer, inner, leaf])
  expect(() => act({ kind: 'drop', target: inner, where: 'inside' })).toThrow()
  act({ kind: 'duplicateLayer' })
  expect(list()).toHaveLength(7)
  const tree = new LayerTree(list())
  expect(tree.branch(tree.get(id()))).toHaveLength(3)
  expect(new Set(list().map((l) => l.id)).size).toBe(7)
  expect(() => new LayerTree([...list(), list()[0]!])).toThrow()
  expect(() => new LayerTree([{ ...tree.get(inner), parentId: inner }])).toThrow()
  expect(() => new LayerTree([{ ...tree.get(leaf), parentId: outer }])).toThrow()
  state().selectLayer(leaf)
  act({ kind: 'drop', target: outer, where: 'above' })
  expect(list().find((l) => l.id === leaf)!.parentId).toBeNull()
  act({ kind: 'drop', target: inner, where: 'inside' })
  expect(list().find((l) => l.id === leaf)!.parentId).toBe(inner)
  expect(() => plan(tab().doc, [crypto.randomUUID()], { kind: 'deleteLayer' })).toThrow()
})
it('keeps locks, names, labels, solo and inherited visibility distinct from paint', () => {
  create()
  act({ kind: 'newGroup' })
  const group = id()
  act({ kind: 'newLayer' })
  const child = id(),
    before = tab().doc
  act({ kind: 'attributes', values: { name: '  그림  ', label: 'blue' } })
  expect(list()[1]!.name).toBe('그림')
  expect(documentDamage(before, tab().doc)).toBeNull()
  expect(() => act({ kind: 'attributes', values: { opacity: 1.2 } })).toThrow()
  act({ kind: 'attributes', values: { visible: false } })
  state().selectLayer(group)
  act({ kind: 'attributes', values: { visible: false } })
  act({ kind: 'lock', key: 'locked', value: true })
  state().selectLayer(child)
  for (const kind of ['deleteLayer', 'moveDown', 'groupLayers'] as const)
    expect(() => act({ kind })).toThrow('protectedLayer')
  const tree = new LayerTree(list())
  expect(soloLayers(tree, child).map((l) => l.visible)).toEqual([false, true, true])
  expect(tree.visible(tree.get(child))).toBe(false)
  act({ kind: 'lock', key: 'locked', value: false }, [group])
  act({ kind: 'attributes', values: { visible: true } }, [group])
  expect(list()[1]?.visible).toBe(false)
  act({ kind: 'lock', key: 'alphaLock', value: true })
  const updated = new LayerTree(list())
  expect(updated.allowed(updated.get(child), 'alpha')).toBe(false)
  expect(updated.allowed(updated.get(child), 'pixels')).toBe(true)
})
it('rejects discontinuous and locked merges without mutating the stack', () => {
  create()
  act({ kind: 'newLayer' })
  act({ kind: 'newLayer' })
  const old = list()
  state().selectLayers([old[0]!.id, old[2]!.id])
  expect(() => mergePlan(tab(), 'mergeSelected')).toThrow('mergeUnsafe')
  expect(list()).toBe(old)
  act({ kind: 'lock', key: 'pixelLock', value: true })
  expect(() => mergePlan(tab(), 'flatten')).toThrow('protectedLayer')
  expect(mergePlan(tab(), 'mergedCopy').retained).toEqual(list())
})
it('moves batches together and preserves relative order', () => {
  create()
  for (let i = 0; i < 4; i++) act({ kind: 'newLayer' })
  const [a, b, c, d, e] = list()
  state().selectLayers([d!.id, b!.id])
  act({ kind: 'front' })
  expect(list()).toEqual([a, c, e, b, d])
  act({ kind: 'drop', target: a!.id, where: 'below' })
  expect(list()).toEqual([b, d, a, c, e])
})
