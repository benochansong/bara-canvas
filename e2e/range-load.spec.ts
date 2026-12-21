import { test, expect } from '@playwright/test'
test('Range · full 1080p to 8192², 1–64 samples and cancelled spatial jobs', async ({
  page: p,
}) => {
  test.setTimeout(240000)
  await p.goto('/')
  const rows = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { Tasks } = await load('engines/color/tasks'),
      { defaults, swatch } = await load('engines/range/settings')
    const tasks = new Tasks(
      () => new Worker('/src/workers/range.worker.ts', { type: 'module' }),
      () => {
        throw Error('worker fallback')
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
      const read = async (b: DOMRect) => {
        const data = new Uint8ClampedArray(b.width * b.height * 4),
          pixels = new Uint32Array(data.buffer)
        for (let y = 0; y < b.height; y++)
          for (let part = 0; part < 8; part++) {
            const i = ((b.y + y) % 8) * 8 + part
            pixels.fill(
              0xff000000 | (i * 3) | ((255 - i * 2) << 8) | ((i * 4) << 16),
              b.width * y + (b.width * part) / 8,
              b.width * y + (b.width * (part + 1)) / 8,
            )
          }
        return { ...b, data }
      }
      const samples = Array.from({ length: 64 }, (_, i) =>
        swatch({ x: i * 8, y: i * 5 }, [i * 3, 255 - i * 2, i * 4, 255]),
      )
      const query = (
        n: number,
        space: string,
        fuzz = 0,
        mode = 'crSampled',
        localized = false,
      ) => ({
        doc: { width, height },
        scale: 1,
        source: width + '-' + height,
        o: { ...defaults, mode, space, fuzz, localized, alpha: [255, 255, 0, 0] },
        samples: samples.slice(0, n),
      })
      const run = async (q: ReturnType<typeof query>) => {
        const t = now(),
          r = await tasks.run(q, read)
        if (
          !q.o.fuzz &&
          q.o.mode === 'crSampled' &&
          r.mask.count !== (width * height * q.samples.length) / 64
        )
          throw Error(q.o.space + ' ' + r.mask.count)
        if (q.o.mode === 'crAlpha' && r.mask.count !== width * height) throw Error('alpha')
        return { wall: now() - t, ...r.stats }
      }
      const counts = [1, 4, 8, 16, 32, 64]
      const first = await run(query(1, 'cwNormalized')),
        times = [first.wall]
      for (const n of counts.slice(1)) times.push((await run(query(n, 'cwNormalized'))).wall)
      const fuzz = await run(query(64, 'cwNormalized', 20))
      const less = await run(query(16, 'cwNormalized', 20))
      const lab = await run(query(16, 'cw76'))
      const methods = []
      for (const metric of ['cw00', 'crHSV', 'crHSL', 'crMidtones', 'crAlpha']) {
        const q =
          metric === 'crAlpha' || metric === 'crMidtones'
            ? query(0, 'cwMax', 0, metric)
            : query(8, metric)
        methods.push((await run(q)).wall)
      }
      const q = query(20, 'cw76', 50, 'crSampled', true)
      for (let i = 16; i < 20; i++) q.samples[i].exclude = true
      const pending = [32, 44, 55].map((fuzziness) =>
        tasks.run({ ...q, o: { ...q.o, fuzz: fuzziness, range: fuzziness } }, read).then(
          () => false,
          (e: Error) => e.name === 'AbortError',
        ),
      )
      await new Promise((r) => setTimeout(r, 24))
      const stop = now()
      tasks.clear()
      if (!(await Promise.all(pending)).every(Boolean)) throw Error('cancel')
      const cancel = now() - stop
      const next = query(1, 'cw76')
      next.samples = [samples[47]]
      const r = await tasks.run(next, read)
      if (r.mask.count !== (width * height) / 64 || r.mask.box.x !== (width * 7) / 8)
        throw Error('latest')
      const round = (v: number) => Math.round(v * 10) / 10
      rows.push({
        width,
        height,
        times: times.map(round),
        methods: methods.map(round),
        fuzz: round(fuzz.wall),
        less: round(less.wall),
        lab: round(lab.wall),
        cache: fuzz.distanceHits,
        hist: round(first.histogram),
        palette: round(first.palette),
        conversion: round(first.conversion),
        worker: round(first.ms),
        buffers: first.buffers,
        cancel: round(cancel),
        heap: (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
          ?.usedJSHeapSize,
      })
      tasks.clear()
    }
    return rows
  })
  console.log('PERF26', JSON.stringify(rows))
  expect(rows).toHaveLength(5)
})
