import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Mask } from '../src/engines/selection/mask'
test('Drawing · resolution matrix, 200 strokes, worker cancellation, 4K reopen', async ({
  page,
}) => {
  test.setTimeout(300000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const data = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { useWorkspace: w } = await load('stores/workspace'),
      a = w.getState()
    const { getTab } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { createDocument } = await load('core/document/model'),
      { resources } = await load('services/resources')
    const { surface } = await load('engines/blend/renderer'),
      { render } = await load('engines/file/output')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { point } = await load('engines/brush/path'),
      { begin } = await load('services/brush'),
      { magic } = await load('services/magicEraser')
    const { choose } = await load('stores/brush'),
      { switchTool, modify, select, profile } = await load('stores/drawing')
    const { diagnostics } = await load('engines/render/diagnostics')
    const sig = new AbortController().signal
    const time = () => performance.now(),
      ms = (t: number) => +(time() - t).toFixed(2),
      frame = () => new Promise(requestAnimationFrame)
    const log: number[][] = [],
      magicRows: number[][] = []
    const paint = (x: number, y: number, region?: Mask) => {
      const start = time(),
        s = begin(tab(), false, { x, y }, region)
      s.engine.path.add(point({ x, y }))
      s.engine.path.finish()
      s.flush()
      const latency = ms(start),
        commit = time()
      if (!s.commit()) throw Error('unchanged ' + x + ' ' + y)
      return [latency, ms(commit), s.engine.tiles.size]
    }
    let stress = 0,
      cancelled = false,
      verified = false
    for (const [width, height] of [
      [16, 16],
      [32, 32],
      [64, 64],
      [128, 128],
      [1024, 1024],
      [1920, 1080],
      [3840, 2160],
      [7680, 4320],
    ] as const) {
      const g = surface(width, height)
      g.fillStyle = 'white'
      g.fillRect(0, 0, width, height)
      g.fillStyle = '#636e83'
      g.fillRect(width * 0.5, height * 0.5, width * 0.25, height * 0.25)
      const id = resources.add(await createImageBitmap(g.canvas))
      g.canvas.width = 0
      a.add(
        createDocument({ name: 'Bench ' + width, width, height, background: 'transparent' }, id),
      )
      a.selectTool('brush')
      await frame()
      await frame()
      switchTool('magicEraser')
      if (width === 7680) {
        const task = magic(tab(), { x: 1, y: 1 }, profile())
        const old = tab().stateId,
          run = task.run()
        setTimeout(() => task.cancel(), 10)
        try {
          await run
        } catch {
          cancelled = tab().stateId === old
        }
      }
      const start = time()
      const result = await magic(tab(), { x: 1, y: 1 }, profile()).run()
      const elapsed = ms(start)
      const magicTime = paint(1, 1, result.mask)
      select('drFine')
      const bg = paint(width * 0.6, height * 0.6)
      magicRows.push([
        width,
        elapsed,
        +result.stats.ms.toFixed(2),
        +result.stats.fill.toFixed(2),
        magicTime[0]!,
        magicTime[1]!,
        bg[0]!,
      ])
      if (width === 3840) {
        a.history('undo')
        a.history('redo')
        const t = tab(),
          f = await serialize(t.doc, t.view, sig),
          fresh = await deserialize(f.file, sig)
        const pixels = (t: Tab) => render(t.doc).getImageData(0, 0, width, height).data
        const source = pixels(t),
          restored = pixels(fresh)
        verified = source.every((v: number, i: number) => v === restored[i])
        releaseDoc(fresh.doc)
      }
      a.history('undo')
      a.history('undo')
      await frame()
      await frame()
      const p = width / 2 + 0.5,
        q = height / 2 + 0.5
      for (const size of [1, 2, 5, 30, 100, 500, 1000, 5000]) {
        select('drOne')
        modify({ size })
        choose('foreground', { hex: '#4566ea', alpha: 100 })
        const a1 = paint(p, q)
        await frame()
        await frame()
        const first = diagnostics.get(tab().session)
        select('drHard')
        modify({ size })
        const a2 = paint(p, q)
        await frame()
        await frame()
        const end = diagnostics.get(tab().session)
        const heap =
          (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
            ?.usedJSHeapSize ?? 0
        log.push([
          width,
          size,
          ...a1,
          ...a2,
          +first.ms.toFixed(2),
          +end.ms.toFixed(2),
          end.full,
          end.partials,
          Math.round(heap / 1048576),
        ])
      }
      if (width === 1920) {
        const start = time()
        for (let i = 0; i < 100; i++) {
          select('drOne')
          paint(i, 0)
          select('drPixel')
          paint(i, 0)
          if (i % 10 === 0) {
            a.zoom(2)
            a.zoom(1)
            await frame()
          }
        }
        stress = ms(start)
        for (let i = 0; i < 100; i++) a.history('undo')
        for (let i = 0; i < 100; i++) a.history('redo')
      }
      a.close(tab().doc.id)
      await frame()
      if (resources.count) throw Error('leak ' + resources.count)
    }
    return { log, magicRows, cancelled, verified, stress }
  })
  console.log('BENCH32 ' + JSON.stringify(data))
  expect(data.log).toHaveLength(64)
  expect(data.cancelled).toBe(true)
  expect(data.verified).toBe(true)
  expect(errors).toEqual([])
})
