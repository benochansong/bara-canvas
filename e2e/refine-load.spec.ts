import { test, expect } from '@playwright/test'
test('Refine · 512 through 8K, worker replacement, local edge footprint, cache disposal', async ({
  page: p,
}) => {
  test.setTimeout(300000)
  await p.goto('/')
  const rows = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState()
    const { createDocument } = await load('core/document/model'),
      { resources } = await load('services/resources'),
      { surface } = await load('engines/blend/renderer')
    const { pixels } = await load('engines/selection/mask'),
      { getTab, apply } = await load('services/selection')
    const { open, close, draw, settings, stop, preview, travel } = await load('services/refine'),
      { get, update } = await load('stores/refine')
    const { mark, brushDefaults } = await load('engines/refine/model')
    const now = () => performance.now(),
      frame = () =>
        new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
      rows = []
    const ready = async () => {
      const deadline = now() + 45000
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
        (x: number) => (x < width / 2 - 5 ? 255 : 0),
      )
      apply(getTab(), mask)
      const rev = getTab().stateId
      const start = now()
      open(getTab())
      await ready()
      while (!document.querySelector('.sm-stage canvas') && now() - start < 20000) await frame()
      const entry = now() - start
      const stroke = {
        brush: { ...brushDefaults, size: 68 },
        tool: 'smRefine',
        points: [
          mark({ x: width / 2, y: height / 2 - 70 }),
          mark({ x: width / 2, y: height / 2 + 70 }),
        ],
      }
      const t = now()
      draw(stroke)
      const input = now() - t
      await ready()
      const local = now() - t
      if (get().frame.working.count <= mask.count) throw Error('no edge response')
      const b = now()
      settings({ smart: true, radius: 4, max: 8 })
      await ready()
      const smart = now() - b,
        pixelsAnalyzed = get().preview.pixels
      settings({ feather: 23 })
      settings({ feather: 15 })
      stop()
      preview(0)
      travel(true)
      travel(true)
      await ready()
      if (get().frame.settings.feather !== 0) throw Error('stale revision')
      const u = now()
      for (const z of [0.125, 0.25, 0.5, 1, 2, 4, 8, 16]) {
        update({ view: { autoFit: false, pan: { x: 3 * z, y: 2 * z }, zoom: z } })
        await frame()
      }
      const zoom = now() - u
      const j = now()
      settings({ contrast: 10 })
      await ready()
      const render = now() - j
      rows.push({
        width,
        height,
        entry: Math.round(entry),
        input: +input.toFixed(2),
        local: Math.round(local),
        smart: Math.round(smart),
        pixelsAnalyzed,
        render: Math.round(render),
        zoom: Math.round(zoom),
        bytes: get().preview.mask.bytes,
        heap: (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
          ?.usedJSHeapSize,
      })
      settings({ radius: 70 })
      close()
      await frame()
      if (get() || rev !== getTab().stateId) throw Error('leak')
      w.close(getTab().doc.id)
    }
    return rows
  })
  console.log('PERF28', JSON.stringify(rows))
  expect(rows).toHaveLength(4)
  await expect
    .poll(() => p.workers().filter((w) => w.url().includes('refine.worker')).length)
    .toBe(0)
})
test('Refine · eight zoom levels at DPR 2 align brush center with document', async ({
  browser,
}) => {
  test.setTimeout(90000)
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 })
  try {
    await p.goto('/')
    await p.evaluate(async () => {
      const load = (s: string) => import('/src/' + s + '.ts')
      const { createDocument } = await load('core/document/model'),
        { getTab } = await load('services/selection')
      const w = (await load('stores/workspace')).useWorkspace.getState()
      w.add(createDocument({ name: 'DPR', width: 512, height: 512, background: 'white' }))
      const { open } = await load('services/refine')
      open(getTab())
    })
    const stage = p.locator('.sm-stage canvas').first()
    await expect(stage).toBeVisible()
    await p.keyboard.press('b')
    const ready = () => expect(p.locator('.sm-studio [role=status]')).toHaveText('Ready')
    await ready()
    for (const z of [0.125, 0.25, 0.5, 1, 2, 4, 8, 16]) {
      await p.evaluate(async (z) => {
        const path = '/src/stores/refine.ts'
        const { update, get } = await import(path)
        update({
          tool: 'smBrush',
          brush: { ...get().brush, size: 18 },
          view: { autoFit: false, zoom: z, pan: { x: 0, y: 0 } },
        })
      }, z)
      const b = (await stage.boundingBox())!
      await p.mouse.click(b.x + b.width * 0.5 + 8 * z, b.y + b.height * 0.5)
      await ready()
      const err = await p.evaluate(async () => {
        const path = '/src/stores/refine.ts'
        const m = (await import(path)).get().frame.working.box
        return Math.hypot(m.x + m.width / 2 - 264, m.y + m.height / 2 - 256)
      })
      expect(err).toBeLessThanOrEqual(1)
      await p.keyboard.press('Control+z')
      await ready()
    }
  } finally {
    await p.close()
  }
})
