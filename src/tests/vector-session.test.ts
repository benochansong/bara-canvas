import { afterEach, expect, test, vi } from 'vitest'
import { createDocument } from '../core/document/model'
import { layerDefaults } from '../core/layer/model'
import { current, useWorkspace } from '../stores/workspace'
import { layer } from '../services/layerMask'
import { addMask } from '../services/masks'
import { makeSelection, makeWork, rasterize, mergeParts } from '../services/vectorJobs'
import {
  cancel,
  commit,
  create,
  deletePath,
  documentPath,
  edit,
  focus,
  leave,
  properties,
  saveWork,
  setVector,
  store,
  supports,
  toClipboard,
  transfer,
  transform,
  vectorTarget,
  vx,
  work,
} from '../services/vectorEditor'
import { path, shape, world, toggleLink } from '../engines/vector/model'
import { traceDefaults } from '../engines/vector/contours'
import { translate, identity } from '../engines/transform/matrix'
import { at } from '../engines/selection/mask'
const w = useWorkspace.getState(),
  tab = () => current(useWorkspace.getState())!,
  mask = () => layer(tab()).vectorMask!,
  undo = () => w.history('undo'),
  redo = () => w.history('redo')
const rectangle = () => shape({ x: 4, y: 2, width: 12, height: 10 })
function open(createMask = true, locked = false) {
  const d = createDocument({
    name: 'Studio',
    width: 30,
    height: 20,
    background: 'transparent',
    color: '',
  })
  const make = (name: string) => ({
    ...layerDefaults(name, 30, 20),
    type: 'raster' as const,
    resourceId: null,
  })
  const a = { ...make('A'), locked },
    b = make('B')
  d.layers.push(a, b)
  d.activeLayerId = a.id
  w.add(d)
  work(tab(), path('Work', [rectangle()]))
  if (createMask) create(tab(), 'work', 'V')
  return { a, b }
}
afterEach(() => {
  leave()
  setVector({ clip: undefined, error: undefined })
  for (const t of useWorkspace.getState().tabs) w.close(t.doc.id)
  vi.unstubAllGlobals()
})
test('create, delete, undo, redo and preserve original work', () => {
  open()
  const a = mask()
  expect(a.path.id).not.toBe(store(tab()).work!.id)
  expect(vectorTarget(tab())).toBe(true)
  deletePath(tab())
  expect(mask()).toBeUndefined()
  undo()
  expect(mask()).toEqual(a)
  expect(vectorTarget(tab())).toBe(true)
  redo()
  expect(mask()).toBeUndefined()
  undo()
  undo()
  expect(mask()).toBeUndefined()
  redo()
  expect(mask()).toEqual(a)
})
test('open work closes only a copy after confirmation', () => {
  open(false)
  const p = path('Open', [{ ...rectangle(), closed: false }])
  work(tab(), p)
  create(tab(), 'work', 'V')
  expect(mask()).toBeUndefined()
  expect(vx().confirm?.key).toBe('vxOpenWarn')
  vx().confirm!.yes()
  expect(mask().path.parts[0]!.closed).toBe(true)
  expect(p.parts[0]!.closed).toBe(false)
})
test('archiving, naming, and restoring the correct saved path', () => {
  open(false)
  const p = store(tab()).work!
  saveWork(tab(), 'Outline')
  expect(documentPath(tab())!.name).toBe('Outline')
  expect(store(tab()).work).toBeUndefined()
  undo()
  expect(store(tab()).work).toEqual(p)
  redo()
  expect(documentPath(tab())!.id).toBe(p.id)
})
test('one drag preview becomes one command and a cancelled drag writes nothing', () => {
  open()
  const before = tab(),
    v = mask()
  for (const density of [0.9, 0.6, 0.3]) properties(tab(), { density }, 'vxDensity', false)
  expect(tab()).toBe(before)
  expect(vx().draft?.v?.density).toBe(0.3)
  cancel()
  properties(tab(), { density: 0.2 }, 'vxDensity', false)
  properties(tab(), { density: 1 }, 'vxDensity', false)
  commit()
  expect(tab()).toBe(before)
  expect(mask()).toBe(v)
  for (const feather of [1, 4, 0.5]) properties(tab(), { feather }, 'vxFeather', false)
  commit()
  expect(tab().past.length).toBe(before.past.length + 1)
  expect(mask().feather).toBe(0.5)
  properties(tab(), { feather: 0.5 }, 'vxFeather')
  expect(tab().past.length).toBe(before.past.length + 1)
  undo()
  expect(mask().feather).toBe(0)
})
test('world transform reversible and link switch preserves location', () => {
  open()
  const v = mask()
  transform(tab(), translate(3, 2))
  commit()
  expect(mask().path).toBe(v.path)
  expect(documentPath(tab())!.parts[0]!.anchors[0]).toMatchObject({ x: 7, y: 4 })
  properties(tab(), toggleLink(layer(tab()), mask()), 'vxLink')
  expect(mask().linked).toBe(false)
  expect(world(layer(tab()), mask())).toEqual(translate(3, 2))
  undo()
  undo()
  expect(world(layer(tab()), mask())).toEqual(identity)
})
test('partial transform affects a single anchor, invalid drag is rejected', () => {
  open()
  const points = mask().path.parts[0]!.anchors
  setVector({ points: [points[0]!.id] })
  transform(tab(), translate(-4, 2))
  commit()
  const changed = mask().path.parts[0]!.anchors
  expect(changed[0]).toMatchObject({ x: 0, y: 4 })
  expect(changed.slice(1)).toEqual(points.slice(1))
  const t = tab()
  transform(t, [0, 0, 0, 0, 0, 0, 0, 0, 0])
  commit()
  expect(tab()).toBe(t)
})
test('move and copy preserve geometry, resolve conflicts explicitly, and use independent identities', () => {
  const { a, b } = open()
  const original = mask()
  toClipboard(tab())
  transfer(tab(), b.id, 'copy')
  expect(mask().id).not.toBe(original.id)
  const copy = mask()
  properties(tab(), { density: 0.7 }, 'vxDensity')
  expect(tab().doc.layers.find((l) => l.id === a.id)?.vectorMask).toBe(original)
  transfer(tab(), a.id, 'move')
  expect(vx().confirm?.key).toBe('vxConflict')
  vx().confirm!.yes()
  expect(mask().id).toBe(copy.id)
  expect(tab().doc.layers.find((l) => l.id === b.id)?.vectorMask).toBeUndefined()
  undo()
  expect(layer(tab()).id).toBe(b.id)
  transfer(tab(), b.id, 'paste')
  vx().confirm!.yes()
  expect(mask().density).toBe(1)
  expect(mask().id).not.toBe(original.id)
})
test('layer switch discards a draft without modifying either layer', () => {
  const { a, b } = open()
  properties(tab(), { density: 0.2 }, 'vxDensity', false)
  w.selectLayer(b.id)
  commit()
  expect(vx().draft).toBeUndefined()
  expect(mask()).toBeUndefined()
  w.selectLayer(a.id)
  expect(mask().density).toBe(1)
})
test('locked image rejects mask creation while work stays available', () => {
  open(false, true)
  const t = tab()
  expect(supports(t)).toBe(false)
  create(t, 'work', 'V')
  expect(tab()).toBe(t)
  expect(mask()).toBeUndefined()
  expect(vx().error).toBe('vxProtected')
})
test('work to selection and back preserves previous path, active selection and resource ID', () => {
  open()
  makeSelection(tab())
  const sel = tab().doc.marquee!.active!
  expect(sel.count).toBe(120)
  makeWork(tab(), traceDefaults, 'Trace')
  expect(store(tab()).work?.name).toBe('Trace')
  expect(store(tab()).saved).toHaveLength(1)
  expect(tab().doc.marquee!.active).toBe(sel)
  expect(layer(tab()).resourceId).toBeNull()
})
test('merge creates real contours, not a replacement bitmap', () => {
  open(false)
  const p = documentPath(tab())!
  edit(
    tab(),
    { ...p, parts: [...p.parts, shape({ x: 10, y: 2, width: 10, height: 10 }, false, 'add')] },
    'vxShape',
  )
  mergeParts(tab())
  expect(store(tab()).work!.parts).toHaveLength(1)
  expect(layer(tab()).pasteMask).toBeUndefined()
  undo()
  expect(store(tab()).work!.parts).toHaveLength(2)
})
test('rasterize retains an inactive vector or explicitly removes it', () => {
  open()
  const v = mask()
  rasterize(tab())
  expect(mask().enabled).toBe(false)
  const r = layer(tab()).pasteMask!
  expect(at(r.pixels!, 5, 5)).toBe(255)
  expect(at(r.pixels!, 1, 1)).toBe(0)
  undo()
  expect(layer(tab()).pasteMask).toBeUndefined()
  expect(mask()).toBe(v)
  rasterize(tab(), false)
  expect(mask()).toBeUndefined()
  expect(layer(tab()).pasteMask).toBeDefined()
})
test('raster conflict cannot overwrite, multiply and replace are distinct', () => {
  open()
  addMask(tab(), 'lmHide')
  focus(tab(), 'mask', 'vxDirect', false)
  const before = tab()
  rasterize(before)
  expect(tab()).toBe(before)
  rasterize(before, true, true, 'multiply')
  expect(layer(tab()).pasteMask!.pixels!.peak).toBe(0)
  undo()
  rasterize(tab(), true, true, 'replace')
  expect(layer(tab()).pasteMask!.pixels!.count).toBe(120)
})
test.each(['close', 'undo', 'cancel', 'error', 'post', 'switch'])(
  'worker cancellation, errors and late responses on %s',
  (reason) => {
    const { b } = open(),
      original = tab()
    const stop = vi.fn()
    const instances: Mock[] = []
    class Mock {
      onmessage!: (event: unknown) => void
      onerror!: () => void
      token = ''
      constructor() {
        instances.push(this)
      }
      terminate = stop
      postMessage(data: { token: string }) {
        this.token = data.token
        if (reason === 'post') throw Error('failed')
      }
    }
    vi.stubGlobal('Worker', Mock)
    rasterize(original)
    const worker = instances[0]!
    if (reason === 'close') w.close(original.doc.id)
    if (reason === 'undo') undo()
    if (reason === 'cancel') cancel()
    if (reason === 'switch') w.selectLayer(b.id)
    if (reason === 'error') worker.onerror()
    expect(stop).toHaveBeenCalledTimes(1)
    expect(vx().busy).toBeUndefined()
    const before = tab()
    worker.onmessage({ data: { token: worker.token, result: {} } })
    expect(tab()).toBe(before)
    expect(layer(original).pasteMask).toBeUndefined()
    if (reason === 'post' || reason === 'error') {
      expect(vx().error).toBe('vxFailed')
      expect(tab()).toBe(original)
    }
  },
)
