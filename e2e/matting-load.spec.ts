import { test, expect } from '@playwright/test'
test('Matting · bounded source windows, 512 to 8K, local brush, revision and final resolution', async ({
  page: p,
}) => {
  test.setTimeout(420000)
  await p.goto('/')
  const rows = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState()
    const { createDocument } = await load('core/document/model'),
      { resources } = await load('services/resources'),
      { surface } = await load('engines/blend/renderer')
    const { pixels } = await load('engines/selection/mask'),
      { getTab, apply } = await load('services/selection')
    const { configure } = await load('services/matting')
    const {
        open,
        close,
        draw,
        apply: commit,
        output,
        travel,
        stop,
      } = await load('services/refine'),
      { get, update } = await load('stores/refine')
    const { mark, brushDefaults } = await load('engines/refine/model')
    const now = () => performance.now(),
      frame = () =>
        new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
      rows = []
    const ready = async () => {
      const deadline = now() + 90000
      while (get()?.busy && now() < deadline) await new Promise((r) => setTimeout(r, 12))
      if (!get() || get().busy || get().error) throw Error('busy ' + get()?.error)
      await frame()
    }
    for (const [width, height] of [
      [512, 512],
      [1920, 1080],
      [3840, 2160],
      [7680, 4320],
    ] as const) {
      const c = surface(width, height)
      c.fillStyle = '#214281'
      c.fillRect(0, 0, width / 2, height)
      c.fillStyle = '#e0b690'
      c.fillRect(width / 2, 0, width / 2, height)
      w.add(
        createDocument(
          { name: 'Test', width, height, background: 'transparent' },
          resources.add(await createImageBitmap(c.canvas)),
        ),
      )
      c.canvas.width = 0
      const mask = pixels(
        { width, height },
        { x: 0, y: 0, width: width / 2, height },
        (x: number) => (x < width / 2 - 3 ? 255 : 0),
      )
      apply(getTab(), mask)
      const rev = getTab().stateId
      const start = now()
      open(getTab())
      await ready()
      while (!document.querySelector('.sm-stage canvas') && now() - start < 20000) await frame()
      const entry = now() - start

      const init = now()
      let ticks = 0
      const timer = setInterval(() => ticks++, 20)
      configure({ radius: 9, adaptive: false, quality: 'mtBalanced' })
      await ready()
      const initial = now() - init,
        stats = get().preview.evidence.stats
      if (
        !stats.unknown ||
        stats.quality !== 'mtBalanced' ||
        get().preview.mask.count <= mask.count
      )
        throw Error('analysis')
      const b = now()
      draw({
        brush: { ...brushDefaults, size: 55 },
        tool: 'mtHairPen',
        points: [
          mark({ x: width / 2, y: height / 2 - 20 }),
          mark({ x: width / 2, y: height / 2 + 20 }),
        ],
      })
      await ready()
      const brush = now() - b
      if (get().preview.evidence.stats.tiles > 4) throw Error('nonlocal')
      const k = now()
      update({ display: { ...get().display, mode: 'mtTrust' } })
      await frame()
      const refresh = now() - k
      configure({ quality: 'mtFast' })
      configure({ quality: 'mtHigh' })
      travel(true)
      await ready()
      if (get().preview.evidence.stats.quality !== 'mtFast') throw Error('outdated')
      travel(false)
      await ready()
      configure({ radius: 35 })
      await new Promise((r) => setTimeout(r, 160))
      const cancelStart = now()
      stop()
      const cancel = now() - cancelStart
      close()
      await frame()
      if (get() || rev !== getTab().stateId) throw Error('cancel')
      open(getTab())
      configure({ radius: 9, adaptive: false, quality: 'mtFast', final: 'mtHigh' })
      await ready()
      const history = getTab().past.length
      output({ target: 'smMask' })
      const begin = now()
      await commit()
      const final = now() - begin
      clearInterval(timer)
      if (
        get() ||
        getTab().past.length !== history + 1 ||
        !getTab().doc.layers[1].pasteMask?.pixels
      )
        throw Error('final mask output')
      rows.push({
        width,
        height,
        entry,
        initial,
        brush,
        refresh,
        final,
        cancel,
        ticks,
        stats,
        heap: (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
          ?.usedJSHeapSize,
      })
      w.close(getTab().doc.id)
    }
    return rows
  })
  console.log('PERF29', JSON.stringify(rows))
  expect(rows).toHaveLength(4)
  await expect
    .poll(() => p.workers().filter((w) => w.url().includes('refine.worker')).length)
    .toBe(0)
})
