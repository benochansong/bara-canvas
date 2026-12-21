import { expect, test } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Drawing · visible composite limits, empty selections, alpha lock and stale Worker isolation', async ({
  page,
}) => {
  test.setTimeout(90000)
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { useWorkspace: w } = await load('stores/workspace'),
      a = w.getState()
    const { getTab, apply } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { createDocument } = await load('core/document/model'),
      { resources } = await load('services/resources')
    const { surface } = await load('engines/blend/renderer')
    const { layer } = await load('services/layerMask')
    const { point } = await load('engines/brush/path'),
      { begin, reason } = await load('services/brush')
    const { switchTool, modify, profile } = await load('stores/drawing')
    const { magic } = await load('services/magicEraser')
    const { build, at } = await load('engines/selection/mask')
    const doc = { name: 'Pair', width: 512, height: 256, background: 'transparent' }
    const g = surface(doc.width, doc.height)
    g.fillStyle = 'white'
    g.fillRect(0, 0, 512, 256)
    const original = resources.add(await createImageBitmap(g.canvas))
    a.add(createDocument(doc, original))
    const id = layer(tab()).id
    a.perform({ kind: 'newLayer' })
    a.selectTool('brush')
    switchTool('pencil')
    const stroke = (x: number, y: number) => {
      const p = point({ x, y }),
        s = begin(tab(), false, p)
      s.engine.path.add(p)
      s.engine.path.finish()
      s.flush()
      return s.commit()
    }
    modify({ size: 256 })
    stroke(320, 128)
    const upper = layer(tab()).resourceId
    a.selectLayer(id)
    switchTool('magicEraser')
    const seed = { x: 50, y: 50 }
    const single = await magic(tab(), seed, profile()).run()
    modify({ all: true })
    const merged = await magic(tab(), seed, profile()).run()
    const start = begin(tab(), false, seed, merged.mask)
    start.engine.path.add(point(seed))
    start.engine.path.finish()
    start.flush()
    start.commit()
    const saved = layer(tab()).resourceId
    const last = tab().doc.layers.at(-1)!.resourceId
    const clear = await magic(tab(), seed, profile()).run()
    const pending = magic(tab(), { x: 300, y: 128 }, profile()).run()
    const old = tab()
    a.add(createDocument({ ...doc, name: 'Other' }))
    const stale = await pending
    a.close(tab().doc.id)
    a.activate(old.doc.id)
    a.perform({ kind: 'lock', key: 'alphaLock', value: true })
    const warning = reason(tab())
    a.perform({ kind: 'lock', key: 'alphaLock', value: false })
    apply(tab(), build(doc))
    switchTool('eraser')
    const n = tab().past.length
    const empty = stroke(300, 128),
      delta = tab().past.length - n
    const out = {
      single: at(single.mask, 300, 128),
      merged: at(merged.mask, 300, 128),
      upper: upper === last,
      current: saved === layer(tab()).resourceId,
      clear: !clear,
      stale: !stale,
      warning,
      empty,
      delta,
    }
    a.close(tab().doc.id)
    return { ...out, retained: resources.count }
  })
  expect(result).toEqual({
    single: 255,
    merged: 0,
    upper: true,
    current: true,
    clear: true,
    stale: true,
    warning: 'drLocked',
    empty: false,
    delta: 0,
    retained: 0,
  })
})
