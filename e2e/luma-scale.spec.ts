import { test, expect } from '@playwright/test'
test('H · measured previews, dynamic recalculation, cancellation and 4K–8K project round trips', async ({
  page,
}) => {
  test.setTimeout(460000)
  await page.goto('/')
  const stats = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { defaults } = await load('engines/luma/model'),
      { job } = await load('engines/channels/jobs')
    const { useWorkspace, current } = await load('stores/workspace'),
      w = useWorkspace.getState(),
      tab = () => current(useWorkspace.getState())
    const { createDocument } = await load('core/document/model'),
      { addAdjustments } = await load('services/adjustments'),
      { recipe, budget } = await load('services/luma')
    const { add, solid, change, empty } = await load('engines/channels/model'),
      { commit, layer } = await load('services/channels')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { signal } = new AbortController(),
      q = { ...defaults(), level: 2 },
      result = []
    const now = () => Math.round(performance.now()),
      heap = () =>
        Math.round(
          ((performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
            ?.usedJSHeapSize ?? 0) / 1048576,
        )
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [4096, 4096],
      [7680, 4320],
      [8192, 8192],
    ] as const) {
      const s = { width, height },
        n = width * height,
        im = { ...s, data: new Uint8Array(n * 4) }
      new Uint32Array(im.data.buffer).fill(0xff808080)
      const c = new AbortController()
      const cancelled = job('cancel', 'generate', [im, q], c.signal).then(
        () => false,
        (e: Error) => e.name === 'AbortError',
      )
      c.abort()
      if (!(await cancelled)) throw Error('cancel')
      const start = now(),
        a = await job('scale', 'lumaPreview', [im, q, undefined, 640], signal),
        p = now()
      if (a.thumbs.length !== 29 || a.pixels.sum !== a.pixels.width * a.pixels.height * 64)
        throw Error('preview')
      const m = await job('scale', 'generate', [im, q], signal),
        end = now()
      if (m.sum !== n * 64) throw Error('full')
      let live = 0,
        save = 0
      if (width === 3840 || width === 7680) {
        const d = createDocument({ ...s, name: 'H', background: 'white' })
        w.add(d)
        const ch = add(empty(), solid(s, 128), 'Sky')
        commit(tab(), ch)
        const binding = recipe(tab(), q, 'alpha:' + ch.items[0].id, true)
        addAdjustments(
          tab(),
          [{ kind: 'exposure', ev: 0, offset: 0, gamma: 1 }],
          undefined,
          'luStudio',
          { pixels: m, binding },
        )
        const from = now()
        commit(tab(), change(ch, ch.items[0].id, { pixels: solid(s, 255) }))
        if (layer(tab().doc).pasteMask.pixels.sum !== n * 255) throw Error('live')
        live = now() - from
        if (budget(d, 18).ok !== (width === 3840)) throw Error('budget')
        const start = now(),
          file = await serialize(tab().doc, tab().view, signal),
          back = await deserialize(file.file, signal)
        if (layer(back.doc).pasteMask.pixels.sum !== n * 255) throw Error('native')
        save = now() - start
        releaseDoc(back.doc)
        w.close(d.id)
      }
      result.push({ width, height, preview: p - start, full: end - p, live, save, heap: heap() })
    }
    return result
  })
  console.log('LUMA_SCALE', JSON.stringify(stats))
  expect(stats.length).toBe(5)
})
