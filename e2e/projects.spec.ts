import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { unzipSync, strFromU8, zipSync } from 'fflate'
import { button, menu, fixture } from './helpers'

const input = (p: Page) => p.locator('input[type=file]').first()
async function create(p: Page) {
  await menu(p, 'File', 'New Document')
  await button(p, 'Create').click()
}
async function rename(p: Page, name: string) {
  await button(p, 'Rename Layer').click()
  const dialog = p.getByRole('dialog')
  await dialog.getByRole('textbox').fill(name)
  await dialog.getByRole('button', { name: 'Rename Layer' }).click()
}
async function download(p: Page) {
  const event = p.waitForEvent('download')
  await button(p, 'Download').click()
  const file = await event
  const buffer = await readFile(await file.path())
  await button(p, 'File saved').click()
  await expect(p.locator('.file-progress')).toHaveCount(0)
  return { name: file.suggestedFilename(), mimeType: 'application/octet-stream', buffer }
}
async function sample(p: Page) {
  await expect(p.locator('.stage canvas')).toBeVisible()
  await button(p, 'Actual Size').click()
  return p.locator('.stage canvas').evaluate(async (c: HTMLCanvasElement) => {
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
    const ctx = c.getContext('2d')!
    return Array.from(
      ctx.getImageData(Math.floor(c.width / 2) - 24, Math.floor(c.height / 2) - 16, 48, 32).data,
    )
  })
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true }),
  )
  await page.goto('/')
})
test('A + C · open inserted pixels, save, round-trip, duplicate and isolate edits', async ({
  page,
}) => {
  await button(page, 'New Document').click()
  await page.getByLabel('Width').fill('48')
  await page.getByLabel('Height').fill('32')
  await button(page, 'Create').click()
  await page
    .locator('input[type=file]')
    .last()
    .setInputFiles(await fixture(page))
  await expect(page.locator('.layer')).toHaveCount(2)
  await rename(page, 'Crimson')
  await page.locator('.layer').last().getByRole('button', { name: 'Hide Layer' }).click()
  const before = await sample(page)
  expect(before[0]).toBe(255)
  await page.keyboard.press('Control+s')
  const file = await download(page)
  expect(file.name).toMatch(/\.bcanvas$/)
  const contents = unzipSync(file.buffer)
  expect(JSON.parse(strFromU8(contents['manifest.json']!))).toMatchObject({
    assetCount: 1,
    formatVersion: '1.0.0',
  })
  expect(contents['preview.png']!.length).toBeGreaterThan(50)
  await expect(page.locator('.status')).toContainText('Saved')
  await page.keyboard.press('Control+z')
  await expect(page.locator('.status')).toContainText('Unsaved changes')
  await page.keyboard.press('Control+Shift+z')
  await expect(page.locator('.status')).toContainText('Saved')
  await menu(page, 'File', 'Close')
  await expect(page.locator('.record')).toHaveCount(1)
  await page.locator('main').evaluate((el, data) => {
    const dt = new DataTransfer()
    dt.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], 'sample.bcanvas'))
    el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }))
  }, file.buffer.toString('base64'))
  await expect(page.locator('.layer').first()).toContainText('Crimson')
  await expect(page.locator('.layer').last().getByLabel('Show Layer')).toBeVisible()
  await expect(page.locator('.status')).toContainText('48 × 32')
  expect(await sample(page)).toEqual(before)
  const rgba = await page.evaluate(async () => {
    const load = (path: string) => import(path)
    const { current, useWorkspace } = await load('/src/stores/workspace.ts')
    const { exportImage } = await load('/src/engines/file/images.ts')
    const out = await exportImage(current(useWorkspace.getState()).doc, 'png', 1)
    const bitmap = await createImageBitmap(out)
    const ctx = new OffscreenCanvas(48, 32).getContext('2d')!
    ctx.drawImage(bitmap, 0, 0)
    bitmap.close()
    return [...ctx.getImageData(8, 8, 1, 1).data, ...ctx.getImageData(32, 8, 1, 1).data]
  })
  expect(rgba).toEqual([255, 0, 0, 255, 0, 0, 0, 0])
  await menu(page, 'File', 'Duplicate Document')
  await rename(page, 'Copy layer')
  await button(page, 'Hide Layer').click()
  await page.locator('.tabs span').first().click()
  await expect(page.locator('.layer').first()).toContainText('Crimson')
  expect(await sample(page)).toEqual(before)
  await menu(page, 'File', 'Document Information')
  await expect(page.getByRole('dialog')).toContainText('1.0.0')
  await page.keyboard.press('Escape')
  await menu(page, 'File', 'Close All')
  await button(page, "Don't Save").click()
  page.once('dialog', (d) => void d.accept())
  await button(page, 'Remove from list').click()
  await expect(page.locator('.record')).toHaveCount(0)
})
test('B · IndexedDB auto save and recovery after refresh', async ({ page }) => {
  await page.clock.install()
  await page.reload()
  await input(page).setInputFiles(await fixture(page))
  await rename(page, 'Restored layer')
  await page.clock.fastForward(61000)
  await expect
    .poll(() =>
      page.evaluate(async () => {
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
  await expect(page.locator('.status')).toContainText('Unsaved changes')
  await page.reload()
  await expect(page.getByRole('dialog')).toContainText('Recovery Center')
  await button(page, 'Recover All').click()
  await expect(page.locator('.status')).toContainText('Recovered')
  await expect(page.locator('.layer').first()).toContainText('Restored layer')
  await expect(page.locator('.tabs')).toContainText('Recovered')
})
test('D · bad project isolated during multiple open', async ({ page }) => {
  await create(page)
  await input(page).setInputFiles([
    { name: 'fake.bcanvas', mimeType: 'application/octet-stream', buffer: Buffer.from('bad') },
    await fixture(page),
  ])
  await expect(page.getByRole('alert')).toContainText('Invalid')
  await expect(page.locator('.tabs>div')).toHaveCount(2)
  await rename(page, 'Intact')
  await expect(page.locator('.layer').first()).toContainText('Intact')
})
test('E · save all and close all', async ({ page }) => {
  await create(page)
  await create(page)
  await menu(page, 'File', 'Save All')
  await download(page)
  await download(page)
  await expect(page.getByRole('alert')).toContainText('Saved')
  await menu(page, 'File', 'Close All')
  await expect(page.locator('.record')).toHaveCount(2)
  await page.getByLabel('Sort by').selectOption('name')
  await expect(page.locator('.record').first()).toContainText('Untitled-1')
  page.once('dialog', (d) => void d.accept())
  await button(page, 'Clear Recent Projects').click()
  await expect(page.locator('.record')).toHaveCount(0)
})
test('F · close interrupted by cancelled Save As retains edits', async ({ page }) => {
  await create(page)
  await menu(page, 'File', 'Close')
  await button(page, 'Save').click()
  await page.getByRole('dialog').getByRole('textbox').fill('bad:name')
  await expect(button(page, 'Download')).toBeDisabled()
  await button(page, 'Cancel').click()
  await expect(page.locator('.tabs i')).toBeVisible()
  await expect(page.locator('.stage canvas')).toBeVisible()
})
test('native picker adapter handles cancellation, failure, success and later edits', async ({
  page,
}) => {
  await create(page)
  await page.evaluate(() =>
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: async () => {
        throw new DOMException('Cancelled', 'AbortError')
      },
    }),
  )
  await page.keyboard.press('Control+Shift+s')
  await expect(page.locator('.tabs i')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.evaluate(() =>
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: async () => ({
        name: 'sample.bcanvas',
        createWritable: async () => {
          throw new Error('write')
        },
      }),
    }),
  )
  await page.keyboard.press('Control+Shift+s')
  await expect(page.locator('.status')).toContainText('Save failed')
  await expect(page.locator('.tabs i')).toBeVisible()
  await page.evaluate(() =>
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: async () => ({
        name: 'sample.bcanvas',
        createWritable: async () => ({
          write: async () => new Promise((r) => setTimeout(r, 600)),
          close: async () => {},
        }),
      }),
    }),
  )
  await page.keyboard.press('Control+Shift+s')
  await expect(page.locator('.file-progress')).toContainText('Writing file')
  await button(page, 'Hide Layer').click()
  await expect(page.locator('.file-progress')).toHaveCount(0)
  await expect(page.locator('.tabs i')).toBeVisible()
  await page.keyboard.press('Control+z')
  await expect(page.locator('.status')).toContainText('Saved')
  page.once('dialog', (d) => void d.accept())
  await page.keyboard.press('Control+s')
  await expect(page.locator('.status')).toContainText('Saving')
  await expect(page.locator('.status')).toContainText('Saved')
})
test('a manipulated project cannot replace the active tab', async ({ page }) => {
  await create(page)
  await page.keyboard.press('Control+s')
  const file = await download(page)
  const zip = unzipSync(file.buffer)
  const data = JSON.parse(strFromU8(zip['document.json']!))
  data.resolution = 123
  zip['document.json'] = new TextEncoder().encode(JSON.stringify(data))
  await input(page).setInputFiles({ ...file, buffer: Buffer.from(zipSync(zip)) })
  await expect(page.getByRole('alert')).toContainText('integrity check failed')
  await expect(page.locator('.tabs>div')).toHaveCount(1)
  await button(page, 'Hide Layer').click()
  await expect(page.locator('.status')).toContainText('Unsaved changes')
})
test('Korean settings, interval and recent limit persist', async ({ page }) => {
  await button(page, 'Preferences').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox', { name: 'Language' }).selectOption('ko')
  await dialog.getByLabel('자동 저장 간격').selectOption('30')
  await dialog.getByLabel('최근 프로젝트 수').selectOption('5')
  await page.reload()
  await button(page, '환경 설정').click()
  await expect(dialog.getByLabel('자동 저장 간격')).toHaveValue('30')
  await expect(dialog.getByLabel('최근 프로젝트 수')).toHaveValue('5')
  await expect(dialog).toContainText('무결성')
  await page.keyboard.press('Escape')
  await button(page, '파일').click()
  await expect(page.getByRole('menu')).toContainText('다른 이름으로 저장')
})
