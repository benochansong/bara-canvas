import { test, expect, type Page } from '@playwright/test'
import { button, menu } from './helpers'
import { mkdir } from 'node:fs/promises'
const modal = (p: Page) => p.locator('dialog.cg')
const click = (p: Page, name: string) =>
  modal(p).getByRole('button', { name, exact: true }).first().click()
const field = (p: Page, name: string) => modal(p).getByLabel(name, { exact: true }).first()
async function shot(p: Page, key: string) {
  await mkdir('.tmp/chroma57', { recursive: true })
  await p.screenshot({ path: '.tmp/chroma57/' + key + '.png' })
}
test.beforeEach(async ({ page: p }) => {
  test.setTimeout(130000)
  p.setDefaultTimeout(17000)
  p.on('pageerror', (e) => {
    throw e
  })
  await p.goto('/')
  await button(p, 'File').waitFor()
  await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const canvas = document.createElement('canvas')
    canvas.width = 480
    canvas.height = 320
    const g = canvas.getContext('2d')!
    for (const [i, color] of ['#ed574e', '#183657', '#40bba7', '#fecc7a'].entries()) {
      g.fillStyle = color
      g.fillRect([0, 192, 336, 432][i]!, 24, 452, 268)
    }
    const id = (await load('services/resources')).resources.add(await createImageBitmap(canvas))
    const doc = (await load('core/document/model')).createDocument(
      { name: 'Field notes', background: 'transparent', color: '', width: 480, height: 320 },
      id,
    )
    ;(await load('stores/workspace')).useWorkspace.getState().add(doc)
  })

  await menu(p, 'Window', 'Color Studio · Grading')
  await modal(p).waitFor()
})

async function info(p: Page, action = '') {
  return p.evaluate(async (action) => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = await load('stores/workspace')
    if (action) w.useWorkspace.getState().history(action)
    const tab = w.current(w.useWorkspace.getState()),
      d = tab.doc,
      g = d.layers.at(-1).adjustment
    return {
      dirty: d.dirty,
      layers: d.layers.length,
      state: tab.stateId,
      name: g?.name,
      ev: g?.stack[0].primary[0],
      versions: g?.versions.length,
    }
  }, action)
}
const idle = (p: Page) =>
  expect(modal(p).locator('.cg-stage')).toHaveAttribute('aria-busy', 'false', { timeout: 16000 })
const nav = (p: Page, k: string) =>
  modal(p).locator('nav').getByRole('button', { name: k, exact: true }).click()
test('Grade, version, save and reopen, double click, history and bypass', async ({ page: p }) => {
  const before = await info(p)
  await field(p, 'Exposure #').fill('1.25')
  await click(p, 'Save version')
  await nav(p, 'Cinematic Looks')
  await field(p, 'Category').selectOption('Silent Blade')
  await click(p, 'Frozen Duel')
  await click(p, 'Restore')
  await click(p, 'Apply')
  await expect(modal(p)).toHaveCount(0)
  const after = await info(p)
  expect(after).toMatchObject({ dirty: true, ev: 1.25, versions: 1, layers: before.layers + 1 })
  expect((await info(p, 'undo')).state).toBe(before.state)
  expect(await info(p, 'redo')).toEqual(after)
  await p.locator('.select-layer[aria-pressed=true] .thumbnail').first().dblclick()
  await expect(field(p, 'Exposure #')).toHaveValue('1.25')
  await click(p, 'Bypass')
  await click(p, 'Cancel')
  expect(await info(p)).toEqual(after)
  const result = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const tab = (await load('services/selection')).getTab()
    const io = await load('engines/file/project/io'),
      signal = new AbortController().signal
    const zip = await io.serialize(tab.doc, tab.view, signal)
    const doc = (await io.deserialize(zip.file, signal)).doc
    return doc.layers.at(-1).adjustment
  })
  expect(result.stack[0].primary[0]).toBe(1.25)
  expect(result.versions.length).toBe(1)
})
for (const [width, height, dpr] of [
  [1280, 720, 1],
  [1366, 768, 1],
  [1920, 1080, 1],
  [2560, 1440, 2],
] as const) {
  test.describe('Monitor ' + width, () => {
    test.use({ viewport: { width, height }, deviceScaleFactor: dpr })
    test('Panel navigation, controls and cancel', async ({ page: p }) => {
      const old = await info(p)
      await idle(p)
      await nav(p, 'Color Wheels')
      const wheel = modal(p).locator('.cg-wheel').first()
      const bounds = (await wheel.boundingBox())!
      await wheel.click({ position: { x: bounds.width * 0.35, y: bounds.height * 0.38 } })
      await wheel.press('ArrowUp')
      await click(p, 'Before and after')
      await idle(p)
      await shot(p, 'wheels-' + width)
      await nav(p, 'Color Curves')
      await modal(p)
        .locator('.cg-curve')
        .click({ position: { x: 110, y: 90 } })
      await click(p, 'Drag on image')
      const b = (await modal(p).locator('figure canvas').first().boundingBox())!
      await p.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.5)
      await p.mouse.down()
      await p.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.3, { steps: 3 })
      await p.mouse.up()
      await nav(p, 'HSL Curves')
      await field(p, 'Channel').selectOption('Hue vs Sat')
      await nav(p, 'Color Mixer')
      await nav(p, 'Qualifier')
      await click(p, '＋ Secondary')
      await click(p, '＋ Window')
      await field(p, 'Type').selectOption('Circle')
      await click(p, 'View matte')
      await idle(p)
      await nav(p, 'Color Matching')
      await click(p, 'Current')
      await click(p, 'Match reference')
      for (const k of ['Film Emulation', 'Effects', 'Presets', 'Comparison', 'Cinematic Looks'])
        await nav(p, k)
      await field(p, 'Category').selectOption('Silent Blade')
      await click(p, 'Crimson Blade')
      await idle(p)
      await shot(p, 'looks-' + width)
      await click(p, '한국어')
      await expect(modal(p).locator('header')).toContainText('색보정 스튜디오')
      await click(p, 'English')
      const sizes = await modal(p).evaluate((d) =>
        [d, ...d.querySelectorAll('aside,main,.cg-center')].map(
          (a) => a.scrollWidth - a.clientWidth,
        ),
      )
      expect(Math.max(...sizes)).toBeLessThanOrEqual(2)
      await p.keyboard.press('Escape')
      await expect(modal(p)).toHaveCount(0)
      expect(await info(p)).toEqual(old)
    })
  })
}
test('Real tiles · deterministic document grain, halo, alpha, memory, proxy and full resolution', async ({
  page: p,
}) => {
  await click(p, 'Cancel')
  const result = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { grade } = await load('core/chroma/grade/model'),
      { render } = await load('core/chroma/grade/pipeline'),
      { frame } = await load('core/chroma/grade/spatial'),
      { looks } = await load('core/chroma/grade/looks')
    const { drawAdjustment } = await load('engines/adjust/render'),
      { layerDefaults } = await load('core/layer/model')
    const heap = () =>
      (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize
    const w = 635,
      h = 559,
      c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    ctx.fillStyle = '#132947'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = 'white'
    ctx.fillRect(507, 507, 13, 13)
    const a = ctx.getImageData(0, 0, w, h),
      g = grade(),
      f = g.stack[0].film
    f.amount[7] = 0.18
    f.amount[8] = 0.6
    f.amount[9] = 0.8
    f.amount[11] = 0.25
    const expected = render(a.data, g, frame(w, h))
    drawAdjustment(ctx, { ...layerDefaults('Grade', w, h), type: 'adjustment', adjustment: g }, c)
    const pixels = ctx.getImageData(0, 0, w, h).data
    let diff = 0
    for (let i = 0; i < pixels.length; i++) if (pixels[i] !== expected[i]) diff++
    const stats = [],
      unit = grade()
    unit.stack[0].primary[0] = 1
    const before = heap()
    for (const [width, height] of [
      [512, 512],
      [1920, 1080],
      [3840, 2160],
      [7680, 4320],
      [12000, 8000],
    ] as const) {
      const start = performance.now()
      let total = 0
      for (let y = 0; y < height; y += 512)
        for (let x = 0; x < width; x += 512) {
          const w = Math.min(width - x, 512),
            h = Math.min(height - y, 512),
            data = new Uint8ClampedArray(4 * w * h).fill(110)
          const result = render(data, unit, {
            ...frame(w, h),
            docWidth: width,
            docHeight: height,
            e: x,
            f: y,
          })
          if (result[0] !== result.at(-2) || result[0]! <= 110 || result[3] !== 110)
            throw Error('tile')
          total += w * h
        }
      stats.push({ width, total, ms: Math.round(performance.now() - start), heap: heap() })
    }
    const fps = []
    for (const grade of [unit, looks[0]]) {
      const input = ctx.getImageData(0, 0, 320, 180)
      const begin = performance.now()
      for (let i = 0; i < 15; i++) {
        const a = render(input.data, grade, frame(320, 180))
        ctx.putImageData(new ImageData(a, 320, 180), 0, 0)
        await new Promise(requestAnimationFrame)
      }
      fps.push(15000 / (performance.now() - begin))
    }
    return { diff, stats, before, after: heap(), fps, ua: navigator.userAgent }
  })
  console.log('GRADE', JSON.stringify(result))
  expect(result.diff).toBe(0)
})
test('Linked mesh and project comparison keep separate canvas bounds', async ({ page: p }) => {
  await click(p, 'Cancel')
  await menu(p, 'Window', 'Theme Studio')
  const d = p.locator('dialog.ts')
  await d.getByLabel('View', { exact: true }).selectOption('Before / after')
  const frames = d.locator('figure canvas[aria-busy=false]')
  await expect(frames).toHaveCount(2)
  const a = (await frames.first().boundingBox())!,
    b = (await frames.last().boundingBox())!
  expect(a.x + a.width).toBeLessThanOrEqual(b.x)
})
test('Refresh rate and actual slider edits, local preset recovery, secondary grade and versions', async ({
  page: p,
}) => {
  await idle(p)
  const metrics = []
  for (const page of ['Basic Correction', 'Cinematic Looks']) {
    if (page === 'Cinematic Looks') {
      await nav(p, page)
      await click(p, 'BARA Teal Orange')
      await idle(p)
    }
    const element =
      page === 'Basic Correction'
        ? field(p, 'Exposure')
        : modal(p).locator('footer input[type=range]')
    const fps = await element.evaluate(async (el, complex) => {
      const input = el as HTMLInputElement
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      const start = performance.now()
      for (let i = 0; i < 30; i++) {
        set.call(input, String(complex ? 100 - i : i * 0.05))
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await new Promise(requestAnimationFrame)
      }
      return 30000 / (performance.now() - start)
    }, page === 'Cinematic Looks')
    await idle(p)
    metrics.push(fps)
  }
  console.log('GRADE', JSON.stringify({ sliderEventFPS: metrics }))
  await click(p, 'Save look')
  await expect(modal(p).locator('footer')).toContainText('Saved in local library')
  await nav(p, 'Presets')
  await field(p, 'Format').selectOption('bgrade')
  const pending = p.waitForEvent('download')
  await click(p, 'Export look .bgrade')
  const file = await (await pending).path()
  await click(p, 'Reset')
  await field(p, 'Import look').setInputFiles(file!)
  await expect(modal(p).locator('footer')).toContainText('BARA Teal Orange')
  await nav(p, 'Qualifier')
  await click(p, '＋ Secondary')
  await click(p, '＋ Window')
  await field(p, 'Type').selectOption('Polygon')
  await field(p, 'Exposure #').fill('0.4')
  await click(p, 'Save version')
  await click(p, 'Apply')
  await expect(modal(p)).toHaveCount(0)
  await menu(p, 'Window', 'Color Studio · Grading')
  await nav(p, 'Presets')
  await expect(modal(p).locator('aside').last()).toContainText('BARA Teal Orange')
  await click(p, 'Cancel')
})
