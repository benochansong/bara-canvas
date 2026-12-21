import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Layer Mask · 1080p/4K/8K sparse allocation, tile sharing, cancellation and stale workers', async ({
  page,
}) => {
  test.setTimeout(150000)
  await page.goto('/')
  const results = await page.evaluate(async () => {
    const load = (k: string) => import('/src/' + k + '.ts'),
      { useWorkspace } = await load('stores/workspace'),
      w = useWorkspace.getState()
    const { getTab, record } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { layer } = await load('services/layerMask'),
      m = () => layer(tab()).pasteMask
    const { createDocument } = await load('core/document/model')
    const { addMask, changeMask, fillMask, loadMask } = await load('services/masks'),
      { useMasks } = await load('services/maskSession')
    const { begin } = await load('services/brush'),
      { point } = await load('engines/brush/input')
    const { modify } = await load('stores/drawing'),
      { choose } = await load('stores/brush')
    const { shape } = await load('engines/selection/shapes'),
      { at } = await load('engines/selection/mask')
    const check = (ok: unknown, s: string) => {
      if (!ok) throw Error(s)
    }
    const ms = () => performance.now(),
      results = []
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [7680, 4320],
    ] as const) {
      w.add(createDocument({ name: 'stress', width, height, background: 'transparent' }))
      w.perform({ kind: 'newLayer' })
      w.selectTool('brush')
      const start = ms()
      addMask(tab(), 'lmReveal')
      const add = ms() - start
      check(m().pixels.bytes === 0, 'initial sparse')
      modify({ size: 36, flow: 100, opacity: 100, hardness: 100 })
      choose('foreground', { hex: '#000000', alpha: 100 })
      const stroke = (x: number, y: number) => {
        const t = ms(),
          op = begin(tab())
        op.engine.path.add(point({ x, y }))
        op.engine.path.finish()
        op.flush()
        check(op.commit(), 'stroke')
        return ms() - t
      }
      const first = stroke(256, 256),
        bytes = m().pixels.bytes,
        tile = m().pixels.tiles[0]
      check(
        bytes === 4 * 65536 && at(m().pixels, 256, 256) === 0 && at(m().pixels, 255, 255) === 0,
        'tile seam',
      )
      const next = stroke(600, 600)
      check(tile === m().pixels.tiles[0] && m().pixels.bytes === 5 * 65536, 'tile identity')
      const selection = shape(tab().doc, { x: 230, y: 230, width: 60, height: 60 })
      record(tab(), 'selNew', { active: selection })
      const prev = m()
      const task = fillMask(tab(), 144)
      check(useMasks.getState().cancel, 'worker')
      changeMask(tab(), 'delete')
      await task
      check(!m() && !useMasks.getState().cancel, 'delete while busy')
      w.history('undo')
      check(m() === prev, 'undo')
      const abort = fillMask(tab(), 55)
      useMasks.getState().cancel()
      await abort
      check(m() === prev, 'cancel')
      const t = ms()
      await fillMask(tab(), 144)
      const fill = ms() - t
      check(at(m().pixels, 256, 256) === 144 && at(m().pixels, 600, 600) === 0, 'worker fill')
      const s = ms()
      await loadMask(tab())
      check(at(tab().doc.marquee!.active, 256, 256) === 144, 'load')
      results.push({ width, add, first, next, bytes, fill, load: ms() - s })
      const stale = fillMask(tab(), 0)
      w.close(tab().doc.id)
      await stale
      check(!useMasks.getState().cancel && !useWorkspace.getState().tabs.length, 'close')
    }
    return results
  })
  console.log('MASK_PERF', JSON.stringify(results))
  expect(results).toHaveLength(3)
})
