import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Mask precision F · 4K and 8K edit, render, cancellation, two live masks and project reopen', async ({
  page,
}) => {
  test.setTimeout(240000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const rows = await page.evaluate(async () => {
    const load = (k: string) => import('/src/' + k + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState()
    const { getTab, record } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { layer } = await load('services/layerMask'),
      m = () => layer(tab()).pasteMask
    const { createDocument } = await load('core/document/model'),
      { shape } = await load('engines/selection/shapes')
    const { addMask } = await load('services/masks'),
      { askTransfer } = await load('services/maskTransfer')
    const { draft, changeAppearance, applyDraft, cancelDraft } = await load('services/maskEditor')
    const { render } = await load('engines/file/output'),
      { serialize, deserialize } = await load('engines/file/project/io')
    const { releaseDoc } = await load('engines/file/importer'),
      { featherBytes } = await load('engines/masks/feather')
    const { begin } = await load('services/brush'),
      { point } = await load('engines/brush/input')
    const { modify } = await load('stores/drawing'),
      { choose } = await load('stores/brush')
    const check = (ok: unknown, msg: string) => {
      if (!ok) throw Error(msg)
    }
    const now = () => performance.now(),
      delay = (n: number) => new Promise((r) => setTimeout(r, n))
    const heap = () =>
      (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize
    const sig = new AbortController().signal,
      rows = []
    for (const [width, height] of [
      [3840, 2160],
      [7680, 4320],
    ] as const) {
      w.add(createDocument({ name: 'Scale', width, height, background: 'transparent' }))
      const startHeap = heap()
      w.perform({ kind: 'newLayer' })
      const dst = layer(tab()).id
      w.perform({ kind: 'newLayer' })
      const second = layer(tab()).id
      w.perform({ kind: 'newLayer' })
      w.selectTool('brush')
      modify({ size: 112, flow: 100, opacity: 100, hardness: 100, smoothing: 0 })
      choose('foreground', { hex: '#2ba5ff', alpha: 100 })
      const op = begin(tab())
      op.engine.path.add(point({ x: 256, y: 256 }))
      op.engine.path.finish()
      op.flush()
      check(op.commit(), 'paint')
      const selection = shape(tab().doc, { x: 216, y: 216, width: 80, height: 80 }, true)
      record(tab(), 'selNew', { active: selection })
      addMask(tab(), 'lmShowSelection')
      record(tab(), 'selClear', { active: undefined })
      const initial = m(),
        n = tab().past.length
      changeAppearance(tab(), 'feather', 4)
      await delay(60)
      cancelDraft()
      check(initial === m(), 'abort')
      const start = now()
      for (const r of [12, 9, 1, 2, 7, 3.5]) changeAppearance(tab(), 'feather', r)
      applyDraft()
      while (draft() && now() - start < 45000) await delay(10)
      const feather = now() - start
      check(
        m().feather === 3.5 && m().pixels === initial.pixels && tab().past.length === n + 1,
        'last result',
      )
      const startRender = now(),
        ctx = render(tab().doc)
      const alpha = ctx.getImageData(295, 256, 1, 1).data[3]
      const renderMs = now() - startRender
      ctx.canvas.width = 0
      check(alpha > 80 && alpha < 200, 'render edge ' + alpha)
      askTransfer(tab(), 'mxDuplicate', second)
      const id = m().id
      check(id !== initial.id && m().pixels === initial.pixels, 'copy')
      askTransfer(tab(), 'mxMove', dst)
      for (let i = 0; i < 6; i++) {
        w.history('undo')
        check(layer(tab()).id === second, 'undo')
        w.history('redo')
        check(layer(tab()).id === dst && m().id === id, 'redo')
      }
      const encode = now(),
        archive = await serialize(tab().doc, tab().view, sig),
        save = now() - encode,
        cache = featherBytes()
      w.close(tab().doc.id)
      const decode = now(),
        restored = await deserialize(archive.file, sig),
        reopen = now() - decode
      const recovered: Tab['doc'] = restored.doc
      const masks = recovered.layers.flatMap((l) => (l.pasteMask ? [l.pasteMask] : []))
      check(
        masks.length === 2 &&
          masks.every((v) => v.feather === 3.5 && v.pixels?.sum === initial.pixels.sum),
        'recover',
      )
      const verify = render(recovered)
      check(verify.getImageData(295, 256, 1, 1).data[3] === alpha, 'restored render')
      verify.canvas.width = 0
      rows.push({
        width,
        height,
        feather,
        renderMs,
        save,
        reopen,
        alpha,
        cache,
        rawBytes: initial.pixels.bytes,
        startHeap,
        endHeap: heap(),
      })
      releaseDoc(recovered)
    }
    return rows
  })
  console.log('MASK_SCALE', JSON.stringify(rows))
  expect(rows).toHaveLength(2)
  expect(errors).toEqual([])
})
