import { test, expect, type Page } from '@playwright/test'
import { button, menu } from './helpers'
import { mkdir, readFile } from 'node:fs/promises'
const modal = (p: Page) => p.locator('dialog.gd')
const click = (p: Page, name: string) =>
  modal(p).getByRole('button', { name, exact: true }).first().click()
const field = (p: Page, name: string) => modal(p).getByLabel(name, { exact: true }).first()
async function shot(p: Page, key: string) {
  await mkdir('.tmp/chroma55', { recursive: true })
  await p.screenshot({ path: '.tmp/chroma55/' + key + '.png' })
}
async function state(p: Page, action = '') {
  return p.evaluate(async (action) => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = await load('stores/workspace')
    if (action) w.useWorkspace.getState().history(action)
    const tab = w.current(w.useWorkspace.getState()),
      d = tab.doc,
      l = d.layers.find((v: { id: string }) => v.id === d.activeLayerId)
    return {
      resource: l.resourceId,
      fill: l.gradientFill?.type,
      name: l.name,
      count: d.layers.length,
      kind: l.adjustment?.chromaGradient?.name,
      fx: l.style?.effects.map((v: { type: string }) => v.type),
      mask: l.pasteMask?.pixels.count,
      selection: d.marquee?.active?.count,
      gradients: d.gradients?.length,
      dirty: d.dirty,
    }
  }, action)
}
const type = (p: Page, name: string) => field(p, 'Gradient Type').selectOption(name)
const target = (p: Page, name: string) => field(p, 'Apply to').selectOption(name)
async function apply(p: Page) {
  await modal(p).locator('.primary').click()
  await expect(modal(p)).toHaveCount(0)
}
async function move(p: Page, handle: string, x: number, y: number) {
  const b = (await modal(p)
    .locator('[data-handle="' + handle + '"]')
    .boundingBox())!
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await p.mouse.down()
  await p.mouse.move(b.x + b.width / 2 + x, b.y + b.height / 2 + y, { steps: 5 })
  await p.mouse.up()
}
async function pixels(p: Page) {
  await p.evaluate(
    () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  )
  return modal(p)
    .locator('canvas[aria-busy=false]')
    .evaluate((c: HTMLCanvasElement) => {
      const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
      return data.reduce((n, k, i) => (n + k * (i % 19)) % 1000000007, 0)
    })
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
  await p.keyboard.press('g')
  await modal(p).waitFor()
})

test('01 11–17 34 56 · stop selection, one drag, edit history and cancel', async ({ page: p }) => {
  const before = await state(p),
    d = modal(p)
  await shot(p, 'stops')
  await field(p, 'Color Stop 1').dblclick()
  const picker = p.locator('dialog.bc-picker')
  await picker.getByLabel('HEX', { exact: true }).fill('#dd2244')
  await picker.locator('.primary').click()
  await expect(d.locator('.gd-color')).toHaveText(/#DD2244/i)
  const a = d.locator('.gd-rail').last().locator('button[aria-pressed]')
  await click(p, 'Color Stop +')
  await expect(a).toHaveCount(5)
  await field(p, 'Midpoint %').fill('25')
  await field(p, 'Locked').check()
  await p.keyboard.press('Tab')
  await click(p, 'Opacity Stop +')
  await field(p, 'Opacity %').fill('45')
  await a.nth(1).click()
  await a.nth(3).click({ modifiers: ['Control'] })
  await expect(d.getByText('Selection · 2')).toBeVisible()
  await click(p, 'Align')
  await d.getByTitle('Undo', { exact: true }).click()
  await a.nth(1).click()
  await click(p, 'Delete')
  await expect(a).toHaveCount(4)
  const read = async () => {
    await click(p, 'Files')
    const event = p.waitForEvent('download')
    await click(p, 'Export .bgradient')
    const json = JSON.parse((await readFile(await (await event).path())).toString())
    await click(p, 'Edit')
    return json.gradient
  }
  const original = await read()
  const old = await pixels(p)
  const delta = () =>
    d.locator('canvas').evaluate((c: HTMLCanvasElement & { prior?: Uint8ClampedArray }) => {
      const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data,
        prior = c.prior ?? data
      c.prior = data
      let rgb = 0,
        alpha = 0
      for (let i = 0; i < data.length; i++) {
        const diff = Math.abs(data[i]! - prior[i]!)
        if (i % 4 === 3) alpha = Math.max(alpha, diff)
        else rgb = Math.max(rgb, diff)
      }
      return { rgb, alpha }
    })
  await delta()
  await move(p, 'Move', -68, 21)
  await expect.poll(() => pixels(p)).not.toBe(old)
  await d.getByTitle('Undo', { exact: true }).click()
  expect(await read()).toEqual(original)
  await pixels(p)
  const restored = await delta()
  console.log('GRADIENT', JSON.stringify({ restored }))
  expect(restored.rgb).toBeLessThanOrEqual(3)
  expect(restored.alpha).toBe(0)
  await click(p, 'Cancel')
  expect(await state(p)).toEqual(before)
})
test('25–34 36 56 · real freeform path, mesh handle, node, topology, fill and re-edit', async ({
  page: p,
}) => {
  await type(p, 'Freeform')
  await click(p, 'Add path')
  await field(p, 'Weight').selectOption('Gaussian')
  await expect.poll(() => pixels(p)).toBeGreaterThan(0)
  await move(p, 'Point 3', 40, 35)
  await move(p, 'c1', -33, 43)
  await expect.poll(() => pixels(p)).toBeGreaterThan(0)
  await shot(p, 'field')
  await type(p, 'Mesh')
  await click(p, 'Add Row')
  await click(p, 'Add Column')
  await expect(modal(p).locator('[data-handle^="Node"]')).toHaveCount(16)
  await move(p, 'Node 10', 21, 14)
  await move(p, 'up', 25, -4)
  await expect.poll(() => pixels(p)).toBeGreaterThan(0)
  await field(p, 'Alpha %').fill('57')
  await pixels(p)
  await shot(p, 'mesh')
  await apply(p)
  const after = await state(p)
  expect(after.fill).toBe('Mesh')
  const saved = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts'),
      io = await load('engines/file/project/io')
    const { imageIds, resources } = await load('services/resources')
    const tab = (await load('services/selection')).getTab(),
      signal = new AbortController().signal
    const snapshot = await io.serialize(tab.doc, tab.view, signal)
    const { doc } = await io.deserialize(snapshot.file, signal)
    const canvas = document.createElement('canvas')
    canvas.width = doc.width
    canvas.height = doc.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    const { composite } = await load('engines/render/compositor')
    const rgba = (d: typeof doc) => {
      ctx.clearRect(0, 0, doc.width, doc.height)
      composite(ctx, d)
      return ctx.getImageData(0, 0, doc.width, doc.height).data
    }
    try {
      const old = rgba(tab.doc),
        copy = rgba(doc)
      return {
        equal: old.every((n, i) => n === copy[i]),
        alpha: doc.layers.at(-1).gradientFill.mesh.nodes[10].color.a,
      }
    } finally {
      for (const id of imageIds(doc)) resources.release(id)
      canvas.width = 0
    }
  })
  expect(saved).toEqual({ equal: true, alpha: 0.57 })
  expect((await state(p, 'undo')).count).toBe(after.count - 1)
  expect(await state(p, 'redo')).toEqual(after)
  await p.locator('.select-layer[aria-pressed=true] .thumbnail').first().dblclick()
  await expect(field(p, 'Apply to')).toHaveValue('Edit fill')
  await type(p, 'Star')
  await apply(p)
  expect((await state(p)).fill).toBe('Star')
  await menu(p, 'Window', 'Gradient Editor')
  await target(p, 'Rasterize')
  await apply(p)
  expect((await state(p)).fill).toBeUndefined()
})
test('37–41 · raster fork, masks, overlay, stroke, map', async ({ page: p }) => {
  const before = await state(p)
  await target(p, 'Raster')
  await field(p, 'Preserve alpha').check()
  await apply(p)
  const after = await state(p)
  expect(after.resource).not.toBe(before.resource)
  expect((await state(p, 'undo')).resource).toBe(before.resource)
  await state(p, 'redo')
  for (const name of ['Overlay', 'Stroke', 'Layer mask', 'Selection', 'Map']) {
    await p.keyboard.press('g')
    await target(p, name)
    if (name === 'Stroke') await field(p, 'Stroke mode').selectOption('Across')
    await apply(p)
    const s = await state(p)
    if (name === 'Overlay') expect(s.fx).toContain('gradientOverlay')
    if (name === 'Stroke') expect(s.fx).toContain('stroke')
    if (name === 'Selection') expect(s.selection).toBeGreaterThan(0)
    if (name === 'Layer mask') expect(s.mask).toBeGreaterThan(0)
    if (name === 'Map') expect(s.kind).toBe('Aurora')
  }
})
test('42–48 56 · position, analysis, palette, harmony, library and document', async ({
  page: p,
}) => {
  await click(p, 'Generate')
  await field(p, 'Sample path').selectOption('Diagonal')
  await click(p, 'Sample path')
  await expect(modal(p).getByRole('status')).toContainText('256 →')
  await click(p, 'Extract dominant colors')
  await expect(field(p, 'Gradient name')).toHaveValue('Image colors')
  await field(p, 'Order').selectOption('Weight')
  await modal(p).locator('.gd-chips button').first().click()
  await modal(p).locator('.gd-chips button').nth(1).click()
  await modal(p).getByRole('button', { name: 'From palette' }).click()
  await expect(modal(p).locator('.gd-rail').last().locator('[aria-pressed]')).toHaveCount(2)
  await click(p, 'Harmony')
  await expect(field(p, 'Gradient name')).toHaveValue('triadic')
  await shot(p, 'generate')
  await click(p, 'Library')
  await field(p, 'Category').selectOption('Jewelry')
  await click(p, 'Ruby')
  await shot(p, 'library')
  await click(p, 'Save copy')
  await expect(field(p, 'Gradient name')).toHaveValue('Ruby copy')
  await field(p, 'Gradient name').fill('Crimson lake')
  await click(p, 'Update preset')
  await expect(modal(p).locator('.gd-list')).toContainText('Crimson lake')
  await click(p, '★ Favorite')
  await expect(modal(p).getByRole('button', { name: '★ Favorite' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await click(p, 'Save to project')
  await expect.poll(async () => (await state(p)).gradients).toBe(1)
  await click(p, 'Cancel')
  expect((await state(p, 'undo')).gradients ?? 0).toBe(0)
  await p.reload()
  const items = await p.evaluate(async () => {
    const lib = await (await import('/src/' + 'core/chroma/gradient/library.ts')).persist()
    return [lib.items[0]?.name, lib.favorites.includes(lib.items[0].id)]
  })
  expect(items).toEqual(['Crimson lake', true])
})
test('49–54 · native import, pack, CSS, safe SVG, GGR, PNG', async ({ page: p }) => {
  await click(p, 'Library')
  await click(p, 'Save preset')
  await expect(field(p, 'Library view')).toHaveValue('My Gradients')
  await click(p, 'Files')
  for (const format of ['bgradient', 'bgradientpack', 'json', 'css', 'svg', 'ggr', 'png']) {
    await field(p, 'Export format').selectOption(format)
    const event = p.waitForEvent('download')
    await click(p, 'Export .' + format)
    const file = await event,
      buffer = await readFile(await file.path())
    expect(buffer.length).toBeGreaterThan(100)
    if (format === 'png') expect(buffer.toString('ascii', 1, 4)).toBe('PNG')
    if (format === 'bgradientpack') expect(JSON.parse(buffer.toString()).items.length).toBe(2)
    await field(p, 'Import gradient').setInputFiles({
      name: file.suggestedFilename(),
      mimeType: 'application/octet-stream',
      buffer,
    })
    await expect
      .poll(() =>
        p.evaluate(async () => {
          const l = await (await import('/src/' + 'core/chroma/gradient/library.ts')).persist()
          return l.imported.length
        }),
      )
      .toBe(
        ['bgradient', 'bgradientpack', 'json', 'css', 'svg', 'ggr', 'png'].indexOf(format) +
          (format === 'bgradient' ? 1 : 2),
      )
  }
  await field(p, 'Import gradient').setInputFiles({
    name: 'bad.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg><script>alert(1)</script></svg>'),
  })
  await expect(modal(p).getByRole('status')).toContainText('Unsafe SVG')
})
test('34 58 · geometry and localization at desktop widths', async ({ page: p }) => {
  await click(p, '한국어')
  await expect(modal(p).getByText('그라디언트 편집기')).toBeVisible()
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1920, 1080],
    [2560, 1440],
  ] as const) {
    await p.setViewportSize({ width, height })
    const b = (await modal(p).locator('.gd-paper').boundingBox())!
    await p.mouse.move(b.x + b.width * 0.15, b.y + b.height * 0.35)
    await p.mouse.down()
    await p.mouse.move(b.x + b.width * 0.85, b.y + b.height * 0.65, { steps: 4 })
    await p.mouse.up()
    await pixels(p)
    const end = (await modal(p).locator('[data-handle=End]').boundingBox())!
    expect(Math.abs(end.x + end.width * 0.5 - b.x - b.width * 0.85)).toBeLessThan(2)
    expect(Math.abs(end.y + end.height * 0.5 - b.y - b.height * 0.65)).toBeLessThan(2)
    expect(
      await modal(p).evaluate(
        (el) =>
          [el, ...el.querySelectorAll('.gd-grid,.gd-panel')].every(
            (n) => n.scrollWidth <= n.clientWidth + 1,
          ) && el.getBoundingClientRect().bottom <= innerHeight,
      ),
    ).toBe(true)
    await shot(p, 'ko-' + width)
  }
  await click(p, 'English')
})
test.describe('Scaled', () => {
  test.use({ deviceScaleFactor: 1.5 })
  test('34 · high DPR', async ({ page: p }) => {
    await move(p, 'End', -35, -12)
    await pixels(p)
    expect(await p.evaluate(() => devicePixelRatio)).toBe(1.5)
    await shot(p, 'DPR')
  })
})
test('59 · worker RGBA output, cancellation, heap and interactive draws', async ({ page: p }) => {
  const stats = await p.evaluate(async () => {
    const load = (s: string) => import('/src/core/chroma/gradient/' + s + '.ts')
    const { render, tasks, image } = await load('worker'),
      { create, kind } = await load('model'),
      { renderer } = await load('render'),
      { grid } = await load('mesh')
    const g = create(),
      times = []
    const heap = () =>
      Math.round(
        (((performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
          ?.usedJSHeapSize ?? 0) /
          1048576) *
          10,
      ) / 10
    for (const [width, height] of [
      [512, 512],
      [1920, 1080],
      [3840, 2160],
      [7680, 4320],
      [12000, 8000],
    ] as const) {
      const start = performance.now(),
        before = heap()
      let bytes = 0,
        peak = before,
        count = 0,
        check = 0
      await render(g, { width, height }, new AbortController().signal, (d: Uint8ClampedArray) => {
        bytes += d.length
        peak = Math.max(peak, heap())
        count++
        check += d[0]! + d.at(-1)!
      })
      if (bytes !== width * height * 4 || !check) throw Error('incomplete')
      times.push({
        width,
        height,
        bytes,
        count,
        ms: Math.round(performance.now() - start),
        before,
        peak,
        end: heap(),
      })
    }
    const outputs = []
    for (const [width, height] of [
      [3840, 2160],
      [7680, 4320],
    ] as const) {
      const start = performance.now(),
        el = await image(g, { width, height }, new AbortController().signal)
      const png = await new Promise<Blob>((resolve, reject) =>
        el.toBlob((v: Blob | null) => (v ? resolve(v) : reject(Error('png')))),
      )
      el.width = 0
      const bitmap = await createImageBitmap(png)
      if (bitmap.width !== width || bitmap.height !== height) throw Error('output size')
      bitmap.close()
      outputs.push({ width, height, bytes: png.size, ms: Math.round(performance.now() - start) })
    }
    const c = new AbortController()
    try {
      await render(g, { width: 800, height: 800 }, c.signal, () => c.abort())
      throw Error('not cancelled')
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) throw e
    }
    const preview = []
    for (const k of ['Linear', 'Mesh']) {
      const v = kind(g, k)
      if (k === 'Mesh')
        v.mesh = grid(
          10,
          10,
          g.colorStops.map((s: { color: unknown }) => s.color),
        )
      const start = performance.now(),
        width = k === 'Mesh' ? 132 : 224,
        height = Math.round(width * 0.66)
      for (let i = 0; i < 30; i++) {
        await new Promise(requestAnimationFrame)
        const mesh =
          k === 'Mesh'
            ? {
                ...v.mesh,
                nodes: v.mesh.nodes.map((n: { x: number }, j: number) =>
                  j === 44 ? { ...n, x: n.x + Math.sin(i) * 0.02 } : n,
                ),
              }
            : v.mesh
        const data = renderer(
          { ...v, mesh, start: { x: i / 100, y: 0.5 } },
          { width, height },
          false,
        )(0, height)
        if (!data.length) throw Error('empty')
      }
      preview.push({ k, width, height, fps: +(30000 / (performance.now() - start)).toFixed(2) })
    }
    return { times, active: tasks.active, preview, outputs }
  })
  console.log('GRADIENT', JSON.stringify(stats))
  expect(stats.active).toBe(0)
})

test('28–34 · measure interactive draft redraws for real pointer drags', async ({ page: p }) => {
  for (const name of ['Linear', 'Mesh']) {
    if (name === 'Mesh') {
      await type(p, name)
      await click(p, '10²')
    }
    await pixels(p)
    const b = (await modal(p)
      .locator('[data-handle="' + (name === 'Linear' ? 'Move' : 'Node 44') + '"]')
      .boundingBox())!
    const x = b.x + b.width / 2,
      y = b.y + b.height / 2
    await p.mouse.move(x, y)
    await p.mouse.down()
    await p.evaluate(() => {
      const c = document.querySelector('.gd-paper canvas')!,
        s = { start: performance.now(), frames: 0 }
      const o = new MutationObserver(() => {
        s.frames++
      })
      o.observe(c, { attributes: true, attributeFilter: ['data-draft'] })
      Object.assign(c, { s, o })
    })
    for (let i = 0; i < 50; i++)
      await p.mouse.move(x + Math.sin(i / 6) * 12, y + Math.cos(i / 6) * 10)
    const value = await p.evaluate(() => {
      const { s, o } = document.querySelector('.gd-paper canvas') as unknown as {
        s: { start: number; frames: number }
        o: MutationObserver
      }
      o.disconnect()
      const ms = performance.now() - s.start
      return { frames: s.frames, ms: Math.round(ms), fps: +((1000 * s.frames) / ms).toFixed(1) }
    })
    await p.mouse.up()
    await pixels(p)
    console.log('GRADIENT', JSON.stringify({ name, drag: value }))
    expect(value.frames).toBeGreaterThan(0)
  }
})
