import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Dynamics · four simulated rates, 28 size combinations, history, cancellation and release', async ({
  page,
}) => {
  test.setTimeout(300000)
  await page.goto('/')
  const results = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { getTab } = await load('services/selection'),
      tab = (): Tab => getTab(),
      a = (await load('stores/workspace')).useWorkspace.getState()
    const { createDocument } = await load('core/document/model'),
      { begin } = await load('services/brush'),
      { point } = await load('engines/brush/input')
    const { applyPen, pressureChange } = await load('stores/dynamics'),
      { adjust, choose } = await load('stores/brush')
    const { cache } = await load('engines/brush/tip'),
      { viewStats } = await load('engines/brush/raster'),
      { resources } = await load('services/resources')
    const frame = () => new Promise(requestAnimationFrame)
    const rows: number[][] = [],
      streams: number[][] = []
    let repeated = 0,
      undo = 0
    for (const [width, height] of [
      [512, 512],
      [1920, 1080],
      [3840, 2160],
      [7680, 4320],
    ] as const) {
      a.add(createDocument({ name: 'Test ' + width, width, height, background: 'transparent' }))
      a.perform({ kind: 'newLayer' })
      a.perform({ kind: 'newLayer' })
      applyPen('basicPen')
      await frame()
      await frame()
      function draw(size: number, count: number, hz: number, j: number) {
        adjust({ size, opacity: 80 })
        choose('foreground', { hex: j % 2 ? '#f34681' : '#228abb', alpha: 100 })
        const start = performance.now(),
          s = begin(tab()),
          path = s.engine.path
        for (let i = 0; i < count; i++) {
          const v = i / (count - 1),
            raw = 0.2 + 0.8 * Math.abs(Math.sin(v * 12.5)),
            x = width / 2 + (count > 10 ? width * 0.75 * (v - 0.5) : size * 0.05 * v),
            y = height / 2 + (count > 10 ? 90 * Math.sin(v * 13) : 0) + 0.5
          path.add({
            ...point({ x, y }),
            pointerType: 'pen',
            time: (1000 * i) / hz,
            raw,
            pressure: raw,
            tiltY: 40,
            twist: (i + 356) % 360,
          })
        }
        const request = performance.now()
        const id = requestAnimationFrame(() => {})
        const toFrame = performance.now() - start
        cancelAnimationFrame(id)
        path.finish()
        while (!s.flush(10)) continue
        if (!s.commit() || path.metrics.samples !== count) throw Error('input loss')
        const m = path.metrics
        return [
          width,
          size,
          hz,
          m.samples,
          m.dabs,
          m.received - start,
          m.processing,
          m.dynamics + m.evaluated,
          Math.max(0, m.generated - m.evaluated),
          request - start,
          toFrame,
          m.tiles,
          m.commit,
          m.lag,
          s.engine.tiles.size,
          cache.bytes,
          Math.round(
            ((performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
              ?.usedJSHeapSize ?? 0) / 1048576,
          ),
        ].map((v) => +v.toFixed(3))
      }
      for (const [j, size] of [1, 5, 30, 100, 500, 1000, 2500].entries()) {
        rows.push(draw(size, 5, 120, j))
        await frame()
      }
      if (width === 1920) {
        applyPen('concept')
        for (const hz of [60, 120, 240, 500]) {
          streams.push(draw(30, hz, hz, hz))
          await frame()
        }
        const start = performance.now()
        for (let i = 0; i < 105; i++) {
          applyPen(i % 2 ? 'basicPen' : 'concept')
          pressureChange({ curve: i % 2 ? 'soft' : 'firm' })
          draw(6, 5, 120, i)
        }
        repeated = +(performance.now() - start).toFixed(2)
        undo = tab().past.length
        for (let i = 0; i < undo; i++) a.history('undo')
        for (let i = 0; i < undo; i++) a.history('redo')
        if (tab().past.length !== undo) throw Error('history')
      }
      const prior = tab().doc,
        s = begin(tab())
      s.engine.path.add(point({ x: 20, y: 20 }))
      s.flush(3, true)
      s.cancel()
      if (tab().doc !== prior) throw Error('cancel')
      a.close(tab().doc.id)
      await frame()
      if (resources.count || viewStats().count) throw Error('resources')
    }
    return { rows, streams, repeated, undo }
  })
  console.log('BENCH33 ' + JSON.stringify(results))
  expect(results.rows).toHaveLength(28)
  expect(results.streams).toHaveLength(4)
  expect(results.undo).toBe(100)
})
