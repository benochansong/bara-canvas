import { test, expect, type Page } from '@playwright/test'
import { button, menu, fixture } from './helpers'
import { mkdir, readFile } from 'node:fs/promises'
const modal = (p: Page) => p.locator('dialog.ea')
const click = (p: Page, name: string) =>
  modal(p).getByRole('button', { name, exact: true }).first().click()
const field = (p: Page, name: string) => modal(p).getByLabel(name, { exact: true }).first()
const start = async (p: Page) => {
  await click(p, 'Extract Colors')
  await expect(modal(p).locator('[role=status]')).toHaveText(/Analysis complete|Cached result/)
}
async function shot(p: Page, key: string) {
  await mkdir('.tmp/chroma54', { recursive: true })
  await p.screenshot({ path: '.tmp/chroma54/' + key + '.png' })
}
async function state(p: Page, action = '') {
  return p.evaluate(async (action) => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = await load('stores/workspace')
    if (action) w.useWorkspace.getState().history(action)
    const tab = w.current(w.useWorkspace.getState())
    return {
      count: tab.doc.marquee?.active?.count,
      dirty: tab.doc.dirty,
      mask: tab.doc.layers.at(-1).pasteMask?.pixels?.count,
      palettes: tab.doc.palettes?.length,
      resource: tab.doc.layers.at(-1).resourceId,
    }
  }, action)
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
      g.fillRect([0, 192, 336, 432][i]!, 0, 480, 320)
    }
    const id = (await load('services/resources')).resources.add(await createImageBitmap(canvas))
    const doc = (await load('core/document/model')).createDocument(
      { name: 'Field notes', background: 'transparent', color: '', width: 480, height: 320 },
      id,
    )
    ;(await load('stores/workspace')).useWorkspace.getState().add(doc)
  })
  await menu(p, 'Window', 'Image Color Analyzer')
  await modal(p).waitFor()
})
test('02 24 25 37 46 47 · coverage, source invalidation, undo and redo', async ({ page: p }) => {
  const before = await state(p)
  await field(p, 'Analysis Quality').selectOption('Full')
  await start(p)
  expect(await state(p)).toEqual(before)
  await expect(modal(p).locator('.ea-colors button')).toHaveCount(4)
  await start(p)
  await expect(modal(p).getByRole('status')).toHaveText('Cached result')
  await modal(p)
    .locator('.ea-colors button')
    .nth(1)
    .click({ modifiers: ['Control'] })
  await field(p, 'Color Map').selectOption('Coverage')
  await shot(p, 'coverage')
  await click(p, 'Create selection')
  await expect(modal(p).getByRole('status')).toContainText('Source changed')
  expect((await state(p)).count).toBe(336 * 320)
  expect((await state(p, 'undo')).count).toBeUndefined()
  expect((await state(p, 'redo')).count).toBe(336 * 320)
  expect((await state(p)).resource).toBe(before.resource)
  await field(p, 'Source').selectOption('Selection')
  await start(p)
  await expect(modal(p).locator('.ea-colors button')).toHaveCount(2)
  await click(p, 'Layer mask')
  await expect.poll(async () => (await state(p)).mask).toBe(192 * 320)
})
test('03 04 05 06 · hidden layers, group, partial selection and independent mask weights', async ({
  page: p,
}) => {
  const weights = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = await load('stores/workspace'),
      tab = w.current(w.useWorkspace.getState())
    const { pixels, build } = await load('engines/selection/mask'),
      { createMask } = await load('engines/masks/raster')
    const { currentInput } = await load('core/chroma/extract/source'),
      { defaults } = await load('core/chroma/extract/settings')
    const { processInput } = await load('core/chroma/extract/runner')
    const d = tab.doc,
      l = d.layers.at(-1),
      rect = { x: 0, y: 0, width: d.width, height: d.height }
    const partial = pixels(d, rect, (x: number) => (x < 192 ? 128 : 0))
    const pasteMask = createMask(l, d, 'lmShowSelection', partial)
    const group = { ...l, id: crypto.randomUUID(), type: 'group', resourceId: null }
    const layers = [d.layers[0], { ...l, parentId: group.id, pasteMask }, group]
    const doc = { ...d, layers, marquee: { revision: 1, saved: [], active: partial } }
    const base = { ...tab, doc, selected: [l.id, d.layers[0].id] }
    const o = { ...defaults, quality: 'Full' }
    const analyze = async (type: string, t = base, id = l.id) => {
      const input = currentInput(t, type, o, undefined, id)
      const { result } = await processInput(input, o, new AbortController().signal, () => {})
      return result.r.effectiveWeight
    }
    return [
      await analyze('Mask'),
      await analyze('Layer'),
      await analyze('Layers'),
      await analyze('Selection'),
      await analyze('Layer', base, group.id),
      await analyze('Selection', {
        ...base,
        doc: { ...doc, marquee: { revision: 2, active: build(d) } },
      }),
    ]
  })
  const mass = (192 * 320 * 128) / 255
  for (const [i, n] of [mass, mass, mass, (mass * 128) / 255, mass, 0].entries())
    expect(weights[i]).toBeCloseTo(n, 3)
})
test('01 30 35 39 40 48 · file imports, queue isolation, compare and palette saves', async ({
  page: p,
}) => {
  const f = await fixture(p)
  await field(p, 'Add images').setInputFiles([
    f,
    { ...f, name: 'broken.png', buffer: Buffer.from('broken') },
    await fixture(p, 'jpeg'),
  ])
  await click(p, 'Batch')
  await click(p, 'Analyze queue')
  await expect(modal(p).getByRole('status')).toContainText('2 / 3 completed')
  await expect(modal(p).getByRole('alert')).toContainText('broken.png')
  await click(p, 'Compare')
  await click(p, 'B')
  await expect(modal(p)).toContainText('100.00%')
  await modal(p).getByRole('button', { name: 'A', exact: true }).last().click()
  await field(p, 'A/B').selectOption('A | B')
  await shot(p, 'reference')
  await click(p, 'Palette')
  await click(p, 'Save to Library')
  await expect(modal(p).getByRole('status')).toHaveText('Palette saved')
  await click(p, 'Save to project')
  await expect.poll(async () => (await state(p)).palettes).toBe(1)
  expect((await state(p, 'undo')).palettes).toBeUndefined()
  await click(p, 'History')
  await expect(modal(p).locator('section').filter({ hasText: 'spot.' })).toHaveCount(2)
})
test('26 43 44 45 · reports, charts, Korean, responsive panels and harmony', async ({
  page: p,
}) => {
  await start(p)
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1920, 1080],
    [2560, 1440],
  ] as const) {
    await p.setViewportSize({ width, height })
    await field(p, 'Chart').selectOption(
      width === 1280
        ? 'Donut'
        : width === 1366
          ? 'Treemap'
          : width === 1920
            ? 'Wheel'
            : 'Histogram',
    )
    await expect(modal(p).locator('.ea-chart g')).toHaveCount(4)
    await shot(p, 'layout-' + width)
    const sizes = await modal(p).evaluate((d) =>
      [d, ...d.querySelectorAll('.ea-side,.ea-stage,.ea-top,.ea-foot')].map(
        (e) => e.scrollWidth - e.clientWidth,
      ),
    )
    expect(Math.max(...sizes)).toBeLessThanOrEqual(2)
  }
  await click(p, 'Statistics')
  await shot(p, 'statistics')
  await click(p, '한국어')
  await expect(modal(p)).toContainText('이미지 색상 분석기')
  await shot(p, 'ko')
  await click(p, 'EN')
  await click(p, 'Export')
  for (const f of ['PNG', 'SVG']) {
    const [d] = await Promise.all([p.waitForEvent('download'), click(p, f)])
    const data = await readFile((await d.path())!)
    if (f === 'PNG') expect(data.readUInt32BE(16)).toBe(1920)
    else expect(data.toString()).toContain('data:image/png')
  }
  await click(p, 'Palette')
  await click(p, 'Harmony Studio')
  await expect(modal(p)).toHaveCount(0)
  await expect(p.locator('dialog[open]').first()).toBeVisible()
})
test('H 36 38 49 · streaming at DPR 1.25, progress and cancellation', async ({ browser }) => {
  const p = await browser.newPage({
    deviceScaleFactor: 1.25,
    viewport: { width: 1366, height: 768 },
  })
  await p.goto('/')
  await button(p, 'File').waitFor()
  await menu(p, 'Window', 'Image Color Analyzer')
  await field(p, 'Add images').setInputFiles(await fixture(p))
  await start(p)
  await shot(p, 'dpr')
  const result = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { processInput, running, clearCache } = await load('core/chroma/extract/runner'),
      { defaults } = await load('core/chroma/extract/settings')
    const data = []
    const heap = () =>
      'memory' in performance
        ? (performance.memory as { usedJSHeapSize: number }).usedJSHeapSize
        : null
    for (const [width, height] of [
      [512, 512],
      [1920, 1080],
      [3840, 2160],
      [7680, 4320],
      [12000, 8000],
    ] as const) {
      const source = {
        id: crypto.randomUUID(),
        revision: '1',
        width,
        height,
        type: 'External',
        name: 'QA',
      }
      const input = {
        source,
        read(y: number, h: number) {
          const data = new Uint8ClampedArray(width * h * 4)
          for (let i = 0; i < data.length; i += 4) {
            const k = i / 4
            data[i] = (k % width) % 256
            data[i + 1] = (y + Math.floor(k / width)) % 256
            data[i + 2] = ((k % width) + y) % 256
            data[i + 3] = 255
          }
          return { data, y }
        },
      }
      clearCache()
      const c = new AbortController()
      let frames = 0,
        peak = heap() ?? 0,
        canceled = false
      const timer = setInterval(() => {
        frames++
      }, 16)
      const before = heap(),
        { result } = await processInput(input, defaults, c.signal, () => {
          peak = Math.max(peak, heap() ?? 0)
        })
      clearInterval(timer)
      if (width >= 3840) {
        const abort = new AbortController()
        try {
          await processInput(input, { ...defaults, quality: 'Full' }, abort.signal, () =>
            abort.abort(),
          )
        } catch {
          canceled = abort.signal.aborted
        }
      }
      data.push({
        width,
        height,
        ms: Math.round(result.r.elapsedTime),
        n: result.r.sampleCount,
        method: result.r.analysisMethod,
        before,
        peak,
        frames,
        canceled,
        workers: running.workers,
      })
    }
    clearCache()
    return data
  })
  console.log('EXTRACT', JSON.stringify(result))
  expect(
    result.every(
      (x) =>
        !x.workers && x.n > 0 && x.n <= 50000 && (x.width < 3840 || (x.canceled && x.frames > 0)),
    ),
  ).toBe(true)
  await p.close()
})

test('H · PNG decode and readback at 1080p and 4K, latest request wins', async ({ page: p }) => {
  const timings = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { external } = await load('core/chroma/extract/source')
    const { processInput } = await load('core/chroma/extract/runner')
    const { defaults } = await load('core/chroma/extract/settings')
    const times = []
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
    ] as const) {
      const c = document.createElement('canvas')
      c.width = width
      c.height = height
      const g = c.getContext('2d')!,
        gradient = g.createLinearGradient(0, 0, width, height)
      gradient.addColorStop(0, '#ec7630')
      gradient.addColorStop(0.54, '#286281')
      gradient.addColorStop(1, '#10182c')
      g.fillStyle = gradient
      g.fillRect(0, 0, width, height)
      const blob = await new Promise<Blob>((ok) => c.toBlob((v) => ok(v!)))
      const file = new File([blob], 'gradient.png', { type: 'image/png' })
      const signal = new AbortController().signal
      const start = performance.now(),
        input = await external(file, signal)
      const decoded = performance.now(),
        { result } = await processInput(input, defaults, signal, () => {})
      times.push({
        width,
        height,
        method: result.r.analysisMethod,
        ms: Math.round(performance.now() - start),
        decode: Math.round(decoded - start),
        n: result.r.sampleCount,
      })
      if (width === 3840) {
        const dt = new DataTransfer()
        dt.items.add(file)
        document
          .querySelector('dialog.ea')!
          .dispatchEvent(
            new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }),
          )
      }
      c.width = 0
    }
    return times
  })
  console.log('EXTRACT PNG', JSON.stringify(timings))
  await field(p, 'Analysis Quality').selectOption('Full')
  await click(p, 'Extract Colors')
  await field(p, 'Analysis Quality').selectOption('Quick')
  await start(p)
  await expect(modal(p).locator('.ea-side.ea-right')).toContainText('Quick')
  await expect(modal(p).locator('.ea-colors button').first()).toBeVisible()
  await click(p, 'Close analyzer')
  await menu(p, 'Window', 'Image Color Analyzer')
  await click(p, 'History')
  await click(p, 'A')
  await expect(modal(p)).toContainText('Summary only')
})
