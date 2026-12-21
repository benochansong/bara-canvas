import { expect, test, vi, afterEach } from 'vitest'
import { createDocument } from '../core/document/model'
import { layerDefaults } from '../core/layer/model'
import { current, useWorkspace } from '../stores/workspace'
import { addMask, changeMask, fillMask } from '../services/masks'
import { maskUI, useMasks } from '../services/maskSession'
import { layer } from '../services/layerMask'
import {
  startDraft,
  changeDraft,
  displayDraft,
  changeAppearance,
  applyDraft,
  cancelDraft,
  draft,
  resetMask,
} from '../services/maskEditor'
import { askTransfer, transfer, copyMask, accepts } from '../services/maskTransfer'
import { numeric } from '../engines/masks/geometry'
import type { Work } from '../engines/masks/studio'
import { calculate } from '../engines/masks/studio'
const w = useWorkspace.getState(),
  tab = () => current(useWorkspace.getState())!,
  m = () => layer(tab()).pasteMask!
function open() {
  const doc = createDocument({
    width: 30,
    height: 20,
    name: 'A',
    background: 'transparent',
    color: '',
  })
  const make = (name: string) => ({
    ...layerDefaults(name, 30, 20),
    type: 'raster' as const,
    resourceId: null,
  })
  const src = make('Source'),
    dest = make('Destination')
  doc.layers.push(src, dest)
  doc.activeLayerId = src.id
  w.add(doc)
  addMask(tab(), 'lmHide')
  return { src, dest }
}
afterEach(() => {
  cancelDraft()
  maskUI({ transfer: undefined, clipboard: undefined, properties: undefined, failure: undefined })
  for (const t of useWorkspace.getState().tabs) w.close(t.doc.id)
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
test('Copy-on-write clipboard, duplicate, move, conflict and atomic undo/redo', async () => {
  const { src, dest } = open()
  const n = tab().past.length,
    first = m()
  copyMask(tab())
  expect(tab().past).toHaveLength(n)
  expect(accepts(tab(), src.id, src.id)).toBe(false)
  askTransfer(tab(), 'mxDuplicate', dest.id)
  const id = m().id
  expect(id).not.toBe(first.id)
  await fillMask(tab(), 188, true)
  expect(tab().doc.layers[1]!.pasteMask!.pixels!.peak).toBe(0)
  const before = tab()
  askTransfer(before, 'mxMove', src.id)
  transfer(useMasks.getState().transfer!)
  expect(useMasks.getState().transfer?.confirm).toBe(true)
  expect(tab()).toBe(before)
  transfer(useMasks.getState().transfer!)
  expect(tab().past).toHaveLength(before.past.length + 1)
  expect(m().id).toBe(id)
  expect(tab().doc.layers[2]!.pasteMask).toBeUndefined()
  w.history('undo')
  expect(m().id).toBe(id)
  expect(tab().doc.layers[1]!.pasteMask?.id).toBe(first.id)
  w.history('redo')
  expect(tab().doc.layers[2]!.pasteMask).toBeUndefined()
})
test('Density drag coalesces, no-op and comparison previews do not dirty history', () => {
  open()
  const a = tab(),
    old = m()
  for (const v of [80, 50, -1, 150, 85]) changeAppearance(tab(), 'density', v)
  displayDraft({ compare: 'mxHorizontal', split: 30, hold: true })
  expect(draft()?.shown.density).toBe(0.85)
  expect(tab()).toBe(a)
  applyDraft()
  expect(m().pixels).toBe(old.pixels)
  expect(m().density).toBe(0.85)
  expect(tab().past).toHaveLength(a.past.length + 1)
  changeAppearance(tab(), 'density', 85)
  applyDraft()
  expect(tab().past).toHaveLength(a.past.length + 1)
  w.history('undo')
  expect(tab().stateId).toBe(a.stateId)
  w.history('redo')
  expect(m().density).toBe(0.85)
  resetMask(tab(), 'mxResetDensity')
  expect(m().density).toBe(1)
  w.history('undo')
  expect(m().density).toBe(0.85)
})
test('Transform cancel restores before and reset is undoable', () => {
  open()
  const a = tab()
  for (const commit of [false, true]) {
    startDraft(tab(), 'mxTransform', false)
    changeDraft({ mask: numeric(layer(tab()), m(), 'x', 5) })
    changeDraft({ mask: numeric(layer(tab()), draft()!.mask, 'rotation', 90) })
    if (!commit) {
      cancelDraft()
      expect(tab()).toBe(a)
    } else applyDraft()
  }
  expect(tab().past).toHaveLength(a.past.length + 1)
  const transform = m().transform
  resetMask(tab(), 'mxResetTransform')
  expect(m().transform).toEqual(layer(a).pasteMask!.transform)
  w.history('undo')
  expect(m().transform).toEqual(transform)
})
test('Latest worker wins, cancellation, revision changes and undo discard posted results', () => {
  open()
  vi.useFakeTimers()
  const jobs: (() => void)[] = []
  class FakeWorker {
    onmessage?: (event: unknown) => void
    terminate() {}
    postMessage(work: Work) {
      jobs.push(() =>
        this.onmessage?.({ data: { ...work, maskId: work.mask.id, result: calculate(work) } }),
      )
    }
  }
  vi.stubGlobal('Worker', FakeWorker)
  const schedule = (v: number) => {
    changeAppearance(tab(), 'feather', v)
    vi.advanceTimersByTime(60)
  }
  schedule(9)
  schedule(2)
  applyDraft()
  jobs[0]!()
  expect(m().feather).toBe(0)
  jobs[1]!()
  expect(m().feather).toBe(2)
  schedule(40)
  cancelDraft()
  jobs[2]!()
  expect(m().feather).toBe(2)
  schedule(32)
  w.history('undo')
  jobs[3]!()
  expect(m().feather).toBe(0)
  schedule(14)
  changeMask(tab(), 'delete')
  jobs[4]!()
  expect(m()).toBeUndefined()
  expect(draft()).toBeUndefined()
})
