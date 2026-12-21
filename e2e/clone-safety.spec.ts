import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Source lifecycle, transformed layers, hidden and locked targets, stale reads and allocation failure', async ({
  page,
}) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState()
    const { getTab } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model')
    const { surface } = await load('engines/blend/renderer'),
      { render } = await load('engines/file/output')
    const { begin, reason } = await load('services/brush'),
      { prepare } = await load('services/clone'),
      cl = await load('stores/clone')
    const { capture } = await load('engines/clone/source')
    const { point } = await load('engines/brush/input')
    const { publish } = await load('services/smart')
    const check = (b: unknown, msg: string) => {
      if (!b) throw Error(msg)
    }
    const g = surface(256, 256)
    g.fillStyle = '#ff6442'
    g.fillRect(24, 20, 32, 32)
    const name = 'swatch',
      id = resources.add(await createImageBitmap(g.canvas))
    w.add(createDocument({ name, width: 256, height: 256, background: 'transparent' }, id))
    w.selectTool('stamp')
    cl.reset()
    const src = tab().doc.activeLayerId
    const change = (patch: object) => {
      const t = tab()
      publish(t, 'brush', {
        ...t.doc,
        layers: t.doc.layers.map((l) => (l.id === t.doc.activeLayerId ? { ...l, ...patch } : l)),
      })
    }
    for (const [transform, x, y] of [
      [[1, 0, 0, 1, 24, 18], 60, 50],
      [[0, 1, -1, 0, 156, 20], 124, 56],
      [[2, 0, 0, 2, 0, 0], 72, 64],
    ] as const) {
      change({ transform, locked: true })
      const s = capture(tab().doc, src, 'clCurrent', 'clImage')
      const rgb = [0, 0, 0]
      check(s.sample('clNearest')(x, y, rgb) === 1 && rgb[0] === 1, 'transform ' + x)
      check(reason(tab()) === 'brLocked', 'read only')
    }
    cl.define(tab(), { x: 72.5, y: 64.5 })
    w.perform({ kind: 'newLayer' })
    const id2 = tab().doc.activeLayerId
    change({ transform: [1, 0, 0, 1, 16, 20], positionLock: true })
    function draw() {
      const p = point({ x: 160.5, y: 160.5 }),
        t = tab(),
        plan = prepare(t, p),
        s = begin(t, false, p, undefined, plan)
      s.engine.path.add(p)
      s.engine.path.finish()
      return { s, plan }
    }
    const first = draw()
    first.s.flush()
    check(first.s.commit(), 'position lock')
    check(render(tab().doc).getImageData(160, 160, 1, 1).data[0] === 255, 'target matrix')
    for (const patch of [{ pixelLock: true }, { locked: true }, { visible: false }]) {
      change(patch)
      check(reason(tab()), 'blocked ' + JSON.stringify(patch))
      w.history('undo')
    }
    cl.editSlot({ aligned: false })
    cl.setup('clNew')
    const initial = tab()
    const fail = draw()
    fail.plan.paint.read = () => {
      throw new RangeError('simulated allocation failure')
    }
    let caught = false
    try {
      fail.s.flush()
    } catch {
      caught = true
      fail.s.cancel()
    }
    check(
      caught &&
        !fail.plan.snapshot.bytes &&
        tab().doc === initial.doc &&
        tab().past.length === initial.past.length,
      'abort',
    )
    const pending = draw()
    pending.s.flush(1, true)
    w.perform({ kind: 'deleteLayer' })
    check(
      !pending.s.commit() &&
        !pending.plan.snapshot.bytes &&
        !tab().doc.layers.some((l) => l.id === id2),
      'stale',
    )
    w.history('undo')
    w.selectLayer(src)
    change({ locked: false })
    w.perform({ kind: 'deleteLayer' })
    check(!cl.sourceOf(cl.current()), 'deleted source')
    w.history('undo')
    check(cl.sourceOf(cl.current()), 'recovered source')
    cl.setup('clActive')
    w.selectLayer(id2)
    cl.editSlot({ dx: 500 })
    const outside = draw()
    outside.s.flush()
    check(!outside.s.commit(), 'bounds')
    const noChange = tab()
    // The opaque layer underneath would make Current and Below non-transparent.
    cl.editSlot({ dx: 0, scope: 'clCurrent' })
    cl.define(tab(), { x: 56.5, y: 58.5 })
    const rgb = [0, 0, 0]
    check(
      capture(tab().doc, id2, 'clCurrent', 'clImage').sample('clLinear')(56.5, 58.5, rgb) === 0,
      'isolated transparent',
    )
    check(
      capture(tab().doc, id2, 'clBelow', 'clImage').sample('clLinear')(56.5, 58.5, rgb) === 1,
      'opaque below',
    )
    const transparent = draw()
    transparent.s.flush()
    check(!transparent.s.commit() && tab().doc === noChange.doc, 'transparent')
    return true
  })
  expect(result).toBe(true)
})
