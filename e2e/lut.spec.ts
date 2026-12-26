import { test, expect, type Page } from '@playwright/test'
import { button, menu } from './helpers'
import { mkdir } from 'node:fs/promises'
const modal = (p: Page) => p.locator('dialog.lt')
const click = (p: Page, name: string) =>
  modal(p).getByRole('button', { name, exact: true }).first().click()
const field = (p: Page, name: string) => modal(p).getByLabel(name, { exact: true }).first()
async function shot(p: Page, key: string) {
  await mkdir('.tmp/chroma58', { recursive: true })
  await p.screenshot({ path: '.tmp/chroma58/' + key + '.png' })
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

  await menu(p, 'Window', 'LUT Studio')
  await modal(p).waitFor()
})

const idle = (p: Page) =>
  expect(modal(p).locator('.lt-screen')).toHaveAttribute('aria-busy', 'false', { timeout: 30000 })
const state = (p: Page, op = '') =>
  p.evaluate(async (op) => {
    const load = (s: string) => import('/src/' + s + '.ts'),
      w = await load('stores/workspace')
    if (op) w.useWorkspace.getState().history(op)
    const t = w.current(w.useWorkspace.getState()),
      a = t.doc.layers.at(-1).adjustment
    return {
      id: t.stateId,
      n: t.doc.layers.length,
      dirty: t.doc.dirty,
      name: a?.stack[0].table.name,
      length: a?.stack.length,
      level: a?.stack[0].intensity,
    }
  }, op)
for (const [width, height, dpr] of [
  [1280, 720, 1],
  [1366, 768, 1],
  [1920, 1080, 1],
  [2560, 1440, 2],
] as const)
  test.describe('LUT ' + width, () => {
    test.use({ viewport: { width, height }, deviceScaleFactor: dpr })
    test('Browser, slice, grid, preset, bilingual controls and clean cancel', async ({
      page: p,
    }) => {
      const old = await state(p)
      await idle(p)
      await field(p, 'Collection').selectOption('Silent Blade')
      await click(p, 'Frozen Duel')
      await click(p, 'Before and after')
      await idle(p)
      await shot(p, 'browser-' + width)
      await click(p, 'Cube')
      const c = modal(p).locator('.lt-cube'),
        box = (await c.boundingBox())!
      expect(box.height).toBeGreaterThan(120)
      await p.mouse.move(box.x + 100, box.y + 85)
      await p.mouse.down()
      await p.mouse.move(box.x + 145, box.y + 122, { steps: 4 })
      await p.mouse.up()
      await c.click()
      await field(p, 'Color Cube').selectOption('Displacement')
      await shot(p, 'cube-' + width)
      await field(p, 'Color Cube').selectOption('Slice')
      await field(p, 'Axis').selectOption('Red')
      const event = p.waitForEvent('download')
      await click(p, 'PNG ↓')
      expect((await event).suggestedFilename()).toContain('Slice-Red')
      await click(p, 'Editor')
      await click(p, 'Edit range')
      await click(p, 'Creator')
      await expect(modal(p)).toContainText('Grain')
      await click(p, '17')
      await click(p, 'Bake supported only')
      await click(p, 'Mixer')
      await field(p, 'Select Silent Snow').check()
      await click(p, 'Blend LUTs')
      await click(p, 'Comparison')
      await field(p, 'View').selectOption('3 × 3')
      await expect(modal(p).locator('.lt-screen canvas')).toHaveCount(9)
      await click(p, 'Validation')
      await click(p, 'Files')
      await click(p, '한국어')
      await expect(modal(p).locator('header')).toContainText('LUT 스튜디오')
      await click(p, 'English')
      const excess = await modal(p).evaluate((d) =>
        [d, ...d.querySelectorAll('aside,main,.cg-center')].map(
          (el) => el.scrollWidth - el.clientWidth,
        ),
      )
      expect(Math.max(...excess)).toBeLessThanOrEqual(2)
      await p.keyboard.press('Escape')
      await expect(modal(p)).toHaveCount(0)
      expect(await state(p)).toEqual(old)
    })
  })
test('Instance stack, binary deduplication, saved and reopened project, history and library', async ({
  page: p,
}) => {
  const old = await state(p)
  await click(p, 'BARA Teal Orange')
  await click(p, 'Favorite BARA Teal Orange')
  await field(p, 'Collection').selectOption('Favorites')
  await expect(modal(p).locator('.lt-pick')).toHaveCount(1)
  await click(p, '＋ Duplicate')
  await field(p, 'Intensity #').fill('50')
  await click(p, '←')
  await click(p, 'Save LUT')
  await expect(modal(p).locator('footer')).toContainText('Saved in library')
  await click(p, 'Apply')
  await expect(modal(p)).toHaveCount(0)
  const after = await state(p)
  expect(after).toMatchObject({ n: old.n + 1, level: 0.5, name: 'BARA Teal Orange', length: 2 })
  expect(await state(p, 'undo')).toEqual(old)
  expect(await state(p, 'redo')).toEqual(after)
  const result = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts'),
      tab = (await load('services/selection')).getTab(),
      io = await load('engines/file/project/io'),
      signal = new AbortController().signal
    const file = (await io.serialize(tab.doc, tab.view, signal)).file
    const doc = (await io.deserialize(file, signal)).doc
    const v = doc.layers.at(-1).adjustment.stack
    return {
      same: v[0].table.data === v[1].table.data,
      size: v[0].table.data.byteLength,
      level: v[0].intensity,
    }
  })
  expect(result).toEqual({ same: true, size: 33 ** 3 * 12, level: 0.5 })
  await p.locator('.select-layer[aria-pressed=true] .thumbnail').first().dblclick()
  await field(p, 'Collection').selectOption('Library')
  await expect(modal(p).locator('.lt-pick')).toHaveCount(1)
  await field(p, 'Collection').selectOption('Recent')
  await expect(modal(p).locator('.lt-pick')).toHaveCount(1)
  await click(p, 'Files')
  const pending = p.waitForEvent('download')
  await click(p, 'Export LUT .cube')
  const file = await (await pending).path()
  await modal(p)
    .locator('header input[type=file]')
    .setInputFiles({
      name: 'Film.cube',
      mimeType: 'text/plain',
      buffer: await (await import('node:fs/promises')).readFile(file!),
    })
  await expect(modal(p).locator('footer')).toContainText('Imported')
  await click(p, 'Cancel')
})
test('CPU and GL texture comparison, context loss, masks and tiled performance', async ({
  page: p,
}) => {
  await click(p, 'Cancel')
  const result = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts'),
      { generate, stack } = await load('core/chroma/lut/model'),
      { render } = await load('core/chroma/lut/sample'),
      { Preview } = await load('core/chroma/lut/preview')
    const { Compute } = await load('core/chroma/lut/compute')
    const engine = new Preview(),
      compute = new Compute()
    const lut = generate('Product', 17, ([r, g, b]: number[]) => [b! * g!, r! ** 2, r! * b!])
    const data = Uint8ClampedArray.from({ length: 97 * 71 * 4 }, (_, i) =>
      i % 4 === 3 ? [0, 100, 255][(i >> 2) % 3]! : (i * 37 + Math.floor(i / 22) * 13) % 256,
    )
    const image = { data, width: 97, height: 71 },
      measure = [],
      webErrors: string[] = []
    for (const method of ['Nearest', 'Trilinear', 'Tetrahedral']) {
      const s = stack({ ...lut, method })
      s.stack[0].intensity = 0.75
      const cpu = render(data, s),
        gpu = engine.run({ image, s, cpu: false })
      try {
        const out = await compute.run(image, s)
        let err = 0,
          high = 0,
          alpha = 0
        cpu.forEach((x: number, i: number) => {
          const d = Math.abs(x - out[i])
          err += d
          high = Math.max(d, high)
          if (i % 4 === 3 || !data[i - (i % 4) + 3]) alpha += d
        })
        measure.push({ method, engine: 'WebGPU', max: high, mean: err / data.length, alpha })
      } catch (e) {
        webErrors.push(String(e))
      }
      let max = 0,
        total = 0,
        alpha = 0
      cpu.forEach((x: number, i: number) => {
        const d = Math.abs(x - gpu.data[i])
        max = Math.max(max, d)
        total += d
        if (i % 4 === 3 || !data[i - (i % 4) + 3]) alpha += d
      })
      measure.push({ method, engine: gpu.engine, max, mean: total / data.length, alpha })
    }
    compute.dispose()
    const gl = engine.gpu?.gl,
      debug = gl?.getExtension('WEBGL_debug_renderer_info')
    const device = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'CPU'
    const ext = gl?.getExtension('WEBGL_lose_context')
    const s = stack(lut)
    let lost = '',
      recovered = ''
    if (ext) {
      ext.loseContext()
      await new Promise((r) => setTimeout(r, 120))
      lost = engine.run({ image, s, cpu: false }).engine
      recovered = engine.run({ image, s, cpu: false }).engine
    }
    const { drawAdjustment } = await load('engines/adjust/render'),
      { layerDefaults } = await load('core/layer/model'),
      { createMask } = await load('engines/masks/raster')
    const { build } = await load('engines/selection/mask')
    const canvas = document.createElement('canvas')
    canvas.width = 4
    canvas.height = 1
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#ff0000'
    ctx.fillRect(0, 0, 4, 1)
    const layer = {
      ...layerDefaults('LUT', 4, 1),
      type: 'adjustment',
      adjustment: stack(generate('Invert', 17, ([r, g, b]: number[]) => [1 - r!, 1 - g!, 1 - b!])),
    }
    const m = build(canvas, 0, () => new Uint8ClampedArray([0, 128, 255, 255]))
    layer.pasteMask = createMask(layer, canvas, 'lmShowSelection', m)
    drawAdjustment(ctx, layer, canvas)
    const mask = [...ctx.getImageData(0, 0, 4, 1).data]
    const stats = [],
      heap = () =>
        (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
          ?.usedJSHeapSize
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
            h = Math.min(height - y, 512)
          const data = new Uint8ClampedArray(4 * w * h).fill(144)
          const out = render(data, s)
          if (out[0] >= 144 || out[3] !== 144 || out[0] !== out[out.length - 4]) throw Error('tile')
          total += w * h
        }
      const ms = performance.now() - start
      let fps = 0,
        engineName = ''
      if (width <= 3840) {
        const img = { width, height, data: new Uint8ClampedArray(4 * width * height).fill(144) }
        const begin = performance.now()
        for (let j = 0; j < 5; j++) {
          const out = engine.run({ image: img, s, cpu: false })
          if (out.data[0] >= 144) throw Error('preview')
          engineName = out.engine
        }
        fps = 5000 / (performance.now() - begin)
      }
      stats.push({ width, total, ms, heap: heap(), engineName, fps })
    }
    const timing = []
    for (const method of ['Trilinear', 'Tetrahedral']) {
      const a = stack({ ...lut, method }),
        start = performance.now()
      for (let j = 0; j < 60; j++) render(data, a)
      timing.push({ method, ms: performance.now() - start })
    }
    engine.dispose()
    return {
      measure,
      webErrors,
      lost,
      recovered,
      device,
      stats,
      mask,
      timing,
      ua: navigator.userAgent,
    }
  })
  console.log('LUT', JSON.stringify(result))
  for (const v of result.measure) {
    expect(v.max).toBeLessThanOrEqual(1)
    expect(v.alpha).toBe(0)
  }
  if (result.lost) expect(result.lost).toBe('CPU')
  expect(result.mask.slice(0, 4)).toEqual([255, 0, 0, 255])
  expect(result.mask.slice(8, 12)).toEqual([0, 255, 255, 255])
  expect(result.mask[4]).toBeCloseTo(127, -0.2)
})
test('Shaper, large grade worker, curve, package and WebGPU selector', async ({ page: p }) => {
  await click(p, 'Creator')
  await click(p, '65')
  await click(p, 'Bake supported only')
  await expect(modal(p).locator('footer')).toContainText('MAE', { timeout: 40000 })
  await click(p, '17')
  const download = p.waitForEvent('download')
  await click(p, 'LUT + full grade ↓ ZIP')
  expect((await download).suggestedFilename()).toContain('.zip')
  await click(p, 'Editor')
  await modal(p).getByText('RGB curves', { exact: true }).click()
  await field(p, '50% #').fill('0.65')
  await click(p, 'Apply curve')
  await click(p, 'Inspector')
  await field(p, 'Renderer').selectOption('WebGPU')
  await idle(p)
  await field(p, 'Intensity #').fill('55')
  await idle(p)
  await expect(modal(p).locator('.cg-center')).not.toContainText('Invalid LUT')
  await modal(p).getByText('1D Shaper', { exact: false }).first().click()
  await click(p, 'Set shaper')
  await idle(p)
  await click(p, 'Save LUT')
  await expect(modal(p).locator('footer')).toContainText('Saved in library')
  await click(p, 'Cancel')
})
test('Signature sheet · 34 looks and Silent Blade on a shared test source', async ({ page: p }) => {
  await click(p, 'Cancel')
  const count = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { presets, preset } = await load('core/chroma/lut/collection')
    const { stack } = await load('core/chroma/lut/model')
    const { render } = await load('core/chroma/lut/sample')
    const items = presets.filter((p: { i: number }) => [0, 4, 12, 14, 20].includes(p.i))
    const sheet = document.createElement('canvas')
    sheet.width = 1200
    sheet.height = 980
    const c = sheet.getContext('2d')!
    const ramp = c.createLinearGradient(0, 0, 184, 80)
    ;['#081222', '#29456c', '#418f99', '#d19b68', '#f1d592', '#fffbef'].forEach((s, i) =>
      ramp.addColorStop(i / 5, s),
    )
    c.fillStyle = ramp
    c.fillRect(0, 0, 184, 96)
    for (let i = 0; i < 10; i++) {
      c.fillStyle = 'hsl(' + 36 * i + ' 75% 55%)'
      c.fillRect(18 * i, 78, 18, 18)
    }
    const img = c.getImageData(0, 0, 184, 96)
    c.fillStyle = '#20242c'
    c.fillRect(0, 0, 1200, 980)
    items.forEach((v: unknown, i: number) => {
      const t = preset(v, 33),
        x = 200 * (i % 6) + 8,
        y = Math.floor(i / 6) * 140 + 9
      c.putImageData(new ImageData(render(img.data, stack(t)), 184, 96), x, y)
      c.fillStyle = '#e0e5ef'
      c.font = '13px sans-serif'
      c.fillText(t.name + ' · ' + t.tags.split(' · ')[1], x, y + 117)
    })
    document.body.replaceChildren(sheet)
    sheet.style.cssText = 'position:fixed;inset:0;width:1200px;height:980px'
    return items.length
  })
  expect(count).toBe(42)
  await p.setViewportSize({ width: 1200, height: 980 })
  await shot(p, 'signature')
})
test('Even mesh export, native stack and single-channel studio', async ({ page: p }) => {
  await click(p, 'Creator')
  await click(p, '17')
  await click(p, 'Identity LUT')
  await click(p, 'Files')
  await field(p, 'Format').selectOption('3dl')
  await field(p, 'Equally spaced integer grid').check()
  const save = p.waitForEvent('download')
  await click(p, 'Export LUT .3dl')
  const path = await (await save).path()
  const fs = await import('node:fs/promises')
  const text = await fs.readFile(path!, 'utf8')
  expect(text.split('\n')[0]).toBe(Array.from({ length: 17 }, (_, i) => 63 * i).join(' '))
  await click(p, 'Creator')
  await field(p, 'LUT type').selectOption('1D')
  await field(p, 'Gamma #').fill('2')
  await click(p, 'Gamma LUT')
  await click(p, 'Inspector')
  await field(p, 'Interpolation').selectOption('Monotone')
  await click(p, '＋ Duplicate')
  await click(p, 'Files')
  await field(p, 'Format').selectOption('blutstack')
  const pending = p.waitForEvent('download')
  await click(p, 'Export LUT .blutstack')
  const file = await (await pending).path()
  await click(p, 'Reset')
  await modal(p)
    .locator('header input[type=file]')
    .setInputFiles({
      name: 'Gamma.blutstack',
      mimeType: 'application/octet-stream',
      buffer: await fs.readFile(file!),
    })
  await expect(modal(p).locator('footer')).toContainText('Imported')
  await expect(modal(p).locator('.lt-strip')).toContainText('2 · Gamma')
  await idle(p)
  await click(p, 'Cancel')
})
