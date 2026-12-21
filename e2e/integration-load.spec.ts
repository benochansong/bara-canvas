import { test, expect } from '@playwright/test'
test('Integration · image to mask and native archive on five document sizes', async ({ page }) => {
  test.setTimeout(480000)
  await page.goto('/')
  const rows = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState(),
      { surface } = await load('engines/blend/renderer'),
      { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model'),
      { getTab: t, apply, command, soften } = await load('services/selection'),
      { shape } = await load('engines/selection/shapes'),
      { decode, inspect } = await load('engines/file/pipeline'),
      { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer'),
      { output, render } = await load('engines/file/output'),
      reg = await load('engines/file/registry'),
      { reader } = await load('engines/color/source'),
      { Tasks } = await load('engines/color/tasks'),
      wand = await load('engines/wand/settings'),
      quick = await load('engines/quick/settings'),
      range = await load('engines/range/settings'),
      { start } = await load('engines/quick/brush'),
      ref = await load('services/refine'),
      { get } = await load('stores/refine'),
      mt = await load('services/matting')
    const sig = new AbortController().signal,
      rows = [],
      now = () => performance.now(),
      frame = () =>
        new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
    const ready = async () => {
      while (get()?.busy) await new Promise((r) => setTimeout(r, 10))
      if (!get() || get().error) throw Error(get()?.error ?? 'no session')
      await frame()
    }
    for (const [width, height] of [
      [512, 512],
      [1024, 1024],
      [1920, 1080],
      [3840, 2160],
      [7680, 4320],
    ] as const) {
      const doc = { width, height },
        g = surface(width, height),
        x = width / 2,
        y = height / 2
      g.fillStyle = '#214281'
      g.fillRect(0, 0, width, height)
      g.fillStyle = '#e0b690'
      g.fillRect(x - 180, y - 180, 360, 360)
      const img = new File([await new Promise<Blob>((r) => g.canvas.toBlob(r))], 'Tester.png', {
        type: 'image/png',
      })
      g.canvas.width = 0
      const row: Record<string, number> = { width, height }
      let last = now(),
        max = 0,
        slow = 0,
        frames = 0,
        handle = 0
      function tick() {
        const t = now()
        max = Math.max(max, t - last)
        if (t - last > 33.34) slow++
        last = t
        frames++
        handle = requestAnimationFrame(tick)
      }
      tick()
      let time = now()
      const mark = (s: string) => {
        row[s] = +(now() - time).toFixed(1)
        time = now()
      }
      w.add(
        createDocument(
          { ...doc, background: 'transparent', name: 'Size' },
          resources.add(await decode(img, await inspect(img, sig), sig)),
        ),
      )
      await frame()
      mark('open')
      w.perform({ kind: 'duplicateLayer' })
      mark('duplicate')
      const rect = shape(doc, { x: x - 178, y: y - 178, width: 356, height: 356 })
      apply(t(), rect)
      mark('select')
      const read = reader(t().doc, { source: 'mgRendered', effects: true }),
        source = width + 'x' + height
      const run = async (name: string, p: object) => {
        const tasks = new Tasks(
          () => new Worker('/src/workers/' + name + '.worker.ts', { type: 'module' }),
          () => {
            throw Error('worker ' + name)
          },
        )
        try {
          const result = await tasks.run({ doc, source, ...p }, read)
          if (!result.mask.count) throw Error(name + ' empty')
          apply(t(), result.mask)
        } finally {
          tasks.clear()
        }
        mark(name)
      }
      await run('wand', {
        kind: 'wand',
        seed: { x, y },
        o: { ...wand.defaults, tolerance: 0, aa: false },
      })
      const o = { ...quick.defaults, range: 260, size: 30 }
      await run('quick', {
        o,
        strokes: [start(o, 'replace', { x, y, time: 0, pressure: 1 })],
        preview: false,
      })
      await run('range', {
        scale: 1,
        o: { ...range.defaults, mode: 'crSampled', space: 'cwNormalized', fuzz: 0 },
        samples: [range.swatch({ x, y }, [224, 182, 144, 255])],
      })
      await soften(t(), 3, true)
      mark('feather')
      command(t(), 'selInvert')
      mark('invert')
      apply(t(), rect)
      ref.open(t())
      await ready()
      mark('entry')
      mt.refineHair()
      await ready()
      mark('hair')
      mt.configure({ quality: 'mtHigh' })
      await ready()
      row.worker = +get().preview.evidence.stats.ms.toFixed(1)
      mark('alpha')
      ref.output({ target: 'smMask' })
      await ref.apply()
      mark('mask')
      if (get() || !t().doc.layers.at(-1).pasteMask) throw Error('apply')
      const r = render(t().doc)
      r.canvas.width = 0
      mark('render')
      const out = await output(t().doc, reg.defaults('png'), sig)
      mark('png')
      if (!out.blob.size || out.blob.type !== 'image/png') throw Error('MIME')
      const file = await serialize(t().doc, t().view, sig)
      mark('save')
      const opened = await deserialize(file.file, sig)
      mark('reopen')
      if (
        opened.doc.layers.at(-1).pasteMask.pixels.sum !== t().doc.layers.at(-1).pasteMask.pixels.sum
      )
        throw Error('roundtrip')
      releaseDoc(opened.doc)
      await frame()
      cancelAnimationFrame(handle)
      Object.assign(row, {
        frames,
        slow,
        max: +max.toFixed(1),
        heap: Math.round(
          ((performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
            ?.usedJSHeapSize ?? 0) / 1048576,
        ),
      })
      rows.push(row)
      w.close(t().doc.id)
      await frame()
    }
    return rows
  })
  console.log('PERF30', JSON.stringify(rows))
  expect(rows).toHaveLength(5)
})
