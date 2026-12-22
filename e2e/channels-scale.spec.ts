import { test, expect } from '@playwright/test'
test('H · packed data, full histogram and calculations on 2K–8K surfaces', async ({ page }) => {
  test.setTimeout(450000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (s: string) => import('/src/engines/channels/' + s + '.ts')
    const { job } = await load('jobs'),
      { empty, add, solid, extraBytes } = await load('model')
    const { defaults } = await load('packing'),
      { initial } = await load('pixels')
    const { signal } = new AbortController()
    const profiles = []
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [4096, 4096],
      [7680, 4320],
      [8192, 8192],
    ] as const) {
      const s = { width, height },
        counts = []
      let c = empty()
      for (let i = 1; i <= 50; i++) {
        c = add(c, solid(s, i))
        if ([1, 5, 10, 20, 50].includes(i)) counts.push(extraBytes(undefined, c))
      }
      profiles.push(counts)
    }
    const now = () => Math.round(performance.now()),
      heap = () =>
        Math.round(
          (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
            ?.usedJSHeapSize ?? 0,
        )
    async function bench(width: number) {
      const s = { width, height: width },
        n = width * width
      const start = now(),
        before = heap()
      const ao = solid(s, 255),
        rough = solid(s, 128),
        metal = solid(s, 0)
      const v = defaults('ORM', s)
      for (let i = 0; i < 3; i++) v.slots[i].source = 'alpha:' + i
      const sources = { 'alpha:0': ao, 'alpha:1': rough, 'alpha:2': metal }
      const result = await job(
        'H',
        'produce',
        [v, sources, 'png', [true, true, true, true]],
        signal,
      )
      const encoded = now()
      const bytes = result.files['Material_ORM.png']
      const pixel = await job('H', 'decode', [bytes], signal)
      const decoded = now(),
        after = heap()
      if (pixel.data.length !== 4 * n) throw Error('wrong size')
      for (let i = 0; i < pixel.data.length; i += 4)
        if (
          pixel.data[i] !== 255 ||
          pixel.data[i + 1] !== 128 ||
          pixel.data[i + 2] !== 0 ||
          pixel.data[i + 3] !== 255
        )
          throw Error('mismatch at ' + i)
      const read = now()
      const h = await job('H', 'histogram', [rough, 'gray', true], signal)
      const hist = now()
      if (h.count !== n || h.bins[128] !== n) throw Error('incomplete histogram')
      const a = await job('H', 'calculate', [rough, solid(s, 64), s, initial], signal)
      if (a.sum !== 32 * n) throw Error('incorrect 128 * 64')
      return {
        width,
        png: bytes.length,
        packMs: encoded - start,
        decodeMs: decoded - encoded,
        verifyMs: read - decoded,
        histMs: hist - read,
        calcMs: now() - hist,
        before,
        after,
      }
    }
    const timings = []
    for (const width of [2048, 4096, 8192]) timings.push(await bench(width))
    const c = new AbortController(),
      big = { width: 8192, height: 8192 }
    const pending = job(
      'H',
      'calculate',
      [solid(big, 3), solid(big, 7), big, initial],
      c.signal,
    ).catch((e: Error) => e.name)
    setTimeout(() => c.abort(), 120)
    let limit = false
    try {
      await job(
        'H',
        'produce',
        [defaults('ORM', { width: 10000, height: 10000 }), {}, 'png', []],
        signal,
      )
    } catch {
      limit = true
    }
    return { profiles, timings, cancelled: await pending, limit }
  })
  console.log('Channel performance', JSON.stringify(result))
  expect(result.profiles).toHaveLength(5)
  for (const profile of result.profiles) expect(profile).toEqual([768, 1792, 3072, 5632, 13312])
  expect(result.cancelled).toBe('AbortError')
  expect(result.limit).toBe(true)
  expect(errors).toEqual([])
})
