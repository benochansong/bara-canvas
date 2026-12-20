import { describe, it, expect, afterEach } from 'vitest'
import { createDocument } from '../core/document/model'
import { layerDefaults, type Layer, locks } from '../core/layer/model'
import { LayerTree } from '../core/layer/tree'
import { capabilities, layerRegistry } from '../core/layer/registry'
import { captureAll, captureComp, changeComp, compStatus, materialize } from '../core/layer/comps'
import { Dependencies } from '../core/layer/dependencies'
import { linkedRoots, maskAlpha, validateContents, adjustComposite } from '../core/layer/extensions'
import { editEffects, compileEffects, makeEffect, stackSchema } from '../core/layer/effects'
import { applyMatrix } from '../engines/transform/selection'
import { rotate, translate } from '../engines/transform/matrix'
import { documentDamage, layerRegions } from '../engines/render/regions'
import { current, useWorkspace, displayDoc } from '../stores/workspace'
import { preview, copy, paste, effect, comp } from '../services/advanced'
import { resources } from '../services/resources'
import { capture, restore } from '../services/history'
const spec = { name: 'Art', width: 20, height: 10, color: '', background: 'transparent' } as const
const state = useWorkspace.getState(),
  tab = () => current(useWorkspace.getState())!
function open() {
  const id = resources.add({ width: 20, height: 10, close() {} } as ImageBitmap)
  const doc = createDocument(spec, id)
  state.add(doc)
  return doc
}
afterEach(() => {
  for (const t of useWorkspace.getState().tabs) state.close(t.doc.id)
})
const pixel = (input: number[], ...fx: ReturnType<typeof makeEffect>[]) => {
  const data = new Uint8ClampedArray(input)
  compileEffects(fx)(data)
  return Array.from(data)
}
describe('advanced layer contracts', () => {
  it('validates registry, defaults, IDs, availability and pending states', () => {
    const d = open(),
      l = d.layers[1]!,
      tree = new LayerTree(d.layers)
    expect(l.fillOpacity).toBe(1)
    expect(layerRegistry.image.deserialize(l).id).toBe(l.id)
    expect(() => layerRegistry.group.validate(l)).toThrow()
    expect(capabilities(tree, l, { pending: 'busy' }).effects).toBe(false)
    expect(capabilities(tree, l, { available: () => false }).export).toBe(false)
    expect(capabilities(tree, l).effects).toBe(true)
  })
  it('B C D · preserves alpha, grayscale channels, inverse and order', () => {
    const p = [40, 100, 180, 128],
      i = makeEffect('invert'),
      g = makeEffect('grayscale'),
      b = makeEffect('brightness', 20),
      c = makeEffect('contrast', 50)
    expect(pixel(p, i)).toEqual([215, 155, 75, 128])
    expect(pixel(p, i, i)).toEqual(p)
    expect(pixel(p, g)).toEqual([93, 93, 93, 128])
    expect(pixel(p, b, c, i)).toEqual([182, 92, 0, 128])
    expect(pixel(p, i, b, c)).toEqual([255, 245, 125, 128])
    expect(
      pixel(p, makeEffect('brightness'), makeEffect('contrast'), { ...g, enabled: false }),
    ).toEqual(p)
  })
  it('stack edits preserve distinct IDs and reject invalid values', () => {
    const e = makeEffect('brightness', 5),
      id = e.id
    let list = editEffects([e], { op: 'duplicateEffect', id })
    expect(list[1]!.id).not.toBe(id)
    list = editEffects(list, { op: 'reorderEffect', id, index: 1 })
    list = editEffects(list, { op: 'disableEffect', id })
    expect(list[1]?.enabled).toBe(false)
    list = editEffects(list, { op: 'enableEffect', id })
    expect(editEffects(list, { op: 'resetEffect', id })[1]?.amount).toBe(0)
    expect(editEffects(list, { op: 'removeEffect', id })).toHaveLength(1)
    expect(editEffects(list, { op: 'clearEffects' })).toEqual([])
    expect(() => editEffects(list, { op: 'changeEffect', id, amount: 101 })).toThrow()
    expect(stackSchema.safeParse([e, e]).success).toBe(false)
    expect(stackSchema.safeParse([{ ...e, type: 'future' }]).success).toBe(false)
  })
  it.each(locks)('inherits %s, leaves child flags intact', (key) => {
    const d = open()
    state.perform({ kind: 'groupLayers' })
    state.perform({ kind: 'lock', key, value: true })
    const tree = new LayerTree(tab().doc.layers),
      child = tree.get(d.activeLayerId)
    const can = capabilities(tree, child)
    expect(child[key]).toBe(false)
    const gate = {
      locked: 'edit',
      pixelLock: 'editPixels',
      positionLock: 'move',
      transformLock: 'transform',
      alphaLock: 'editAlpha',
      effectLock: 'effects',
    } as const
    expect(can[gate[key]]).toBe(false)
    state.selectLayer(child.id)
    if (key === 'transformLock') {
      expect(() => applyMatrix(tab(), rotate(16))).toThrow()
      expect(() => applyMatrix(tab(), translate(1, 2))).not.toThrow()
    }
    if (key === 'effectLock' || key === 'locked')
      expect(() => effect(tab(), { op: 'addEffect', type: 'invert' })).toThrow()
  })
  it('multi-edit is atomic and cloned effects are independent', () => {
    const d = open()
    effect(tab(), { op: 'addEffect', type: 'contrast' })
    const l = tab().doc.layers[1]!,
      clip = copy(l)
    state.perform({ kind: 'duplicateLayer' })
    const duplicate = tab().doc.layers[2]!
    expect(duplicate.resourceId).toBe(l.resourceId)
    expect(duplicate.effects![0]!.id).not.toBe(l.effects![0]!.id)
    paste(tab(), clip, ['effects'], 'pasteEffects')
    expect(tab().doc.layers[2]!.effects![0]!.id).not.toBe(duplicate.effects![0]!.id)
    state.perform({ kind: 'lock', key: 'effectLock', value: true })
    state.selectLayers([d.activeLayerId, duplicate.id])
    const before = tab()
    expect(() => paste(tab(), clip, ['effects'], 'pasteProperties')).toThrow()
    expect(tab()).toBe(before)
    for (const fillOpacity of [0, 0.5, 1]) {
      state.perform({ kind: 'attributes', values: { fillOpacity } })
      expect(
        tab()
          .doc.layers.slice(1)
          .every((l) => l.fillOpacity === fillOpacity),
      ).toBe(true)
    }
  })
  it('comp references, partial capture, metadata, update and history', () => {
    const d = open(),
      s = capture(tab(), 'before')
    comp(tab(), { op: 'createComp', capture: captureAll, name: 'A', description: '' })
    const id = tab().doc.activeComp!
    comp(tab(), { op: 'renameComp', name: 'A2', description: 'note', id })
    comp(tab(), { op: 'duplicateComp', id })
    comp(tab(), { op: 'deleteComp', id: tab().doc.comps![1]!.id })
    const c = tab().doc.comps![0]!
    expect(c.name).toBe('A2')
    state.edit(d.activeLayerId, 0.25)
    expect(compStatus(tab().doc, c).modified).toBe(true)
    comp(tab(), { op: 'applyComp', id })
    expect(tab().doc.layers[1]?.opacity).toBe(1)
    state.history('undo')
    expect(tab().doc.layers[1]?.opacity).toBe(0.25)
    state.history('redo')
    comp(tab(), { op: 'restoreComp' })
    expect(tab().doc.layers[1]?.opacity).toBe(0.25)
    comp(tab(), { op: 'updateComp', id })
    expect(tab().doc.comps![0]!.states[d.activeLayerId]?.appearance?.opacity).toBe(0.25)
    state.perform({ kind: 'deleteLayer' })
    state.perform({ kind: 'newLayer' })
    expect(compStatus(tab().doc, c).missing).toBe(1)
    const next = materialize(tab().doc, c)
    expect(next.layers[1]).toBe(tab().doc.layers[1])
    expect(resources.has(d.layers[1]!.resourceId!)).toBe(true)
    restore(tab(), s)
    expect(tab().doc.comps).toBeUndefined()
    const partial = captureComp(d, 'Only', '', { ...captureAll, appearance: false })
    expect(
      changeComp(d, { op: 'createComp', name: 'A', capture: partial.capture, description: '' })
        .comps![0]!.states[d.activeLayerId]!.appearance,
    ).toBeUndefined()
  })
  it('F · isolate group or multiple layers without recording or revealing hidden content', () => {
    const d = open()
    state.perform({ kind: 'groupLayers' })
    const group = tab().doc.activeLayerId
    state.perform({ kind: 'attributes', values: { visible: false } }, [d.activeLayerId])
    const t = tab()
    for (const ids of [[group], [d.activeLayerId], [d.activeLayerId, d.layers[0]!.id]]) {
      preview(tab(), { isolation: { ids, mode: 'hideOthers' } })
      expect(displayDoc(tab()).layers[1]!.visible).toBe(false)
      expect(displayDoc(tab()).layers[0]!.visible).toBe(ids.length === 2)
      expect(tab().stateId).toBe(t.stateId)
      expect(tab().doc).toBe(t.doc)
    }
    preview(tab(), { isolation: undefined })
    expect(displayDoc(tab())).toBe(t.doc)
  })
  it('invalidates both positions and supports future effect padding', () => {
    const d = open(),
      l = d.layers[1]!,
      next = { ...l, x: 5 }
    expect(layerRegions(d, next, undefined, 3, l).dirty.width).toBe(28)
    expect(documentDamage(d, { ...d, layers: [d.layers[0]!, next] })?.kind).toBe('region')
    expect(
      documentDamage(d, {
        ...d,
        layers: [d.layers[0]!, { ...l, effects: [makeEffect('invert')] }],
      }),
    ).toBeTruthy()
  })
  it('separates motion cycles and rendering edges and detects invalid clips', () => {
    const d = open(),
      l = d.layers[1]!,
      g: Layer = { ...layerDefaults('g', 20, 10), type: 'group', resourceId: null }
    const a = { ...l, parentId: g.id },
      b = { ...a, id: crypto.randomUUID() }
    const tree = new LayerTree([d.layers[0]!, a, b, g]),
      graph = new Dependencies(tree)
    expect(graph.dependents('source:' + l.resourceId)).toHaveLength(2)
    graph.register(a.id, b.id, 'link')
    graph.register(b.id, a.id, 'link')
    graph.register(b.id, a.id, 'clip')
    expect(graph.invalidate(a.id)).toEqual(new Set([a.id, b.id, g.id]))
    graph.remove(b.id, a.id, 'clip')
    expect(graph.invalidate(a.id).has(b.id)).toBe(false)
    expect(() => graph.register(a.id, g.id, 'smart')).toThrow()
    expect(() => graph.register(a.id, 'missing', 'mask')).toThrow()
    expect(() => graph.register(a.id, b.id, 'clip')).toThrow()
    expect(() => graph.register(b.id, d.layers[0]!.id, 'clip')).toThrow()
    expect(
      linkedRoots(tree, {
        id: '1',
        ids: [a.id, g.id],
        enabled: true,
        reference: a.id,
        policy: 'move',
        type: 'motion',
      }),
    ).toEqual([g])
  })
  it('foundation · masks, recursive content, composite-only adjustment', () => {
    expect(maskAlpha(0.5, 0.5)).toBe(0.25)
    expect(maskAlpha(0.5, 0, { inverted: true })).toBe(0.5)
    expect(maskAlpha(0.5, 0, { enabled: false })).toBe(0.5)
    expect(() => maskAlpha(0.5, 2)).toThrow()
    expect(() =>
      validateContents([
        {
          id: 'a',
          resourceId: 'r',
          instances: [],
          type: 'embedded',
          width: 20,
          height: 10,
          revision: 1,
          children: ['a'],
        },
      ]),
    ).toThrow()
    const input = new Uint8ClampedArray([255, 0, 0, 255])
    const out = adjustComposite(input, {
      parameters: makeEffect('invert'),
      enabled: true,
      opacity: 1,
      blendMode: 'normal',
      scope: 'below',
      revision: 1,
    })
    expect(out[0]).toBe(0)
    expect(input[0]).toBe(255)
  })
})
