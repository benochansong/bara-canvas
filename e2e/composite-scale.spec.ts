import { test, expect } from '@playwright/test'
test('I · composite budget, full 4K, 8K previews and cancellation', async ({ page }) => {
  test.setTimeout(420000)
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { item, defaults } = await load('engines/composite/model'),
      { run } = await load('engines/composite/jobs'),
      { estimate, canvas } = await load('engines/composite/geometry')
    const { useWorkspace, current } = await load('stores/workspace'),
      w = useWorkspace.getState(),
      tab = () => current(useWorkspace.getState()),
      { createDocument } = await load('core/document/model')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer'),
      { commitComposite, read, session } = await load('services/composite')
    const { signal } = new AbortController(),
      now = () => Math.round(performance.now()),
      log = []
    const heap = () =>
      Math.round(
        ((performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
          ?.usedJSHeapSize ?? 0) / 1048576,
      )
    const progress = () => {}
    for (const [width, height, count] of [
      [1920, 1080, 3],
      [3840, 2160, 2],
      [4096, 4096, 2],
      [7680, 4320, 2],
      [8192, 8192, 2],
      [512, 384, 5],
      [512, 384, 10],
      [512, 384, 20],
    ] as const) {
      const items = Array.from({ length: count }, (_, i) => {
        const reduced = width === 8192 && i === 1
        const w = reduced ? 1024 : width,
          h = reduced ? 1024 : height
        const im = { width: w, height: h, data: new Uint8Array(w * h * 4) }
        const a = new Uint32Array(im.data.buffer)
        a.fill(0xff907655)
        for (let y = 0; y < h; y += 55)
          for (let x = 0; x < w; x += 65) a.fill(0xff4080cf, y * w + x, y * w + x + 20)
        return item(im, 'Frame ' + (i + 1))
      })
      const d = {
        items,
        options: { ...defaults(), mode: 'exposureFusion', levels: 3 },
        reference: items[0].s.id,
      }
      const b = estimate(d, canvas(d)),
        t = now()
      const cancel = new AbortController()
      const task = run('cancel', 'compose', d, cancel.signal, progress, 640).then(
        () => false,
        (e: Error) => e.name === 'AbortError',
      )
      cancel.abort()
      if (!(await task)) throw Error('cancel')
      const start = now()
      const small = await run('preview', 'compose', d, signal, progress, 512)
      const preview = now() - start
      if (!small.image.data[3]) throw Error('preview')
      let full = 0,
        restore = 0,
        align = 0
      if (width === 3840 || width === 7680) {
        const before = now()
        await run('align', 'register', d, signal, progress)
        align = now() - before
        await run(
          'preview',
          'compose',
          { ...d, options: { ...d.options, levels: 2 } },
          signal,
          progress,
          512,
        )
      }
      if (width === 3840 || width === 1920) {
        const j = now()
        const r = await run('full', 'compose', d, signal, progress)
        full = now() - j
        if (r.image.width !== width || r.image.height !== height || r.image.data[3] !== 255)
          throw Error('dimensions')
        if (width === 3840) {
          const t0 = now(),
            doc = createDocument({ name: 'I', width, height, background: 'transparent' })
          w.add(doc)
          await commitComposite(tab(), d, r, 'group', signal)
          for (let i = 0; i < 4; i++) {
            w.history('undo')
            w.history('redo')
          }
          const file = await serialize(tab().doc, tab().view, signal),
            restored = (await deserialize(file.file, signal)).doc
          if (read(restored, session(restored)).items.length !== 2) throw Error('restore')
          releaseDoc(restored)
          w.close(doc.id)
          restore = now() - t0
        }
      }
      if (width >= 7680 && b.ok) throw Error('budget')
      log.push({
        width,
        height,
        count,
        estimate: Math.round(b.bytes / 1048576),
        cancel: start - t,
        preview,
        align,
        full,
        restore,
        heap: heap(),
      })
    }
    return log
  })
  console.log('COMPOSITE_SCALE', JSON.stringify(result))
  expect(result).toHaveLength(8)
})
