import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Master · four tabs reject stale strokes, retain cross-document history and recover committed pixels after reload', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.goto('/')
  const snapshot = await page.evaluate(async () => {
    const load = (k: string) => import('/src/' + k + '.ts'),
      { useWorkspace } = await load('stores/workspace'),
      w = useWorkspace.getState()
    const { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model'),
      { surface } = await load('engines/blend/renderer'),
      { render } = await load('engines/file/output')
    const { begin, usePaintPreview } = await load('services/brush'),
      { point } = await load('engines/brush/input'),
      { modify } = await load('stores/drawing'),
      { choose } = await load('stores/brush')
    const { getTab, record } = await load('services/selection'),
      tab = (): Tab => getTab(),
      { shape } = await load('engines/selection/shapes')
    const { prepareFB } = await load('services/local'),
      fb = await load('stores/local'),
      cl = await load('stores/clone'),
      { prepare } = await load('services/clone')
    const { saveRecoveryCopies } = await load('services/autosave'),
      { storage } = await load('services/storage/database')
    const ensure = (ok: unknown, s: string) => {
      if (!ok) throw Error(s)
    }
    const tabs: Tab[] = []
    for (const [i, [width, height]] of (
      [
        [1920, 1080],
        [3840, 2160],
        [1024, 1024],
        [64, 64],
      ] as const
    ).entries()) {
      const g = surface(width, height)
      g.fillStyle = ['#b47442', '#748daa', '#429672', '#cc8833'][i]!
      if (i < 2) g.fillRect(0, 0, width, height)
      g.fillStyle = i === 0 ? '#254167' : '#de7843'
      g.fillRect(8, 8, 20, 20)
      w.add(
        createDocument(
          { width, height, name: 'Sample ' + i, background: 'transparent' },
          resources.add(await createImageBitmap(g.canvas)),
        ),
      )
      g.canvas.width = 0
      record(tab(), 'selNew', {
        active: shape({ width, height }, { x: i, y: i, width: 55, height: 55 }),
      })
      w.zoom([1, 0.5, 2, 16][i])
      w.pan({ x: i * 4, y: -i * 6 })
      tabs.push(tab())
    }
    const [a, b, c, d] = tabs as [Tab, Tab, Tab, Tab]
    const at = (t: Tab) => {
      w.activate(t.doc.id)
      return tab()
    }
    const same = (t: Tab) => {
      const next = at(t)
      ensure(
        next.doc === t.doc &&
          next.past === t.past &&
          JSON.stringify(next.view) === JSON.stringify(t.view),
        'cross-tab write ' + t.doc.name,
      )
    }
    at(a)
    w.selectTool('fbSmudge')
    fb.setFB({ output: 'fbDirect' })
    fb.configureFB({ strength: 100 })
    modify({ size: 12, smoothing: 0, opacity: 100, flow: 100 })
    const p = point({ x: 23.5, y: 20.5 }),
      q = point({ x: 39.5, y: 20.5 })
    const sm = begin(tab(), false, p, undefined, undefined, prepareFB(tab()))
    sm.engine.path.add(p)
    sm.engine.path.add(q)
    sm.engine.path.finish()
    sm.flush(Infinity, true)
    ensure(usePaintPreview.getState().frame, 'preview')
    at(b)
    sm.flush()
    ensure(sm.ended && !usePaintPreview.getState().frame && !sm.commit(), 'stale smudge')
    tabs.forEach(same)
    w.selectTool('stamp')
    cl.define(at(a), p)
    cl.editSlot({ aligned: false, scope: 'clCurrent' })
    at(d)
    modify({ size: 9, hardness: 100, flow: 100, opacity: 100 })
    const pixel = () => Array.from(render(tab().doc).getImageData(39, 20, 1, 1).data)
    const stamp = () => {
      const op = begin(tab(), false, q, undefined, prepare(tab(), q))
      op.engine.path.add(q)
      op.engine.path.finish()
      op.flush(Infinity, true)
      return op
    }
    const first = stamp()
    ensure(first.commit(), 'clone')
    const copy = pixel()
    ensure(copy.join() === '37,65,103,255', 'clone ' + copy)
    const clone = tab()
    ;[a, b, c].forEach(same)
    at(d)
    w.close(a.doc.id)
    ensure(!cl.sourceOf(cl.current()), 'closed source')
    w.history('undo')
    ensure(pixel()[3] === 0, 'undo')
    w.history('redo')
    ensure(pixel().join() === copy.join() && tab().stateId === clone.stateId, 'redo')
    w.close(b.doc.id)
    w.selectTool('brush')
    choose('foreground', { hex: '#ff6633', alpha: 100 })
    modify({ opacity: 0 })
    const silent = begin(tab())
    silent.engine.path.add(q)
    silent.engine.path.finish()
    silent.flush()
    ensure(!silent.commit() && tab().stateId === clone.stateId, 'zero opacity')
    modify({ opacity: 100 })
    const pending = begin(tab())
    pending.engine.path.add(q)
    pending.engine.path.finish()
    pending.flush(Infinity, true)
    ensure(usePaintPreview.getState().frame && (await saveRecoveryCopies()), 'backup')
    const rows = await storage.list('recovery')
    ensure(
      rows.length === 2 &&
        rows.some(
          (row: { id: string; stateId: string }) =>
            row.id === clone.session && row.stateId === clone.stateId,
        ),
      'rows ' + rows.length,
    )
    return { copy, id: clone.session, other: c.session }
  })
  await page.reload()
  const recovered = await page.evaluate(async ({ id, other }) => {
    const load = (k: string) => import('/src/' + k + '.ts'),
      { useWorkspace } = await load('stores/workspace'),
      w = useWorkspace.getState()
    const { deserialize, serialize } = await load('engines/file/project/io'),
      { storage } = await load('services/storage/database'),
      { render } = await load('engines/file/output'),
      { getTab } = await load('services/selection')
    const rows = await storage.list('recovery'),
      sig = new AbortController().signal
    const original = await deserialize(rows.find((r: { id: string }) => r.id === id).file, sig)
    w.add(original.doc)
    const pixel = Array.from(render(getTab().doc).getImageData(39, 20, 1, 1).data)
    w.perform({ kind: 'newLayer' })
    const saved = await serialize(getTab().doc, getTab().view, sig)
    const reopened = await deserialize(saved.file, sig)
    return {
      pixel,
      other: rows.some((r: { id: string }) => r.id === other),
      extra: reopened.doc.layers.length - original.doc.layers.length,
    }
  }, snapshot)
  expect(recovered).toEqual({ pixel: snapshot.copy, other: true, extra: 1 })
})
