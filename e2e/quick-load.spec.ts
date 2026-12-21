import { test, expect } from '@playwright/test'
test('Quick · local processing, brush widths, cache, high quality and cancellation to 8192²', async ({
  page: p,
}) => {
  test.setTimeout(180000)
  await p.goto('/')
  const rows = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { Tasks } = await load('engines/color/tasks'),
      { defaults } = await load('engines/quick/settings'),
      { start } = await load('engines/quick/brush')
    const tasks = new Tasks(
      () => new Worker('/src/workers/quick.worker.ts', { type: 'module' }),
      () => {
        throw Error('Worker failed')
      },
    )
    const now = () => performance.now(),
      rows = []
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [4096, 4096],
      [7680, 4320],
      [8192, 8192],
    ] as const) {
      const doc = { width, height },
        cx = width / 2,
        cy = height / 2
      const read = async (b: DOMRect) => {
        const data = new Uint8ClampedArray(4 * b.width * b.height)
        for (let j = 0; j < b.height; j++)
          for (let i = 0; i < b.width; i++) {
            const x = i + b.x,
              y = j + b.y,
              k = (j * b.width + i) * 4
            const part = Math.abs(x - cx) < 515 && Math.abs(y - cy) < 515
            data[k] = part ? 19 : 238
            data[k + 1] = part ? 23 : 208 + ((x + y) % 32)
            data[k + 2] = part ? 59 : 200
            data[k + 3] = 255
          }
        return { ...b, data }
      }
      const run = async (
        size: number,
        preview = false,
        quality = 'mgBalanced',
        mode = 'replace',
        old?: unknown,
        range = 128,
      ) => {
        const o = { ...defaults, quality, size, range, aa: false }
        const stroke = start(o, mode, { x: cx, y: cy, time: 0, pressure: 1 })
        const t = now()
        const v = await tasks.run(
          { doc, source: width + 'x' + height, o, old, strokes: [stroke], preview },
          read,
        )
        return { mask: v.mask, wall: now() - t, ...v.stats }
      }
      const times = []
      for (const size of [5, 20, 50, 100, 250, 500, 1000]) times.push((await run(size, true)).wall)
      const { mask, ...cold } = await run(50, false, 'mgQuality', 'replace', undefined, 800)
      const hot = await run(50, false, 'mgQuality', 'replace', undefined, 800)
      if (mask.count !== 1029 ** 2 || hot.mask.count !== mask.count || !hot.warm)
        throw Error('bounds/cache ' + mask.count)
      const a = await run(50, false, 'mgBalanced', 'subtract', mask, 800)
      if (a.mask.count) throw Error('negative seed')
      const pending = run(1000, false, 'mgQuality', 'replace', undefined, 12000).then(
        () => false,
        (e: Error) => e.name === 'AbortError',
      )
      await new Promise((r) => setTimeout(r, 18))
      const t = now()
      tasks.clear()
      if (!(await pending)) throw Error('cancel')
      const stop = now() - t
      const latest = await run(5)
      if (!latest.mask.count) throw Error('restart')
      rows.push({
        width,
        height,
        preview: times.reduce((s, v) => s + v) / 7,
        cold,
        hot: hot.wall,
        hits: hot.hits,
        stop,
        heap: (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
          ?.usedJSHeapSize,
      })
    }
    tasks.clear()
    return rows
  })
  console.log('PERF25', JSON.stringify(rows))
  expect(rows).toHaveLength(5)
})
