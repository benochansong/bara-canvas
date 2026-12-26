import { test, expect, type Page } from '@playwright/test'
import { menu, button } from './helpers'
import { mkdir } from 'node:fs/promises'
const d = (p: Page) => p.locator('dialog.hm')
const click = (p: Page, name: string) =>
  d(p).getByRole('button', { name, exact: true }).first().click()
async function shot(p: Page, key: string) {
  await mkdir('.tmp/chroma52', { recursive: true })
  await p.screenshot({ path: '.tmp/chroma52/' + key + '.png' })
}
test.beforeEach(async ({ page: p }) => {
  test.setTimeout(120000)
  p.setDefaultTimeout(13000)
  p.on('pageerror', (e) => {
    throw e
  })
  await p.goto('/')
  await button(p, 'File').waitFor()
})
test('H · selected layer styles, two shapes, masked map and native project history', async ({
  page: p,
}) => {
  await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.canvas.width = 360
    ctx.canvas.height = 200
    ctx.fillRect(30, 50, 120, 100)
    ctx.beginPath()
    ctx.arc(250, 100, 60, 0, Math.PI * 2)
    ctx.fill()
    const { resources } = await load('services/resources')
    const doc = (await load('core/document/model')).createDocument(
      { name: 'Square & circle', width: 360, height: 200, background: 'white', color: '' },
      resources.add(await createImageBitmap(ctx.canvas)),
    )
    const { makeStyle, makeFx } = await load('engines/styles/model')
    doc.layers[1].style = makeStyle(
      makeFx('colorOverlay', { color: '#1534bc' }),
      makeFx('stroke', { color: '#face00', size: 8 }),
    )
    doc.marquee = {
      active: (await load('engines/selection/mask')).pixels(
        doc,
        { x: 0, y: 0, width: 100, height: 100 },
        () => 255,
      ),
      saved: [],
      revision: 1,
    }
    ;(await load('stores/workspace')).useWorkspace.getState().add(doc)
  })
  const state = () =>
    p.evaluate(async () => {
      const load = (s: string) => import('/src/' + s + '.ts'),
        t = (await load('services/selection')).getTab(),
        ctx = (await load('engines/file/output')).render(t.doc)
      return {
        history: t.past.length,
        pixel: Array.from(ctx.getImageData(80, 100, 1, 1).data),
        style: t.doc.layers[1].style,
      }
    })
  const before = await state()
  expect(before.pixel).toEqual([21, 52, 188, 255])
  for (const action of ['Cancel', 'Apply']) {
    await menu(p, 'Window', 'Harmony Studio')
    await click(p, 'Recolor')
    await d(p).getByLabel('#1534BC').selectOption({ index: 1 })
    await d(p).getByLabel('#FACE00').selectOption({ index: 3 })
    await expect(d(p).locator('.hm-preview canvas')).toHaveCount(2)
    await expect
      .poll(() =>
        d(p)
          .locator('.hm-preview canvas')
          .last()
          .evaluate((el) =>
            Array.from(
              (el as HTMLCanvasElement).getContext('2d')!.getImageData(100, 120, 1, 1).data,
            ),
          ),
      )
      .toEqual([37, 99, 235, 255])
    await shot(p, 'recolor')
    expect(await state()).toEqual(before)
    await click(p, action)
    if (action === 'Cancel') expect(await state()).toEqual(before)
  }
  const after = await state()
  expect(after.history).toBe(before.history + 1)
  expect(after.pixel).toEqual([37, 99, 235, 255])
  await p.keyboard.press('Control+z')
  expect(await state()).toEqual(before)
  await p.keyboard.press('Control+Shift+z')
  expect(await state()).toEqual(after)
  await menu(p, 'Window', 'Harmony Studio')
  await click(p, 'Recolor')
  await d(p)
    .getByRole('checkbox', { name: /Gradient Map/ })
    .check()
  await click(p, 'Apply')
  const data = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts'),
      t = (await load('services/selection')).getTab(),
      io = await load('engines/file/project/io'),
      signal = new AbortController().signal
    const { doc } = await io.deserialize((await io.serialize(t.doc, t.view, signal)).file, signal)
    return [
      doc.harmony.colors.length,
      doc.layers[1].style,
      doc.layers[2].adjustment.kind,
      !!doc.layers[2].pasteMask,
    ]
  })
  expect(data).toEqual([3, after.style, 'gradientMap', true])
})
test.describe('scaled Chrome', () => {
  test.use({ deviceScaleFactor: 1.25 })
  test('I · resize, 16 handles, cancel, worker, timing and locale', async ({ page: p }) => {
    await menu(p, 'Window', 'Harmony Studio')
    await click(p, 'Custom')
    const input = d(p).getByLabel('Count #')
    await input.fill('16')
    await input.press('Enter')
    await expect(p.locator('.hm-pin')).toHaveCount(16)
    await click(p, 'Full')
    for (const m of ['HSL', 'HSV', 'OKLCH', 'RYB', 'RGB', 'OKLCH']) await click(p, m)
    await d(p).getByLabel('Relative chroma').uncheck()
    for (const [width, height] of [
      [1280, 720],
      [1366, 768],
      [1920, 1080],
      [2560, 1440],
      [3840, 2160],
    ] as const) {
      await p.setViewportSize({ width, height })
      if (width === 1366) await click(p, '한국어')
      if (width === 1920) await click(p, 'EN')
      const box = (await p.locator('.hm-wheel').boundingBox())!
      expect(Math.abs(box.width - box.height)).toBeLessThan(0.1)
      await expect
        .poll(() => p.locator('.hm-wheel canvas').evaluate((c) => (c as HTMLCanvasElement).width))
        .toBe(Math.min(1024, Math.round(box.width * 1.25)))
      await shot(p, 'wheel-' + width)
    }
    await p.setViewportSize({ width: 1280, height: 720 })
    const c = d(p).locator('.hm-list button').nth(1)
    await c.click()
    const start = (await c.textContent())!
    const pin = p.locator('.hm-pin[aria-pressed=true]'),
      box = (await pin.boundingBox())!
    await p.mouse.move(box.x + 10, box.y + 10)
    await p.mouse.down()
    await p.evaluate(() => {
      const el = document.querySelector('.hm-wheel')!,
        list = document.querySelector('.hm-list')!
      let start = 0
      el.addEventListener(
        'pointermove',
        () => {
          if (!start) start = performance.now()
        },
        { once: true },
      )
      const observer = new MutationObserver(() => {
        if (start) {
          list.setAttribute('data-latency', String(performance.now() - start))
          observer.disconnect()
        }
      })
      observer.observe(list, { subtree: true, childList: true, characterData: true })
    })
    await p.mouse.move(box.x - 40, box.y - 35, { steps: 6 })
    await expect(c).not.toHaveText(start)
    await p.locator('.hm-wheel').evaluate((el) => el.releasePointerCapture(1))
    await p.mouse.up()
    await expect(c).toHaveText(start)
    const data = await p.evaluate(async () => {
      const load = (s: string) => import('/src/' + s + '.ts')
      const { background } = await load('core/chroma/harmony/wheel'),
        { generate, createHarmony, rotate } = await load('core/chroma/harmony/rules')
      const { read, mapped } = await load('core/chroma/math')
      const mem = () =>
        (performance as Performance & { memory: { usedJSHeapSize: number } }).memory.usedJSHeapSize
      const heap = mem()
      const time = (fn: () => unknown) => {
        const start = performance.now()
        fn()
        return +(performance.now() - start).toFixed(2)
      }
      const sizes = [160, 240, 320, 480, 640, 1024].map((size) =>
        time(() => background({ mode: 'oklch', size, space: 'srgb', l: 0.65, relative: true })),
      )
      const counts = [2, 3, 5, 8, 12, 16].map((n) => {
        const s = generate(createHarmony(), 'custom', n)
        return time(() => {
          for (let i = 0; i < 100; i++) rotate(s, i)
        })
      })
      const colors = Array.from({ length: 1000 }, (_, i) => [0.65, 0.36, i % 360])
      const conversion = time(() => colors.map((v) => read('oklch', v))),
        all = colors.map((v) => read('oklch', v)),
        mapping = time(() => all.map((c) => mapped(c)))
      const frames: number[] = [],
        inputs: number[] = [],
        updates: number[] = []
      const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))
      const el = document.querySelector('.hm-pin[aria-pressed=true]')!
      let tick = 0
      const observer = new MutationObserver(() => {
        if (tick) {
          updates.push(performance.now() - tick)
          tick = 0
        }
      })
      observer.observe(document.querySelector('.hm-scene')!, { attributes: true, subtree: true })
      for (let i = 0; i < 16; i++) {
        await frame()
        const start = performance.now()
        tick = start
        el.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, shiftKey: true }),
        )
        await Promise.resolve()
        inputs.push(performance.now() - start)
        await frame()
        frames.push(performance.now() - start)
      }
      observer.disconnect()
      const mean = (a: number[]) => +(a.reduce((a, b) => a + b, 0) / a.length).toFixed(2)
      return {
        sizes,
        counts,
        conversion,
        mapping,
        drag: Number(document.querySelector('.hm-list')!.getAttribute('data-latency')),
        heap,
        after: mem(),
        frame: mean(frames),
        key: mean(inputs),
        scene: mean(updates),
      }
    })
    console.log('WHEEL', JSON.stringify(data))
    expect(data.scene).toBeGreaterThan(0)
    expect(data.drag).toBeGreaterThan(0)
    for (const layout of ['compact', 'floating', 'expanded', 'standard'])
      await d(p).getByLabel('Layout').selectOption(layout)
    for (let i = 0; i < 3; i++) {
      await click(p, 'Cancel')
      await menu(p, 'Window', 'Harmony Studio')
    }
  })
})
