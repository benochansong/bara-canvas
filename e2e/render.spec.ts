import { test, expect } from '@playwright/test'
import { button, fixture, menu } from './helpers'
test.beforeEach(async ({ page }) => {
  await page.goto('/')
})
test('A and B: sRGB alpha, clipping, transforms and sixteen verified operations', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const load = (p: string) => import(p)
    const { composite, operations } = await load('/src/engines/render/compositor.ts')
    const { createDocument } = await load('/src/core/document/model.ts')
    const doc = createDocument({
      width: 5,
      height: 5,
      background: 'customColor',
      color: '#0000ff',
      name: 'Alpha',
    })
    const base = doc.layers[0],
      top = { ...base, color: '#ff0000', opacity: 0.5, locked: true }
    doc.layers.push(top)
    const c = document.createElement('canvas')
    c.width = c.height = 7
    const ctx = c.getContext('2d')!
    function pixel(x = 2, y = 2) {
      ctx.clearRect(0, 0, 7, 7)
      composite(ctx, doc)
      return [...ctx.getImageData(x, y, 1, 1).data]
    }
    const alpha = pixel()
    top.visible = false
    const hidden = pixel()
    top.visible = true
    base.visible = false
    const transparent = pixel()
    top.transform = [1, 0, 0, 1, 3, 0]
    const moved = pixel(),
      outside = pixel(5, 2)
    base.visible = true
    top.transform = base.transform
    top.opacity = 1
    base.color = '#4080c0'
    top.color = '#804020'
    const modes = Object.keys(operations).map((mode) => {
      top.blendMode = mode
      return pixel()
    })
    return { alpha, hidden, transparent, moved, outside, modes }
  })
  expect(result.alpha[0]).toBeGreaterThanOrEqual(127)
  expect(result.alpha[0]).toBeLessThanOrEqual(129)
  expect(result.alpha[1]).toBe(0)
  expect(Math.abs(result.alpha[2]! - 127)).toBeLessThanOrEqual(1)
  expect(result.alpha[3]).toBe(255)
  expect(result.hidden).toEqual([0, 0, 255, 255])
  expect(Math.abs(result.transparent[3]! - 128)).toBeLessThanOrEqual(1)
  expect(result.moved[3]).toBe(0)
  expect(result.outside[3]).toBe(0)
  const reference = [
    [128, 64, 32],
    [32, 32, 24],
    [160, 160, 200],
    [64, 65, 145],
    [64, 64, 32],
    [128, 128, 192],
    [64, 64, 160],
    [128, 128, 176],
    [0, 0, 0],
    [129, 171, 220],
    [64, 96, 157],
    [65, 64, 48],
    [180, 95, 52],
    [77, 125, 173],
    [164, 100, 68],
    [28, 92, 156],
  ]
  expect(result.modes).toHaveLength(reference.length)
  result.modes.forEach((actual, i) =>
    reference[i]!.forEach((value, k) =>
      expect(Math.abs(actual[k]! - value)).toBeLessThanOrEqual(1),
    ),
  )
})
test('C: transparent edges, thin strokes and stale pixel check across 512px tile seams', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const load = (p: string) => import(p)
    const { createDocument } = await load('/src/core/document/model.ts')
    const { resources } = await load('/src/services/resources.ts')
    const { createBenchmarkRenderer } = await load('/src/engines/render/canvas.ts')
    const { defaults } = await load('/src/engines/render/types.ts')
    const w = 1031,
      h = 777
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d')!
    ctx.fillStyle = 'rgba(20,160,240,.45)'
    ctx.fillRect(41, 18, 988, 689)
    ctx.fillStyle = '#f35'
    ctx.fillRect(512, 0, 1, h)
    ctx.fillRect(0, 512, w, 1)
    const id = resources.add(await createImageBitmap(c))
    const doc = createDocument(
      { width: w, height: h, background: 'transparent', name: 'Edges', color: '' },
      id,
    )
    const results = []
    for (const zoom of [0.25, 1, 1.25, 4]) {
      const area = { width: Math.ceil(w * zoom), height: Math.ceil(h * zoom) }
      const draw = (tiles: string) => {
        const canvas = document.createElement('canvas')
        // Keep repeated full readbacks on one raster backend to avoid Chrome switching mid-test.
        canvas.getContext('2d', { willReadFrequently: true })
        const renderer = createBenchmarkRenderer(canvas, crypto.randomUUID(), {
          ...defaults,
          tiles,
        })
        const view = { pan: { x: 0, y: 0 }, autoFit: false, zoom }
        const first = renderer.draw(doc, view, area)
        const read = () => canvas.getContext('2d')!.getImageData(0, 0, area.width, area.height).data
        const pixels = read()
        renderer.draw(
          {
            ...doc,
            layers: doc.layers.map((l: { visible: boolean }) => ({ ...l, visible: false })),
          },
          view,
          area,
        )
        const hidden = read()
        renderer.draw(doc, view, area)
        const after = read()
        let stale = 0,
          maxDrift = 0,
          deltaAt = ''
        for (let i = 0; i < after.length; i++)
          if (after[i] !== pixels[i]) {
            stale++
            if (Math.abs(after[i]! - pixels[i]!) > maxDrift)
              deltaAt = [
                Math.floor(i / 4) % area.width,
                Math.floor(i / 4 / area.width),
                i % 4,
                pixels[i],
                after[i],
              ].join('/')
            maxDrift = Math.max(maxDrift, Math.abs(after[i]! - pixels[i]!))
          }
        renderer.dispose()
        return { pixels, stale, hidden, first, maxDrift, deltaAt }
      }
      const a = draw('alwaysTiles'),
        b = draw('off')
      let error = 0,
        hidden = 0,
        seam = 0
      for (let i = 0; i < a.pixels.length; i++) {
        const delta = Math.abs(a.pixels[i]! - b.pixels[i]!)
        error = Math.max(error, delta)
        hidden = Math.max(hidden, Math.abs(a.hidden[i]! - b.hidden[i]!))
        if (
          Math.abs((Math.floor(i / 4) % area.width) - 512 * zoom) < 4 ||
          Math.abs(Math.floor(i / 4 / area.width) - 512 * zoom) < 4
        )
          seam = Math.max(seam, delta)
      }
      results.push({
        zoom,
        error,
        hidden,
        seam,
        stale: a.stale,
        maxDrift: a.maxDrift,
        deltaAt: a.deltaAt,
        tiles: a.first.visibleTiles,
      })
    }
    resources.release(id)
    return results
  })
  console.log('tile comparison', JSON.stringify(result))
  for (const r of result) {
    expect(r.tiles).toBe(6)
    expect(r.seam).toBeLessThanOrEqual(1)
    expect(r.error).toBeLessThanOrEqual(1)
    expect(r.hidden + r.stale).toBe(0)
  }
})
test('4K navigation, original export, DPR, Navigator, idle, tab isolation and disposal', async ({
  page,
}) => {
  const results = await page.evaluate(async () => {
    const load = (p: string) => import(p)
    const { current, useWorkspace } = await load('/src/stores/workspace.ts')
    const { resources } = await load('/src/services/resources.ts')
    const { loadImage, exportImage } = await load('/src/engines/file/images.ts')
    const { diagnostics } = await load('/src/engines/render/diagnostics.ts')
    const { cache } = await load('/src/engines/render/cache.ts')
    const { createDocument } = await load('/src/core/document/model.ts')
    const tick = () =>
      new Promise<void>((r) =>
        requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
      )
    const state = useWorkspace.getState,
      tab = () => current(state())
    const c = document.createElement('canvas')
    c.width = 3840
    c.height = 2160
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#ff0000'
    ctx.fillRect(0, 0, c.width, c.height)
    const blob = await new Promise<Blob>((resolve) => c.toBlob((b) => resolve(b!)))
    const doc = await loadImage(new File([blob], '4k.png'), () => true)
    state().add(doc)
    await tick()
    const session = tab().session
    async function pixels() {
      const image = await createImageBitmap(await exportImage(doc, 'png', 1))
      ctx.drawImage(image, 0, 0)
      image.close()
      const hash = await crypto.subtle.digest('SHA-256', ctx.getImageData(0, 0, 3840, 2160).data)
      return [...new Uint8Array(hash)]
    }
    const before = await pixels()
    state().zoom(4)
    state().pan({ x: 150, y: 80 })
    await tick()
    const nav = document.querySelector('.nav-mask div')!.getBoundingClientRect().width
    const after = await pixels()
    state().zoom('actual')
    await tick()
    const enlarged = document.querySelector('.nav-mask div')!.getBoundingClientRect().width
    const count = diagnostics.get(session).count
    state().edit(doc.activeLayerId, 'New name')
    await tick()
    const idle = diagnostics.get(session).count === count
    state().zoom(4)
    const second = createDocument({
      width: 200,
      height: 200,
      background: 'customColor',
      color: '#0000ff',
      name: 'Other',
    })
    state().add(second)
    state().zoom(0.5)
    for (let i = 0; i < 15; i++) {
      state().activate(doc.id)
      state().activate(second.id)
    }
    await tick()
    const stage = document.querySelector('.stage canvas') as HTMLCanvasElement
    const blue = [
      ...stage.getContext('2d')!.getImageData(stage.width / 2, stage.height / 2, 1, 1).data,
    ]
    const zoom = tab().view.zoom
    state().close(second.id)
    await tick()
    const firstZoom = tab().view.zoom
    state().close(doc.id)
    await tick()
    return {
      same: before.join() === after.join(),
      nav,
      enlarged,
      idle,
      zoom,
      firstZoom,
      blue,
      bytes: cache.bytes,
      count: resources.count,
    }
  })
  expect(results).toMatchObject({
    same: true,
    idle: true,
    zoom: 0.5,
    firstZoom: 4,
    blue: [0, 0, 255, 255],
    bytes: 0,
    count: 0,
  })
  expect(results.nav).toBeGreaterThan(0)
  expect(results.enlarged).toBeGreaterThan(results.nav)
})
test('preview settings and opacity history are live', async ({ page }) => {
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(page))
  await menu(page, 'View', 'Render Diagnostics')
  await expect(page.locator('.metrics')).toContainText('Canvas 2D')
  const opacity = page.getByRole('spinbutton', { name: 'Opacity' })
  await opacity.fill('50')
  await opacity.press('Enter')
  await expect(opacity).toHaveValue('50')
  await button(page, 'Undo').click()
  await expect(opacity).toHaveValue('100')
  await button(page, 'Redo').click()
  await expect(opacity).toHaveValue('50')
  await menu(page, 'View', 'Pixelated Preview')
  await button(page, 'Preferences').click()
  await page.locator('summary').filter({ hasText: 'Display & Performance' }).click()
  await expect(page.getByLabel('Display quality')).toHaveValue('pixelated')
  await page.getByLabel('Cache limit').selectOption('32')
  await page.keyboard.press('Escape')
  await page.reload()
  await button(page, 'Preferences').click()
  await page.locator('summary').filter({ hasText: 'Display & Performance' }).click()
  await expect(page.getByLabel('Cache limit')).toHaveValue('32')
})
test('save and reopen workspace, opacity and blend without display caches', async ({ page }) => {
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(page))
  await expect(page.locator('.layer')).toHaveCount(2)
  const result = await page.evaluate(async () => {
    const load = (p: string) => import(p)
    const { current, useWorkspace } = await load('/src/stores/workspace.ts')
    const { serialize, deserialize } = await load('/src/engines/file/project/io.ts')
    const s = useWorkspace.getState()
    const { doc } = current(s)
    s.edit(doc.activeLayerId, 0.5)
    s.edit(doc.activeLayerId, { blendMode: 'screen' })
    s.zoom(4)
    s.pan({ x: 21, y: -31 })
    const tab = current(useWorkspace.getState())
    const signal = new AbortController().signal
    const { file } = await serialize(tab.doc, tab.view, signal)
    s.close(doc.id)
    const restored = await deserialize(file, signal)
    s.add(restored.doc, { view: restored.view })
    return { zoom: restored.view.zoom, pan: restored.view.pan, name: restored.doc.layers[1].name }
  })
  expect(result).toEqual({ zoom: 4, pan: { x: 21, y: -31 }, name: 'spot.png' })
  await expect(page.getByRole('spinbutton', { name: 'Opacity' })).toHaveValue('50')
  await expect(page.getByRole('combobox', { name: 'Blend mode' })).toHaveValue('screen')
})
test.describe('high DPI', () => {
  test.use({ deviceScaleFactor: 1.5 })
  test('viewport buffer follows DPR and resize without resizing source', async ({ page }) => {
    await button(page, 'New Document').click()
    await button(page, 'Create').click()
    const c = page.locator('.stage canvas')
    await expect(c).toBeVisible()
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect
      .poll(() =>
        c.evaluate(
          (el: HTMLCanvasElement) => el.width === Math.round(el.clientWidth * devicePixelRatio),
        ),
      )
      .toBe(true)
    await expect(page.locator('.status')).toContainText('1920 × 1080')
    await button(page, 'Actual Size').click()
    const rect = page.locator('.nav-mask div')
    const x = await rect.evaluate((el) => el.getBoundingClientRect().x)
    const box = await rect.boundingBox()
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2)
    await page.mouse.down()
    await page.mouse.move(box!.x + box!.width / 2 + 20, box!.y + box!.height / 2)
    await page.mouse.up()
    await expect.poll(() => rect.evaluate((el) => el.getBoundingClientRect().x)).toBeGreaterThan(x)
    await page.locator('.navigator').getByRole('button', { name: 'Fit to Screen' }).click()
    await expect(page.locator('.percent')).not.toHaveValue('100%')
  })
})
