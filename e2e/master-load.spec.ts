import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Master · interactive brush latency and frame distribution by layer count', async ({
  page,
}) => {
  test.setTimeout(180000)
  const start = Date.now()
  await page.goto('/')
  await page.getByRole('button', { name: 'File', exact: true }).first().waitFor()
  const ready = Date.now() - start
  const result = await page.evaluate(async () => {
    const load = (k: string) => import('/src/' + k + '.ts'),
      { useWorkspace } = await load('stores/workspace'),
      w = useWorkspace.getState()
    const { createDocument } = await load('core/document/model'),
      { getTab } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { begin } = await load('services/brush'),
      { point } = await load('engines/brush/input'),
      { modify } = await load('stores/drawing'),
      { choose } = await load('stores/brush'),
      { usage } = await load('core/history/memory')
    const time = () => performance.now(),
      frame = () => new Promise(requestAnimationFrame)
    const report = (xs: number[]) => {
      const sorted = xs.sort((a, b) => a - b)
      return [0.5, 0.95, 1].map((f) => +sorted[Math.ceil(f * xs.length) - 1]!.toFixed(2))
    }
    const rows = []
    // Empty layers share no dense image buffers. Use the 8K stress suites for large allocations.
    for (const [width, height, n] of [
      [512, 512, 1],
      [1024, 1024, 5],
      [1920, 1080, 10],
      [3840, 2160, 20],
      [1920, 1080, 50],
    ] as const) {
      w.add(createDocument({ name: 'Load', width, height, background: 'transparent' }))
      for (let j = 0; j < n; j++) w.perform({ kind: 'newLayer' })
      w.selectTool('brush')
      modify({ size: 30, hardness: 85, flow: 90, smoothing: 0 })
      await frame()
      await frame()
      const first = [],
        drag = [],
        raf = [],
        undo: number[] = [],
        redo: number[] = []
      for (let i = -3; i < 30; i++) {
        choose('foreground', { hex: i % 2 ? '#c85738' : '#1491aa', alpha: 100 })
        const start = time(),
          p = begin(tab())
        p.engine.path.add(point({ x: 54, y: 70 + 12 * i }))
        p.flush(Infinity, true)
        const a = time()
        p.engine.path.add(point({ x: 354, y: 70 + 12 * i }))
        p.engine.path.finish()
        p.flush()
        if (!p.commit()) throw Error('no stroke')
        const b = time()
        await frame()
        if (i >= 0) {
          first.push(a - start)
          drag.push(b - a)
          raf.push(time() - start)
        }
      }
      const bytes = usage(tab()).bytes
      for (const [name, values] of [
        ['undo', undo],
        ['redo', redo],
      ] as const)
        for (let i = 0; i < 30; i++) {
          const before = tab(),
            t = time()
          w.history(name)
          values.push(time() - t)
          if (tab().stateId === before.stateId) throw Error(name + ' ' + i)
        }
      rows.push({
        width,
        layers: tab().doc.layers.length - 1,
        first: report(first),
        drag: report(drag),
        raf: report(raf),
        undo: report(undo),
        redo: report(redo),
        bytes,
      })
      w.close(tab().doc.id)
      await frame()
    }
    return rows
  })
  console.log('MASTER_LOAD', JSON.stringify({ ready, result }))
  expect(result.map((r) => r.layers)).toEqual([1, 5, 10, 20, 50])
})
