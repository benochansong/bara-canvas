import { test, expect } from '@playwright/test'
import type { Node } from '../src/engines/lasso/path'
test('Magnetic · local search and 10,000 point masks through 8K', async ({ page: p }) => {
  test.setTimeout(120000)
  await p.goto('/')
  const rows = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { Client } = await load('engines/magnetic/client'),
      { initial } = await load('engines/magnetic/settings'),
      { raster } = await load('engines/lasso/raster'),
      { feather } = await load('engines/selection/filters'),
      { straight, add } = await load('engines/magnetic/anchors'),
      { empty } = await load('engines/magnetic/model')
    const now = () => performance.now()
    const stats = []
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [4096, 4096],
      [7680, 4320],
      [8192, 8192],
    ] as const) {
      const doc = { width, height },
        client = new Client(),
        x = width / 2,
        y = height / 2
      const read = async (b: DOMRect, s: number) => {
        const data = new Uint8ClampedArray(4 * b.width * b.height)
        for (let i = 0; i < data.length / 4; i++) {
          const g = Math.floor((b.x + (i % b.width)) * s) < x ? 94 : 135,
            noise = (i * 17) % 19
          data.set([g + noise, g - noise, g, 255], i * 4)
        }
        return { width: b.width, height: b.height, data }
      }
      const run = (dx: number, dy: number, start?: Node) =>
        client.run(
          'demo',
          { doc, start, end: { x: x + dx, y: y + dy }, o: { ...initial, contrast: 3 }, radius: 16 },
          read,
        )
      let peak = 0
      const sample = () => {
        peak = Math.max(
          peak,
          (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
            ?.usedJSHeapSize ?? 0,
        )
      }
      const timer = setInterval(sample, 12)
      let t = now()
      const first = await run(0, 0)
      const cold = now() - t
      const target = await run(0, 30, first.points[0])
      t = now()
      const cached = await run(0, 32, first.points[0])
      const preview = now() - t
      const extra = await run(130, 0)
      const pins: number[] = []
      for (const count of [10, 50, 100, 500]) {
        let w = empty(initial)
        t = now()
        for (let i = 0; i < count; i++)
          w = add(w, straight(w.points.at(-1), { x: x + i, y }), 'manual', initial)
        pins.push(now() - t)
        if (w.magnetic.anchors.length !== count) throw Error('anchors')
      }
      const points = Array.from({ length: 10000 }, (_, i) => ({
        x: x + 400 * Math.cos((6 * Math.PI * i) / 10000),
        y: y + 380 * Math.sin((10 * Math.PI * i) / 10000),
        k: 'free',
      }))
      t = now()
      const mask = raster(doc, points, { aa: true, rule: 'evenodd', radius: 0 })
      const rasterMs = now() - t
      t = now()
      const soft = feather(mask, 3)
      const featherMs = now() - t
      sample()
      clearInterval(timer)
      stats.push({
        width,
        height,
        cold,
        analysis: first.stats.ms,
        tiles: first.stats.misses,
        extra: extra.stats.ms,
        search: target.stats.ms,
        preview,
        hits: cached.stats.hits,
        reused: cached.stats.reused,
        bytes: extra.stats.peak,
        peak,
        pins,
        rasterMs,
        featherMs,
        count: soft.count,
      })
      client.clear()
    }
    return stats
  })
  console.log('PERF23', JSON.stringify(rows))
  for (const row of rows) {
    expect(row.count).toBeGreaterThan(100000)
    expect(row.reused).toBe(true)
    expect(row.bytes).toBeLessThanOrEqual(24 * 1024 * 1024)
  }
})
