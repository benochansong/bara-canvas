import { test, expect } from '@playwright/test'
test('Modify · exact disk radii on 1080p–8192², cancellation and dense seams', async ({
  page: p,
}) => {
  test.setTimeout(720000)
  await p.goto('/')
  const results = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { Tasks } = await load('engines/color/tasks'),
      { step, plan } = await load('engines/modify/settings'),
      { build, tile, at } = await load('engines/selection/mask')
    const tasks = new Tasks(
      () => new Worker('/src/workers/modify.worker.ts', { type: 'module' }),
      () => {
        throw Error('worker fallback')
      },
    )
    const rows = [],
      now = () => performance.now()
    let revision = 0
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [4096, 4096],
      [7680, 4320],
      [8192, 8192],
    ] as const) {
      const mask = build(
        { width, height },
        0,
        (_: number, x: number, y: number, w: number, h: number) =>
          tile(x, y, w, h, (u: number, v: number) => {
            const margin = 64 + (Math.floor(v / 128) % 3) * 7
            return v >= 64 &&
              v < height - 64 &&
              u >= margin &&
              u < width - margin &&
              (u < width / 2 - 80 || u >= width / 2 + 80) &&
              (u - 512) ** 2 + (v - 512) ** 2 > 240 ** 2
              ? 255
              : 0
          }),
      )
      const job = (steps: unknown[]) => ({
        plan: plan(steps),
        width,
        height,
        mask,
        map: 0,
        seeds: [],
        document: String(width),
        session: 'perf',
        settingsRevision: ++revision,
        selectionRevision: 1,
      })
      const run = async (steps: unknown[]) => {
        const start = now(),
          r = await tasks.run(job(steps)),
          s = r.selection
        if (!s.mask.count || s.mask.count > width * height) throw Error('bounds')
        return { time: Math.round(now() - start), s }
      }
      const times = []
      for (const r of [1, 3, 5, 10, 25, 50, 100, 250, 500, 1000]) {
        const { time, s } = await run([step('moExpand', { r })])
        if (s.mask.box.y !== Math.max(0, 64 - r) || s.removed) throw Error('expand ' + r)
        for (let x = 256; x < width - 256; x += 256) {
          if (Math.abs(width / 2 - x) < 160) continue
          if (at(s.mask, x - 1, 64) !== 255 || at(s.mask, x, 64) !== 255) throw Error('seam')
        }
        times.push(time)
      }
      const pending = [90, 120, 140].map((r) =>
        tasks.run(job([step('moSmooth', { r })])).then(
          () => false,
          (e: Error) => e.name === 'AbortError',
        ),
      )
      await new Promise((r) => setTimeout(r, 40))
      const start = now()
      tasks.clear()
      if (!(await Promise.all(pending)).every(Boolean)) throw Error('cancel')
      const cancel = now() - start
      const { time, s } = await run([
        step('moExpand', { r: 100 }),
        step('moContract', { r: 50 }),
        step('moFeather', { r: 50 }),
      ])
      if (!s.after.partial || !s.after.regions || s.mask.sum === mask.sum) throw Error('stale')
      rows.push({
        width,
        height,
        times,
        time,
        regions: s.after.regions,
        partial: s.after.partial,
        cancel: Math.round(cancel * 10) / 10,
        plane: s.planeBytes,
        source: mask.bytes,
        out: s.mask.bytes,
        heap: (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
          ?.usedJSHeapSize,
      })
      tasks.clear()
    }
    return rows
  })
  console.log('PERF27', JSON.stringify(results))
  expect(results).toHaveLength(5)
})
