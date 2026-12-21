import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Brush · 32 sizes, frame timings, repeated history and 4K reload', async ({ page }) => {
  test.setTimeout(300000)
  const issues: string[] = []
  page.on('pageerror', (e) => issues.push(e.message))
  await page.goto('/')
  const data = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { useWorkspace: w } = await load('stores/workspace'),
      a = w.getState(),
      { getTab } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { createDocument } = await load('core/document/model'),
      { resources } = await load('services/resources')
    const { begin } = await load('services/brush'),
      { point } = await load('engines/brush/path'),
      { cache } = await load('engines/brush/tip')
    const { adjust, choose, state } = await load('stores/brush')
    const { diagnostics } = await load('engines/render/diagnostics'),
      { usage } = await load('core/history/memory')
    const { viewStats } = await load('engines/brush/raster')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { render } = await load('engines/file/output')
    const time = () => performance.now(),
      end = (start: number) => +(time() - start).toFixed(2)
    const frame = () => new Promise(requestAnimationFrame)
    const rows: number[][] = []
    let stress = {},
      verified = false
    for (const [width, height] of [
      [1024, 1024],
      [1920, 1080],
      [3840, 2160],
      [7680, 4320],
    ] as const) {
      a.add(createDocument({ name: 'Test ' + width, width, height, background: 'transparent' }))
      a.perform({ kind: 'newLayer' })
      a.perform({ kind: 'newLayer' })
      a.selectTool('brush')
      await frame()
      await frame()
      await frame()
      const paint = (x: number, y: number, distance: number) => {
        const start = time(),
          s = begin(tab())
        s.engine.path.add(point({ x, y }))
        s.flush()
        const first = end(start),
          move = time()
        s.engine.path.add(point({ x: x + distance, y }))
        s.engine.path.finish()
        while (!s.flush(12)) continue
        const next = end(move),
          tiles = s.engine.tiles.size,
          stop = time()
        if (!s.commit()) throw Error('empty ' + x)
        return [first, next, tiles, end(stop)]
      }
      for (const [j, size] of [1, 5, 30, 100, 500, 1000, 2500, 5000].entries()) {
        adjust({ size, opacity: 80 })
        choose('foreground', { hex: j % 2 ? '#ff0000' : '#3399ff', alpha: 100 })
        cache.clear()
        const t = time()
        cache.get(state().settings, size)
        const tip = end(t)
        const before = time(),
          times = paint(width / 2 + 0.5, height / 2 + 0.5, Math.min(300, Math.max(30, size * 0.2)))
        await frame()
        await frame()
        const total = end(before),
          m = diagnostics.get(tab().session)
        const heap =
          (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
            ?.usedJSHeapSize ?? 0
        rows.push([
          width,
          size,
          tip,
          ...times,
          total,
          +m.ms.toFixed(2),
          cache.hits,
          cache.misses,
          Math.round(heap / 1048576),
          m.partials,
        ])
      }
      if (width === 1920) {
        const start = time()
        for (let i = 0; i < 105; i++) {
          adjust({ size: 5 + (i % 19) })
          paint(50 + i * 10, 32.5, i === 0 ? 1800 : 5)
          if (i % 12 === 0) await frame()
        }
        const ms = end(start),
          steps = tab().past.length
        for (let i = 0; i < steps; i++) a.history('undo')
        for (let i = 0; i < steps; i++) a.history('redo')
        stress = {
          ms,
          steps,
          history: usage(tab()).bytes,
          count: tab().past.length,
          views: viewStats(),
        }
      }
      if (width === 3840) {
        adjust({ size: 500 })
        for (let i = 0; i < 4; i++) paint(100, 100 + i * 150, 1150)
        a.zoom(1)
        await frame()
        a.zoom('fit')
        await frame()
        const sig = new AbortController().signal
        a.history('undo')
        a.history('redo')
        const f = await serialize(tab().doc, tab().view, sig),
          fresh = await deserialize(f.file, sig)
        const pixels = (t: Tab) => render(t.doc).getImageData(0, 0, width, height).data
        const before = pixels(tab()),
          after = pixels(fresh)
        verified = before.every((v: number, i: number) => v === after[i])
        releaseDoc(fresh.doc)
      }
      a.close(tab().doc.id)
      await frame()
      if (resources.count || viewStats().count) throw Error('leak ' + resources.count)
    }
    return { rows, stress, verified }
  })
  console.log('BENCH31 ' + JSON.stringify(data))
  expect(data.rows).toHaveLength(32)
  expect(data.verified).toBe(true)
  expect(data.stress).toMatchObject({ steps: 100, count: 100 })
  expect(issues).toEqual([])
})
