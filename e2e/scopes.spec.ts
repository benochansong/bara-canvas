import { test, expect, type Page } from '@playwright/test'
import { button, menu, fixture } from './helpers'
import { mkdir, readFile } from 'node:fs/promises'
const modal = (p: Page) => p.locator('dialog.ss')
const click = (p: Page, name: string) =>
  modal(p).getByRole('button', { name, exact: true }).first().click()
const field = (p: Page, name: string) => modal(p).getByLabel(name, { exact: true }).first()
async function shot(p: Page, key: string) {
  await mkdir('.tmp/chroma59', { recursive: true })
  await p.screenshot({ path: '.tmp/chroma59/' + key + '.png' })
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

  await menu(p, 'Window', 'Scope Studio')
  await modal(p).waitFor()
})

const idle = async (p: Page) => {
  await expect(modal(p)).toHaveAttribute('aria-busy', 'false', { timeout: 45000 })
  await expect(modal(p).locator('.ss-image')).toBeVisible()
}
const state = (p: Page, undo = false) =>
  p.evaluate(async (undo) => {
    const w = await import('/src/' + 'stores/workspace.ts')
    if (undo) w.useWorkspace.getState().history('undo')
    const t = w.current(w.useWorkspace.getState())
    return [
      t.stateId,
      t.doc.layers.length,
      t.doc.marquee?.active?.count ?? 0,
      !!t.doc.layers.at(-1).pasteMask,
    ]
  }, undo)
const choose = async (p: Page, label: string, value: string) => {
  await field(p, label).selectOption(value)
  await idle(p)
}
test('workspace, overlay and plot modes, ROI, snapshots and history isolation', async ({
  page: p,
}) => {
  await idle(p)
  const base = await state(p)
  await shot(p, 'workspace')
  await choose(p, 'Input', 'Layer')
  await choose(p, 'Input', 'Layers')
  await choose(p, 'Input', 'Pattern')
  await choose(p, 'Pattern', '75%')
  await choose(p, 'Multi Scope', '5')
  await expect(modal(p).locator('.ss-chart')).toHaveCount(6)
  await field(p, 'CIE 1976 u′v′').check()
  await choose(p, 'Target gamut', 'P3')
  await choose(p, 'Matrix', '2020')
  await choose(p, 'Signal unit', '10')
  await field(p, 'Limited codes').check()
  await choose(p, 'Shape', 'Ellipse')
  await click(p, 'Snapshot')
  await choose(p, 'Pattern', '100%')
  await choose(p, 'Compare', 'Difference')
  await click(p, 'Freeze Scope')
  await expect(modal(p).locator('footer')).toContainText('Frozen')
  await click(p, 'Resume Scope')
  await idle(p)
  await choose(p, 'Style', 'CDF')
  for (const key of [
    'RGB Wave',
    'YCbCr',
    'Alpha',
    'Chroma',
    'Clipping',
    'Gamut',
    'Balance',
    'Saturation',
  ])
    await choose(p, 'Scope 2', key)
  await choose(p, 'Overlay', 'False')
  await click(p, 'Warnings')
  await choose(p, 'Scheme', 'Cinematic')
  await shot(p, 'warnings')
  await choose(p, 'Overlay', 'Zebra')
  await click(p, '한국어')
  await expect(modal(p)).toContainText('스코프 스튜디오')
  await shot(p, 'ko')
  await click(p, 'English')
  await click(p, 'Close')
  expect(await state(p)).toEqual(base)
})
test('sample, linked signal range, explicit selection and layer mask undo', async ({ page: p }) => {
  await idle(p)
  const base = await state(p)
  await modal(p).locator('.ss-image').click()
  await expect(modal(p)).toContainText('Sample Inspector')
  await modal(p)
    .locator('[data-plot=Waveform]')
    .first()
    .evaluate((el) => el.scrollIntoView())
  const drag = async () => {
    const b = (await modal(p).locator('[data-plot=Waveform]').first().boundingBox())!
    await p.mouse.move(b.x + 32, b.y + 3)
    await p.mouse.down()
    await p.mouse.move(b.x + b.width * 0.62, b.y + b.height - 15)
    await p.mouse.up()
    await expect(field(p, 'Overlay')).toHaveValue('Range')
  }
  await drag()
  await click(p, 'Apply to document')
  await expect(modal(p)).toHaveCount(0)
  expect((await state(p))[2]).toBeGreaterThan(0)
  await menu(p, 'Window', 'Scope Studio')
  await idle(p)
  await choose(p, 'Input', 'Selection')
  await choose(p, 'Action', 'mask')
  await drag()
  await click(p, 'Apply to document')
  await expect(modal(p)).toHaveCount(0)
  expect((await state(p))[3]).toBe(true)
  await menu(p, 'Window', 'Scope Studio')
  await idle(p)
  await choose(p, 'Input', 'Mask')
  await click(p, 'Close')
  await state(p, true)
  expect(await state(p, true)).toEqual(base)
})
test('reports, settings, persistence and reference isolation', async ({ page: p }) => {
  await idle(p)
  await field(p, 'Input').selectOption('External')
  await field(p, 'Reference').setInputFiles(await fixture(p))
  await idle(p)
  await choose(p, 'Overlay', 'Gamut')
  await expect(modal(p).getByText('Apply to document')).toBeDisabled()
  await click(p, 'Export report')
  const file = async (name: string) => {
    const d = p.waitForEvent('download')
    await click(p, name)
    return readFile(await (await d).path())
  }
  for (const type of ['PNG', 'SVG', 'JSON', 'CSV']) {
    const b = await file(type)
    expect(b.length).toBeGreaterThan(1000)
    if (type === 'JSON') expect(JSON.parse(b.toString()).validSampleCount).toBe(24 * 32)
    if (type === 'PNG') expect(b[0]).toBe(137)
  }
  await click(p, 'Library')
  await click(p, 'Save settings')
  for (const type of ['bscope', 'bscopepack', 'bscopelayout']) {
    const b = await file('.' + type)
    expect(JSON.parse(b.toString()).format).toBe(type)
    await field(p, 'Import settings').setInputFiles({
      name: 'data.' + type,
      mimeType: 'application/json',
      buffer: b,
    })
  }
  await choose(p, 'Multi Scope', '2')
  await click(p, 'Close')
  await menu(p, 'Window', 'Scope Studio')
  await idle(p)
  await expect(modal(p).locator('.ss-chart')).toHaveCount(3)
})
test('linked live grade and LUT preview', async ({ page: p }) => {
  await idle(p)
  await click(p, 'Close')
  for (const title of ['Color Studio · Grading', 'LUT Studio']) {
    await menu(p, 'Window', title)
    const d = p.locator('dialog.cg')
    await d.getByRole('button', { name: 'Scopes', exact: true }).click()
    await expect(d.locator('.ss-chart')).toHaveCount(2)
    const read = () =>
      d
        .locator('.ss-chart')
        .last()
        .evaluate((c) => (c as HTMLCanvasElement).toDataURL())
    await expect(d.getByText(/sRGB preview · Balanced/).first()).toBeVisible()
    const base = await read()
    if (title.startsWith('Color')) {
      await d.getByLabel('Exposure #', { exact: true }).first().fill('1.25')
    } else await d.getByRole('button', { name: 'BARA Warm Film', exact: true }).first().click()
    await expect.poll(read).not.toBe(base)
    await shot(p, title.slice(0, 3))
    await d.getByRole('button', { name: 'Cancel', exact: true }).first().click()
  }
})
test('DPR, scaling and panel containment', async ({ page: p }) => {
  await idle(p)
  const session = await p.context().newCDPSession(p)
  for (const [width, height, deviceScaleFactor] of [
    [1280, 720, 1],
    [1366, 768, 1],
    [1920, 1080, 1],
    [2560, 1440, 1],
    [1280, 720, 2],
  ] as const) {
    await session.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor,
      mobile: false,
    })
    await p.waitForTimeout(400)
    const v = await modal(p).evaluate((d) => {
      const boxes = Array.from(d.querySelectorAll('header,footer,.ss-chart,.ss-image')).map((el) =>
        el.getBoundingClientRect(),
      )
      const fits = boxes.every(
        (b) =>
          b.y >= 0 &&
          b.x >= 0 &&
          b.width > 32 &&
          b.height > 16 &&
          b.bottom <= innerHeight &&
          b.right <= innerWidth,
      )
      const plots = [...d.querySelectorAll<HTMLCanvasElement>('.ss-chart')]
      return {
        fits,
        ratio: plots.every((c) => Math.abs(c.width - devicePixelRatio * c.clientWidth) < 2),
        overflow: d.scrollWidth - d.clientWidth,
        footer: d.querySelector('footer')!.scrollHeight - d.querySelector('footer')!.clientHeight,
      }
    })
    console.log(
      'SCOPE_VIEW',
      width,
      height,
      deviceScaleFactor,
      v,
      await modal(p)
        .locator('.ss-chart')
        .evaluateAll((els) =>
          els.map((e) => [(e as HTMLCanvasElement).width, e.clientWidth, devicePixelRatio]),
        ),
    )
    expect(v).toEqual({ fits: true, ratio: true, overflow: 0, footer: 0 })
    await shot(p, 'scale-' + width + '-' + deviceScaleFactor)
  }
})
test('WebGPU atomics and loss recovery, analysis dimensions, cancellation', async ({ page: p }) => {
  await idle(p)
  const result = await p.evaluate(async () => {
    const load = (s: string) => import('/src/core/chroma/scopes/' + s + '.ts')
    const { frameInput, identify } = await load('sampling'),
      { run } = await load('runner'),
      { ScopeGPU } = await load('gpu'),
      { defaults } = await load('model')
    const { pattern } = await load('patterns'),
      { accumulator } = await load('engine')
    const data = pattern('Hue', 509, 129),
      i = frameInput(data, 'Color bars'),
      source = identify(i, 'Input')
    const cpu = accumulator(source, defaults, data.width, data.height)
    cpu.push({ ...data, y: 0 })
    const r = cpu.finish()
    const gpu = new ScopeGPU(),
      bins = await gpu.run(data.data, 509, 256)
    let max = -1,
      sum = 0
    if (bins) {
      max = 0
      for (let i = 0; i < bins.length; i++) {
        const error = Math.abs(bins[i] - r.data['RGB'[i >>> 16]!][i % 65536])
        max = Math.max(error, max)
        sum += error
      }
      gpu.device.destroy()
      await new Promise((r) => setTimeout(r, 120))
    }
    const lost = !(await gpu.run(data.data, 509, 256))
    gpu.dispose()
    const c = new AbortController()
    const cancel = run(i, source, defaults, c.signal).catch((e: Error) => e.name)
    c.abort()
    const tested = await run(i, source, { ...defaults, gpu: true }, new AbortController().signal)
    let error = 0
    for (const k of ['R', 'G', 'B'])
      for (let j = 0; j < 65536; j++)
        error = Math.max(error, Math.abs(r.data[k][j] - tested.result.data[k][j]))
    const timings = []
    for (const [width, height] of [
      [512, 512],
      [1920, 1080],
      [3840, 2160],
      [7680, 4320],
      [12000, 8000],
    ] as const) {
      const frame = { width, height, data: new Uint8ClampedArray(width * height * 4) }
      for (let x = 0; x < width; x++)
        frame.data.set([x % 256, Math.floor((x / width) * 255), 255 - (x % 256), 255], 4 * x)
      for (let y = 1; y < height; y++) frame.data.copyWithin(y * width * 4, 0, width * 4)
      const input = frameInput(frame, 'ramp')
      for (const quality of ['Draft', 'Balanced']) {
        const start = performance.now()
        const x = await run(
          input,
          identify(input, 'Input'),
          { ...defaults, quality },
          new AbortController().signal,
        )
        timings.push([
          width,
          height,
          quality,
          x.result.validSampleCount,
          Math.round(x.result.elapsedTime),
          Math.round(performance.now() - start),
        ])
      }
    }
    return {
      max,
      sum,
      lost,
      aborted: await cancel,
      worker: tested.result.gpuPixels,
      error,
      timings,
      cores: navigator.hardwareConcurrency,
      ua: navigator.userAgent,
    }
  })
  console.log('SCOPE_BENCH', JSON.stringify(result))
  expect(result.aborted).toBe('AbortError')
  expect(result.lost).toBe(true)
  expect(result.error).toBe(0)
  if (result.max >= 0) expect(result.max).toBe(0)
  expect(result.timings.every((a: (number | string)[]) => Number(a[3]) >= 17500)).toBe(true)
})
test('stage cut points, source failure recovery, pattern document and job cancellation', async ({
  page: p,
}) => {
  await idle(p)
  await choose(p, 'Stage', 'Source')
  await field(p, 'Stage').selectOption('PreLUT')
  await expect(modal(p).locator('footer')).toContainText('Check visibility')
  await choose(p, 'Stage', 'Final')
  await field(p, 'Input').selectOption('Selection')
  await expect(modal(p).locator('footer')).toContainText('Check visibility')
  await choose(p, 'Input', 'Pattern')
  await field(p, 'Quality').selectOption('Full')
  await click(p, 'Cancel')
  await choose(p, 'Pattern', 'Ramp')
  await expect(modal(p).locator('footer')).toContainText('331,776')
  await click(p, 'Open as new document')
  await expect(modal(p)).toHaveCount(0)
  await expect
    .poll(() =>
      p.evaluate(
        async () =>
          (await import('/src/' + 'stores/workspace.ts')).useWorkspace.getState().tabs.length,
      ),
    )
    .toBe(2)
})
