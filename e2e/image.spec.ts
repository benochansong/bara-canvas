import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { button, menu } from './helpers'
const dialog = (p: Page) => p.getByRole('dialog')
const num = (p: Page, name: string, value: number) =>
  dialog(p).getByLabel(name, { exact: true }).fill(String(value))
const input = (p: Page) => p.locator('input[type=file]').first()
async function fixture(p: Page, width = 1920, height = 1080, format = 'png') {
  const encoded = await p.evaluate(
    ({ width, height, format }) => {
      const c = document.createElement('canvas')
      c.width = width
      c.height = height
      const g = c.getContext('2d')!
      g.fillStyle = '#dd4017'
      g.fillRect(4, 4, width - 8, height - 8)
      g.fillStyle = '#33cc88'
      g.fillRect(6, 8, 30, 48)
      for (let i = 100; i < width; i += 100) g.fillRect(i, 20, 2, height - 40)
      return c.toDataURL('image/' + format).split(',')[1]!
    },
    { width, height, format },
  )
  return {
    name: 'test' + width + '.' + format,
    mimeType: 'image/' + format,
    buffer: Buffer.from(encoded, 'base64'),
  }
}
async function open(p: Page, w = 1920, h = 1080) {
  await input(p).setInputFiles(await fixture(p, w, h))
  await expect(p.locator('.layer')).toHaveCount(2)
}
const info = (p: Page) =>
  p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { useWorkspace, current } = await load('/src/stores/workspace.ts')
    const { resources } = await load('/src/services/resources.ts')
    const { processStats } = await load('/src/engines/image/processing.ts')
    const tab = current(useWorkspace.getState()),
      doc = tab.doc
    return {
      w: doc.width,
      h: doc.height,
      ppi: doc.resolution,
      l: doc.layers.at(-1),
      count: resources.count,
      workers: processStats.workers,
      past: tab.past.length,
      dirty: doc.dirty,
    }
  })
async function exported(p: Page) {
  return p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { useWorkspace, current } = await load('/src/stores/workspace.ts')
    const { exportImage } = await load('/src/engines/file/images.ts')
    const doc = current(useWorkspace.getState()).doc
    const bmp = await createImageBitmap(await exportImage(doc, 'png', 1))
    const c = document.createElement('canvas')
    c.width = bmp.width
    c.height = bmp.height
    const g = c.getContext('2d')!
    g.drawImage(bmp, 0, 0)
    bmp.close()
    const data = g.getImageData(0, 0, c.width, c.height).data
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)))
    return {
      w: c.width,
      h: c.height,
      alpha: data[3],
      center: g.getImageData(c.width / 2, c.height / 2, 1, 1).data[3],
      hash,
    }
  })
}
const apply = async (p: Page) => {
  await button(p, 'Apply').click()
  await expect(dialog(p)).toHaveCount(0)
}
const settings = async (p: Page) => {
  await button(p, 'Crop Settings').click()
  await expect(dialog(p)).toBeVisible()
}
const dismiss = async (p: Page) =>
  dialog(p).getByRole('button', { name: 'Close', exact: true }).last().click()
test.beforeEach(async ({ page: p }) => {
  await p.addInitScript(() =>
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true }),
  )
  await p.goto('/')
})
test('A B H · image and canvas sizing, anchors, print units, PPI only and undo', async ({
  page: p,
}) => {
  await open(p)
  const original = await info(p)
  await p.keyboard.press('Control+Alt+i')
  await num(p, 'Width', 1280)
  await expect(dialog(p)).toContainText('1280 × 720')
  await p.screenshot({ path: '.tmp/sizing.png' })
  await apply(p)
  expect(await info(p)).toMatchObject({ w: 1280, h: 720, past: 1 })
  await p.keyboard.press('Control+z')
  expect(await info(p)).toEqual(original)
  await p.keyboard.press('Control+Shift+z')
  await menu(p, 'Image', 'Canvas Size')
  await num(p, 'Width', 1600)
  await num(p, 'Height', 900)
  await apply(p)
  const canvas = await info(p)
  expect(canvas.l).toMatchObject({ x: 160, y: 90, width: 1920, resourceId: original.l.resourceId })
  await menu(p, 'Image', 'Image Size')
  await dialog(p).getByLabel('Preset', { exact: true }).selectOption({ label: 'A4 · 210 × 297 mm' })
  await expect(dialog(p)).toContainText('2480 × 3508')
  await dialog(p).getByLabel('Unit', { exact: true }).selectOption('px')
  await apply(p)
  await p.keyboard.press('Control+Alt+i')
  await dialog(p).getByLabel('Resample', { exact: true }).uncheck()
  await num(p, 'Resolution', 150)
  await apply(p)
  expect(await info(p)).toMatchObject({ w: 2480, h: 3508, ppi: 150 })
})
test('C J · fixed crop, drag, language, screen changes and output pixels', async ({ page: p }) => {
  await open(p)
  await p.keyboard.press('c')
  await p.locator('.options select').first().selectOption('16:9')
  const corner = (await p.locator('[data-crop="8"]').boundingBox())!
  await p.mouse.move(corner.x + 10, corner.y + 10)
  await p.mouse.down()
  await p.mouse.move(corner.x - 87, corner.y - 62, { steps: 6 })
  await p.mouse.up()
  const frame = () => p.locator('.crop-outline').getAttribute('points')
  const points = await frame()
  const crop = () =>
    p.evaluate(async () => {
      const load = (s: string) => import(s)
      return (await load('/src/engines/image/controller.ts')).image().crop.box
    })
  const originalBox = await crop()
  await p.locator('.language select').selectOption('ko')
  await p.locator('.language select').selectOption('en')
  expect(await frame()).toEqual(points)
  const sash = (await p.locator('[data-resize=right]').boundingBox())!
  await p.mouse.move(sash.x + 2, sash.y + 75)
  await p.mouse.down()
  await p.mouse.move(sash.x - 40, sash.y + 75, { steps: 5 })
  await p.mouse.up()
  await menu(p, 'Window', 'Interface Settings')
  await p.getByLabel('UI Scale').selectOption('125')
  await button(p, 'Apply Settings').click()
  expect(await crop()).toEqual(originalBox)
  await settings(p)
  await dialog(p).getByLabel('Fixed output', { exact: true }).check()
  await num(p, 'output-width', 1280)
  await p.screenshot({ path: '.tmp/crop-settings.png' })
  await dismiss(p)
  await p.screenshot({ path: '.tmp/crop.png' })
  await button(p, 'Apply Crop').click()
  expect(await exported(p)).toMatchObject({ w: 1280, h: 720, center: 255 })
  await p.keyboard.press('Control+z')
  expect(await info(p)).toMatchObject({ w: 1920, h: 1080, past: 0 })
})
test('G · non-destructive crop, save multiple layers, reload, reveal and redo', async ({
  page: p,
}) => {
  await open(p, 2000, 1500)
  await p.keyboard.press('Control+j')
  await p.keyboard.press('c')
  await settings(p)
  for (const [k, v] of Object.entries({ x: 200, y: 250, width: 1200, height: 800 }))
    await num(p, 'crop-' + k, v)
  await dismiss(p)
  await button(p, 'Apply Crop').click()
  expect(await info(p)).toMatchObject({ w: 1200, h: 800, l: { x: -200, y: -250, width: 2000 } })
  await p.keyboard.press('Control+s')
  const event = p.waitForEvent('download')
  await button(p, 'Download').click()
  const f = await event,
    file = {
      name: f.suggestedFilename(),
      mimeType: 'application/octet-stream',
      buffer: await readFile(await f.path()),
    }
  await button(p, 'File saved').click()
  await p.reload()
  await input(p).setInputFiles(file)
  await expect(p.locator('.layer')).toHaveCount(3)
  await menu(p, 'Image', 'Reveal All')
  await button(p, 'Preview').click()
  await apply(p)
  const result = await info(p)
  expect(result).toMatchObject({ w: 2000, h: 1500, l: { x: 0, y: 0 }, count: 1 })
  await p.keyboard.press('Control+z')
  expect(await info(p)).toMatchObject({ w: 1200, h: 800 })
  await p.keyboard.press('Control+Shift+z')
  expect(await info(p)).toEqual(result)
})
test('D I · texture padding, worker output, resource restoration and cancellation', async ({
  page: p,
}) => {
  await open(p, 1500, 900)
  await menu(p, 'Image', 'Image Size')
  await dialog(p).getByLabel('Preset', { exact: true }).selectOption({ label: '2048 × 2048 px' })
  await dialog(p).getByLabel('Interpolation', { exact: true }).selectOption('lanczos3')
  await apply(p)
  expect(await exported(p)).toMatchObject({ w: 2048, h: 2048, alpha: 0, center: 255 })
  expect((await info(p)).count).toBe(2)
  await p.keyboard.press('Control+z')
  const before = await info(p)
  await menu(p, 'Image', 'Image Size')
  await dialog(p).getByLabel('Preset', { exact: true }).selectOption({ label: '8192 × 8192 px' })
  await dialog(p).getByLabel('Interpolation', { exact: true }).selectOption('lanczos3')
  await button(p, 'Apply').click()
  await dialog(p).getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(dialog(p).getByRole('button', { name: 'Apply', exact: true })).toBeEnabled()
  expect(await info(p)).toEqual(before)
  await p.keyboard.press('Escape')
  await p.keyboard.press('Control+Shift+z')
  expect((await info(p)).w).toBe(2048)
})
test('E F · rectify, straighten, trim, quarter turns and flips', async ({ page: p }) => {
  test.setTimeout(70000)
  await open(p, 410, 260)
  const before = await exported(p)
  await p.keyboard.press('c')
  await button(p, 'Perspective Crop').click()
  await settings(p)
  await num(p, 'crop-0x', 30)
  await num(p, 'crop-1x', 390)
  await dismiss(p)
  await button(p, 'Apply Crop').click()
  const projected = await exported(p)
  expect(projected.w).toBe(385)
  expect(projected.center).toBe(255)
  await p.keyboard.press('Control+z')
  await p.keyboard.press('c')
  await button(p, 'Straighten').click()
  const b = (await p.locator('.crop-outline').boundingBox())!
  await p.mouse.move(b.x + 100, b.y + 100)
  await p.mouse.down()
  await p.mouse.move(b.x + 300, b.y + 120, { steps: 5 })
  await p.mouse.up()
  await expect(p.locator('.crop-surface output')).toContainText('5.71')
  await button(p, 'Apply Crop').click()
  expect((await info(p)).w).toBeLessThan(410)
  await p.keyboard.press('Control+z')
  await menu(p, 'Image', 'Trim')
  await button(p, 'Preview').click()
  await apply(p)
  expect(await info(p)).toMatchObject({ w: 402, h: 252 })
  await p.keyboard.press('Control+z')
  for (let i = 0; i < 6; i++) {
    await menu(p, 'Image', 'Image Rotation')
    if (i > 3) await dialog(p).getByRole('button', { name: 'Flip Horizontal' }).click()
    await apply(p)
  }
  expect(await exported(p)).toEqual(before)
})
test('J · ten mixed sources and corrupt file, ZIP outputs, dimensions and failure isolation', async ({
  page: p,
}) => {
  test.setTimeout(90000)
  const files = []
  for (let i = 0; i < 10; i++)
    files.push(await fixture(p, 600 + i * 70, 300 + i * 31, ['png', 'jpeg', 'webp'][i % 3]))
  const originals = files.map((f) => Buffer.from(f.buffer))
  files.splice(3, 0, { name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('broken') })
  await menu(p, 'File', 'Batch Resize')
  await dialog(p).locator('input[type=file]').setInputFiles(files)
  const start = Date.now()
  await button(p, 'Start').click()
  await expect(p.locator('.batch-job').filter({ hasText: 'Complete' })).toHaveCount(10, {
    timeout: 55000,
  })
  console.log('BATCH_MS', Date.now() - start)
  await expect(p.locator('.batch-job').filter({ hasText: 'Failed' })).toHaveCount(1)
  const event = p.waitForEvent('download')
  await button(p, 'Download ZIP').click()
  const results = Object.values(unzipSync(await readFile(await (await event).path())))
  expect(results).toHaveLength(10)
  for (const [i, bytes] of results.entries()) {
    const data = Buffer.from(bytes),
      w = data.readUInt32BE(16),
      h = data.readUInt32BE(20)
    expect(w).toBe(1024)
    expect(h).toBeLessThanOrEqual(1024)
    expect(h).toBe(Math.round((1024 * (300 + i * 31)) / (600 + i * 70)))
  }
  expect(
    files.filter((f) => f.name !== 'bad.png').every((f, i) => originals[i]!.equals(f.buffer)),
  ).toBe(true)
})

test('PNG density, JPEG JFIF, non-destructive cancellation and extension colors', async ({
  page: p,
}) => {
  await open(p, 128, 84)
  const before = await info(p)
  await p.keyboard.press('c')
  await p.keyboard.press('o')
  await p.keyboard.press('Shift+o')
  await p.keyboard.press('Shift+ArrowRight')
  await p.keyboard.press('Escape')
  expect(await info(p)).toEqual(before)
  await p.keyboard.press('Control+Alt+c')
  await num(p, 'Width', 160)
  await num(p, 'Height', 116)
  await dialog(p).getByLabel('Extension color').selectOption('black')
  await apply(p)
  const checks = await p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { current, useWorkspace } = await load('/src/stores/workspace.ts')
    const { exportImage } = await load('/src/engines/file/images.ts')
    const t = current(useWorkspace.getState())
    const doc = { ...t.doc, resolution: 300 }
    const png = await exportImage(doc, 'png', 1),
      jpeg = await exportImage(doc, 'jpeg', 1)
    const pixels = await createImageBitmap(png)
    const c = document.createElement('canvas')
    c.width = 160
    c.height = 116
    const g = c.getContext('2d')!
    g.drawImage(pixels, 0, 0)
    pixels.close()
    const data = new Uint8Array(await png.arrayBuffer())
    const mark = data.findIndex(
      (b, i) => b === 112 && data[i + 1] === 72 && data[i + 2] === 89 && data[i + 3] === 115,
    )
    const jfif = new DataView(await jpeg.arrayBuffer())
    const jpg = await createImageBitmap(jpeg)
    const width = jpg.width
    jpg.close()
    return [
      g.getImageData(1, 1, 1, 1).data[3],
      g.getImageData(17, 17, 1, 1).data[3],
      new DataView(data.buffer).getUint32(mark + 4),
      jfif.getUint8(13),
      jfif.getUint16(14),
      jfif.getUint16(16),
      width,
    ]
  })
  expect(checks).toEqual([255, 0, 11811, 1, 300, 300, 160])
})

test('Recovery stores committed crop, projected layer and PPI but ignores a pending frame', async ({
  page: p,
}) => {
  await p.clock.install()
  await p.reload()
  await open(p, 660, 440)
  await menu(p, 'Image', 'Image Size')
  await dialog(p).getByLabel('Resample', { exact: true }).uncheck()
  await num(p, 'Resolution', 300)
  await apply(p)
  await p.keyboard.press('c')
  await button(p, 'Perspective Crop').click()
  await settings(p)
  await num(p, 'crop-0x', 40)
  await dismiss(p)
  await button(p, 'Apply Crop').click()
  const result = await info(p)
  expect(result.l.projection).toBeTruthy()
  await p.keyboard.press('c')
  await p.locator('.options select').first().selectOption('1:1')
  await p.clock.fastForward(61000)
  await expect
    .poll(() =>
      p.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((r) => {
          const q = indexedDB.open('bara-canvas')
          q.onsuccess = () => r(q.result)
        })
        const count = db.transaction('recovery').objectStore('recovery').count()
        return new Promise<number>((r) => {
          count.onsuccess = () => {
            db.close()
            r(count.result)
          }
        })
      }),
    )
    .toBe(1)
  await p.reload()
  await button(p, 'Recover All').click()
  await expect(p.locator('.status')).toContainText('Recovered')
  const restored = await info(p)
  expect(restored.w).toBe(result.w)
  expect(restored.h).toBe(result.h)
  expect(restored.ppi).toBe(300)
  expect(restored.l.projection).toEqual(result.l.projection)
  expect(restored.l.transform).toEqual(result.l.transform)
  expect(restored.past).toBe(0)
})
test('Custom preset and relative canvas, invalid size stays uncommitted', async ({ page: p }) => {
  await open(p, 320, 240)
  await menu(p, 'Image', 'Image Size')
  await num(p, 'Width', 0)
  await expect(button(p, 'Apply')).toBeDisabled()
  await num(p, 'Width', 144)
  await dialog(p).locator('summary').click()
  await dialog(p).getByLabel('Preset name').fill('Portrait test')
  await button(p, 'Save preset').click()
  await button(p, 'Cancel').click()
  await menu(p, 'Image', 'Image Size')
  await dialog(p).getByLabel('Preset', { exact: true }).selectOption({ label: 'Portrait test' })
  await expect(dialog(p)).toContainText('144 × 108')
  await apply(p)
  await p.keyboard.press('Control+Alt+c')
  await dialog(p).getByLabel('Relative size').check()
  await num(p, 'Width', -20)
  await num(p, 'Height', 38)
  await apply(p)
  expect(await info(p)).toMatchObject({ w: 124, h: 146 })
})
