import { test, expect } from '@playwright/test'
test('Wand · full resolution RGB / Lab, stripes, reclassification and cancellation through 8192²', async ({
  page: p,
}) => {
  test.setTimeout(180000)
  await p.goto('/')
  const results = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { Tasks } = await load('engines/color/tasks'),
      { defaults } = await load('engines/wand/settings'),
      { createEngine } = await load('engines/wand/engine')
    const { lab, de00 } = await load('engines/color/space')
    const now = () => performance.now(),
      rows = []
    const tasks = new Tasks(
      () => new Worker('/src/workers/wand.worker.ts', { type: 'module' }),
      createEngine,
    )
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [4096, 4096],
      [7680, 4320],
      [8192, 8192],
    ] as const) {
      const read = async (b: DOMRect) => {
        const data = new Uint8ClampedArray(4 * b.width * b.height)
        for (let j = 0; j < b.height; j++) {
          const n = Math.floor(((j + b.y) * 256) / height)
          for (let i = 0; i < b.width; i++) {
            const x = b.x + i,
              k = (j * b.width + i) * 4
            data[k] = x < width / 4 ? 255 : 0
            data[k + 1] = x < width / 4 ? 255 : n
            data[k + 2] = x < width / 4 ? 255 : 0
            data[k + 3] = 255
          }
        }
        return { ...b, data }
      }
      const query = (metric = 'cwMax', contiguous = true, tolerance = 0) => ({
        doc: { width, height },
        source: width + 'x' + height,
        seed: { x: 0, y: 0 },
        kind: 'wand',
        o: { ...defaults, metric, tolerance, contiguous, aa: false },
      })
      const run = async (q: unknown) => {
        const start = now(),
          v = await tasks.run(q, read)
        if (v.mask.count !== (width * height) / 4) throw Error('count ' + v.mask.count)
        return { wall: now() - start, ...v.stats }
      }
      const first = await run(query()),
        global = await run(query('cwMax', false)),
        replay = await run(query('cwMax', false, 12)),
        labMs = await run(query('cw76', false))
      let s = now(),
        sum = 0
      const a = lab(200, 128, 55)
      for (let i = 0; i < 50000; i++) sum += lab(i % 256, 135, 56)[0]
      const convert = now() - s
      s = now()
      const b = lab(10, 29, 97)
      for (let i = 0; i < 50000; i++) sum += de00(a, [b[0] + (i % 100), b[1], b[2]])
      const delta = now() - s
      const aborted = tasks.run(query('cw00'), read).then(
        () => false,
        (e: Error) => e.name === 'AbortError',
      )
      await new Promise((r) => setTimeout(r, 20))
      s = now()
      tasks.clear()
      if (!(await aborted) || !Number.isFinite(sum)) throw Error('cancel')
      const cancel = now() - s
      rows.push({
        width,
        height,
        first,
        global: global.wall,
        replay: replay.wall,
        hits: replay.hits,
        labMs: labMs.wall,
        convert,
        delta,
        cancel,
        heap: (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
          ?.usedJSHeapSize,
      })
    }
    return rows
  })
  console.log('PERF24', JSON.stringify(results))
  expect(results).toHaveLength(5)
})
