import { afterEach, it, expect } from 'vitest'
import { Command, documentEdit, layerEdit, registry, type Action } from '../core/commands/layers'
import { Transaction } from '../core/commands/transaction'
import { createDocument } from '../core/document/model'
import { plan } from '../core/layer/operations'
import { jump, cleared, markSaved } from '../core/history/timeline'
import { usage, trimHistory } from '../core/history/memory'
import { PixelCommand, PixelHistory, type PixelTarget } from '../core/history/pixels'
import { current, useWorkspace } from '../stores/workspace'
import { resources } from '../services/resources'
import { capture, restore, newFromSnapshot, startWork, endWork } from '../services/history'
const state = useWorkspace.getState(),
  tab = () => current(useWorkspace.getState())!
const add = (resource?: string) =>
  state.add(
    createDocument(
      { name: 'Start', background: 'transparent', color: '', width: 32, height: 32 },
      resource,
    ),
  )
const edit = (name: string) => state.edit(tab().doc.activeLayerId, name)
afterEach(() => {
  for (const t of useWorkspace.getState().tabs) state.close(t.doc.id)
})
it('accepts only registered operations and valid input and ignores no-ops', () => {
  add()
  expect(registry.opacity).toBe('opacityChange')
  expect(() => new Command('unregistered' as Action, tab(), tab())).toThrow()
  expect(() => state.record(tab().session, documentEdit(tab(), ' ', 0)!)).toThrow()
  expect(documentEdit(tab(), 'Start', 72)).toBeUndefined()
  edit('Background')
  expect(tab().past).toHaveLength(0)
  const command = documentEdit(tab(), 'Art', 300)!
  state.record(tab().session, command)
  expect(tab().doc.resolution).toBe(300)
  state.history('undo')
  expect(tab().doc.resolution).toBe(72)
  state.maintain(tab().session, (t) => cleared(t, 'clearRedo'))
  expect(() => command.execute(tab())).toThrow()
})
it('A · one hundred commands travel exactly with cursor and state identity', () => {
  add()
  const initial = tab()
  for (let i = 0; i < 100; i++) edit('N' + i)
  const final = tab()
  for (let i = 0; i < 100; i++) state.history('undo')
  expect(tab().stateId).toBe(initial.stateId)
  expect(tab().doc.layers).toEqual(initial.doc.layers)
  for (let i = 0; i < 100; i++) state.history('redo')
  expect(tab().stateId).toBe(final.stateId)
  expect(tab().doc.layers).toEqual(final.doc.layers)
  state.jumpTo(12)
  expect(tab().doc.layers[0]?.name).toBe('N11')
  state.jumpTo(25)
  expect(tab().doc.layers[0]?.name).toBe('N24')
  const old = tab()
  expect(() => jump(old, 101)).toThrow()
  expect(tab()).toBe(old)
})
it('C D · a failed edit keeps the branch and saving only marks the actual snapshot', () => {
  add()
  edit('A')
  const saved = tab()
  edit('B')
  edit('C')
  state.patch(tab().session, (t) => markSaved(t, saved, 80))
  expect(tab().doc.dirty).toBe(true)
  state.history('undo')
  state.history('undo')
  expect(tab().doc.dirty).toBe(false)
  expect(() => edit('  ')).toThrow()
  expect(tab().future.length).toBe(2)
  state.history('redo')
  expect(tab().doc.dirty).toBe(true)
  state.history('undo')
  edit('D')
  expect(tab().future).toHaveLength(0)
  state.history('undo')
  expect(tab().stateId).toBe(saved.stateId)
})
it('groups compatible gestures but isolates snapshot, save and navigation boundaries', () => {
  add()
  const opacity = (n: number) =>
    state.perform({ kind: 'attributes', values: { opacity: n } }, undefined, 'gesture-one')
  for (const n of [0.98, 0.93, 0.85, 0.72, 0.5]) opacity(n)
  expect(tab().past).toHaveLength(1)
  state.history('undo')
  expect(tab().doc.layers[0]!.opacity).toBe(1)
  state.history('redo')
  expect(tab().doc.layers[0]!.opacity).toBe(0.5)
  opacity(0.4)
  capture(tab(), 'A')
  opacity(0.3)
  state.patch(tab().session, (t) => markSaved(t, t, 100))
  opacity(0.2)
  expect(tab().past).toHaveLength(4)
})
const addTo = (tx: Transaction) => {
  const t = tx.current
  tx.executeCommand(layerEdit(t, plan(t.doc, t.selected, { kind: 'newLayer' })!))
}
it('F · third of five children fails, previous state and redo survive', () => {
  add()
  edit('A')
  edit('B')
  state.history('undo')
  const before = tab(),
    tx = new Transaction()
  tx.beginTransaction(before)
  expect(() => {
    for (let i = 1; i <= 5; i++) {
      if (i === 3) tx.executeCommand(documentEdit(tx.current, 'Invalid', -1)!)
      else addTo(tx)
    }
  }).toThrow()
  expect(tx.getTransactionState()).toBe('Failed')
  expect(tab()).toBe(before)
  expect(tab().future).toHaveLength(1)
  const cancel = new Transaction()
  cancel.beginTransaction(tab())
  addTo(cancel)
  expect(cancel.cancelTransaction()).toBe(before)
})
it('replays nested composite commands as one entry with stable ids', () => {
  add()
  const outer = new Transaction(),
    inner = new Transaction()
  outer.beginTransaction(tab())
  addTo(outer)
  inner.beginTransaction(outer.current)
  addTo(inner)
  addTo(inner)
  outer.executeCommand(inner.commitTransaction()!)
  state.record(tab().session, outer.commitTransaction()!)
  const end = tab()
  expect(end.doc.layers).toHaveLength(4)
  expect(end.past.length).toBe(1)
  state.history('undo')
  expect(tab().doc.layers).toHaveLength(1)
  state.history('redo')
  expect(tab().doc.layers).toEqual(end.doc.layers)
})
it('E · snapshots outlive history and preserve shared pixels across documents', () => {
  let closes = 0
  const id = resources.add({
    width: 32,
    height: 32,
    close() {
      closes++
    },
  } as ImageBitmap)
  add(id)
  const source = tab(),
    s = capture(source, 'Before')
  capture(tab(), 'Copy', s)
  state.perform({ kind: 'deleteLayer' })
  expect(usage(tab()).retained).toBe(4096)
  state.maintain(tab().session, (t) => cleared(t, 'clearHistory'))
  expect(tab().snapshots).toHaveLength(2)
  restore(tab(), s)
  expect(tab().doc.layers).toEqual(source.doc.layers)
  state.history('undo')
  expect(tab().doc.layers).toHaveLength(1)
  newFromSnapshot(s)
  expect(tab().doc.projectId).not.toBe(source.doc.projectId)
  expect(tab().past).toHaveLength(0)
  state.close(source.doc.id)
  expect(closes).toBe(0)
  state.close(tab().doc.id)
  expect(closes).toBe(1)
})
it('G · trims from safe ends, retains snapshots, protects one oversized edit', () => {
  add()
  for (let i = 0; i < 30; i++) edit(String(i))
  capture(tab(), 'Keep')
  state.jumpTo(14)
  state.maintain(tab().session, (t) => trimHistory(t, { steps: 10, bytes: 8000 }))
  const t = tab()
  expect(t.past.length + t.future.length).toBeLessThan(10)
  expect(usage(t).bytes).toBeLessThanOrEqual(8000)
  expect(t.snapshots).toHaveLength(1)
  state.jumpTo(0)
  state.jumpTo(t.past.length + t.future.length)
  state.maintain(tab().session, (t) => ({ ...t, limits: { steps: 100, bytes: 100 } }))
  const n = tab().past.length
  edit('Large')
  expect(tab().past).toHaveLength(n + 1)
  expect(tab().overBudget).toBe(true)
})
it('blocks stale async work and maintains independent histories', () => {
  add()
  edit('First')
  const original = tab()
  startWork(original, 'work')
  state.history('undo')
  expect(tab().stateId).toBe(original.stateId)
  state.duplicate('Copy')
  edit('Second')
  const second = tab()
  endWork(original, 'work', false)
  state.activate(original.doc.id)
  state.history('undo')
  expect(tab().doc.layers[0]?.name).toBe('Background')
  state.close(original.doc.id)
  expect(state.record(original.session, documentEdit(original, 'Late', 72)!, 'work')).toBe(false)
  expect(tab().stateId).toBe(second.stateId)
})
it('round trips RGBA including transparent RGB across four 512px tiles and rolls back failed invalidation', () => {
  const target: PixelTarget = {
    documentId: 'a',
    layerId: 'b',
    revision: 1,
    width: 520,
    height: 520,
    data: new Uint8ClampedArray(520 * 520 * 4),
    invalidate: () => {},
  }
  const bytes = Uint8ClampedArray.from({ length: 8 * 8 * 4 }, (_, i) => (i % 4 === 3 ? 0 : i % 253))
  const patch = new PixelCommand(target, { x: 508, y: 508, width: 8, height: 8 }, bytes)
  expect(patch.patches.length).toBe(4)
  expect(patch.estimateMemoryUsage()).toBeLessThan(2000)
  patch.execute(target)
  const final = target.data.slice()
  for (let i = 0; i < 100; i++) {
    patch.undo(target)
    patch.redo(target)
  }
  expect(Buffer.compare(Buffer.from(final.buffer), Buffer.from(target.data.buffer))).toBe(0)
  expect(target.data[(508 * 520 + 508) * 4 + 1]).toBe(1)
  patch.undo(target)
  expect(target.data.some(Boolean)).toBe(false)
  target.invalidate = () => {
    throw Error('test')
  }
  expect(() => patch.redo(target)).toThrow()
  expect(target.data.some(Boolean)).toBe(false)
  expect(target.revision).toBe(1)
  patch.dispose()
  expect(patch.patches.length).toBe(0)
})

it('evicts obsolete tile patches and replays the retained range without touching snapshots', () => {
  add()
  const s = capture(tab(), 'Keep')
  const target: PixelTarget = {
    documentId: tab().doc.id,
    layerId: tab().doc.activeLayerId,
    revision: 0,
    width: 32,
    height: 32,
    data: new Uint8ClampedArray(4096),
    invalidate: () => {},
  }
  const pixels = new PixelHistory(target, 2048)
  for (let i = 1; i <= 30; i++)
    pixels.edit({ x: 0, y: 0, width: 8, height: 8 }, new Uint8ClampedArray(256).fill(i))
  const n = pixels.past.length
  expect(n).toBeGreaterThan(0)
  expect(n).toBeLessThan(30)
  expect(pixels.bytes).toBeLessThanOrEqual(2048)
  for (let i = 0; i < n; i++) pixels.travel(true)
  expect(target.data[0]).toBe(30 - n)
  for (let i = 0; i < n; i++) pixels.travel(false)
  expect(target.data[0]).toBe(30)
  expect(tab().snapshots[0]).toBe(s)
  pixels.clear()
  expect(pixels.bytes).toBe(0)
})
