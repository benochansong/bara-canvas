import { test, expect, type Page } from '@playwright/test'
import { button } from './helpers'
async function start(page: Page, white = false) {
  await page.goto('/')
  await button(page, 'File').waitFor()
  await page.evaluate(async (white) => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState()
    const c = document.createElement('canvas')
    c.width = c.height = 32
    const g = c.getContext('2d')!
    if (white) {
      g.fillStyle = 'white'
      g.fillRect(0, 0, 32, 32)
      g.fillStyle = '#326090'
      g.fillRect(9, 9, 14, 14)
      g.fillStyle = 'white'
      g.fillRect(12, 12, 8, 8)
    }
    const id = (await load('services/resources')).resources.add(await createImageBitmap(c))
    w.add(
      (await load('core/document/model')).createDocument(
        { name: 'Tile', width: 32, height: 32, background: 'transparent' },
        id,
      ),
    )
    w.zoom(16)
  }, white)
  const box = (await page.locator('.stage').boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}
async function pixel(page: Page, x = 16, y = 16) {
  return page.evaluate(
    async ({ x, y }) => {
      const load = (s: string) => import('/src/' + s + '.ts')
      const t = (await load('services/selection')).getTab()
      const g = (await load('engines/file/output')).render(t.doc)
      return Array.from(g.getImageData(x, y, 1, 1).data)
    },
    { x, y },
  )
}
test('Pixel artist · groups, independent sizes, 1600%, auto erase, actual tip, restore mask and language', async ({
  page,
}) => {
  test.setTimeout(90000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const { x, y } = await start(page)
  await page.keyboard.press('Shift+b')
  const options = page.locator('.dr-options')
  await expect(options).toContainText('Pencil Tool')
  await page.mouse.move(x + 7, y + 7)
  await expect(page.locator('.br-cursor')).toHaveCSS('width', '16px')
  const r = (await page.locator('.br-cursor').boundingBox())!
  expect(Math.abs(r.x - x)).toBeLessThan(1)
  await page.mouse.click(x + 7, y + 7)
  expect(await pixel(page)).toEqual([0, 0, 0, 255])
  expect((await pixel(page, 17))[3]).toBe(0)
  await options.getByLabel('Auto Erase').check()
  await page.mouse.click(x + 7, y + 7)
  expect(await pixel(page)).toEqual([255, 255, 255, 255])
  await page.keyboard.press('Control+z')
  await page.keyboard.press('e')
  await expect(options).toContainText('Eraser Tool')
  await expect(options.getByLabel('Size', { exact: true })).toHaveValue('50')
  await options.getByLabel('Erase Target').selectOption('drCreate')
  await page.mouse.click(x + 7, y + 7)
  await expect(page.locator('.sm-thumb.br-target')).toHaveCount(1)
  expect((await pixel(page))[3]).toBe(0)
  await page.keyboard.press('Control+z')
  await expect(page.locator('.sm-thumb')).toHaveCount(0)
  expect((await pixel(page))[3]).toBe(255)
  await page.keyboard.press('Control+y')
  await options.getByLabel('Restore Mask').check()
  await page.mouse.click(x + 7, y + 7)
  expect((await pixel(page))[3]).toBe(255)
  await page.keyboard.press('b')
  await expect(options.getByLabel('Size', { exact: true })).toHaveValue('1')
  await page.keyboard.press('Shift+b')
  await expect(page.locator('.br-options')).toContainText('Brush Tool')
  await page.keyboard.press('e')
  await page.keyboard.press('Shift+e')
  await expect(options).toContainText('Background Eraser Tool')
  await page.keyboard.press('Shift+e')
  await expect(options).toContainText('Magic Eraser Tool')
  await page
    .locator('.toolbar')
    .getByRole('button', { name: 'Magic Eraser Tool', exact: true })
    .click({ button: 'right' })
  await page.locator('.dr-flyout').getByText('Eraser Tool', { exact: true }).click()
  await button(page, 'Brush Settings').click()
  const panel = page.locator('.dr-panel')
  await panel.getByLabel('Brush Presets').selectOption('drPixel')
  await panel.getByLabel('Preset Name').fill('ink')
  await panel.getByText('Save Preset', { exact: true }).click()
  await panel.getByLabel('Preset Name').fill('tile')
  await panel.getByText('Rename Preset', { exact: true }).click()
  await expect(panel.getByLabel('Brush Presets').locator('option:checked')).toHaveText('tile')
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1920, 1080],
    [2560, 1440],
  ] as const) {
    await page.setViewportSize({ width, height })
    for (const lang of ['ko', 'en']) {
      await page.evaluate(async (lang) => {
        const s = 'i18n'
        ;(await import('/src/' + s + '/index.ts')).setLanguage(lang)
      }, lang)
      await expect(options).toContainText(lang === 'ko' ? '지우개 도구' : 'Eraser Tool')
      expect(await panel.evaluate((v) => v.scrollWidth - v.clientWidth)).toBeLessThanOrEqual(1)
      if (process.env.BARA_SAMPLES && width === 1280)
        await page.screenshot({ path: '.tmp/32' + lang + '.png' })
    }
  }
  expect(errors).toEqual([])
})
test('Magic Eraser connected white, Escape, background cleanup and pixel grid menu', async ({
  page,
}) => {
  const { x, y } = await start(page, true)
  await button(page, 'View').click()
  await page
    .locator('[data-section]')
    .filter({ hasText: /^Show\s+›/ })
    .click()
  await page
    .getByRole('menuitem')
    .filter({ hasText: /^Pixel Grid$/ })
    .click()
  await page.keyboard.press('e')
  await page.keyboard.press('Shift+e')
  await page.keyboard.press('Shift+e')
  const options = page.locator('.dr-options')
  await expect(options).toContainText('Magic Eraser Tool')
  await page.mouse.click(x - 175, y)
  await expect.poll(async () => (await pixel(page, 5))[3]).toBe(0)
  expect(await pixel(page)).toEqual([255, 255, 255, 255])
  expect(await pixel(page, 10)).toEqual([50, 96, 144, 255])
  await page.keyboard.press('Control+z')
  await options.getByLabel('Contiguous').uncheck()
  await page.mouse.click(x - 175, y)
  await expect.poll(async () => (await pixel(page))[3]).toBe(0)
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Shift+e')
  await page.keyboard.press('Shift+e')
  await expect(options).toContainText('Background Eraser Tool')
  await options.getByLabel('Protect Foreground Color').check()
  await page.mouse.move(x - 175, y)
  await page.mouse.down()
  await page.keyboard.press('Escape')
  await page.mouse.up()
  expect((await pixel(page, 5))[3]).toBe(255)
  await page.mouse.click(x - 175, y)
  await expect.poll(async () => (await pixel(page, 5))[3]).toBe(0)
  expect((await pixel(page))[3]).toBe(255)
})
test('Synthetic pen eraser end hands control back and six zoom levels map to the same cell', async ({
  page,
}) => {
  const { x, y } = await start(page)
  await page.keyboard.press('Shift+b')
  const stage = page.locator('.stage > canvas').first()
  for (const zoom of [1, 2, 4, 8, 16, 32]) {
    await page.evaluate(async (zoom) => {
      const s = 'workspace'
      ;(await import('/src/stores/' + s + '.ts')).useWorkspace.getState().zoom(zoom)
    }, zoom)
    await page.mouse.click(x + zoom / 2, y + zoom / 2)
    expect((await pixel(page))[3]).toBe(255)
    for (const name of ['pointerdown', 'pointerup'])
      await stage.dispatchEvent(name, {
        pointerId: 11,
        pointerType: 'pen',
        clientX: x + zoom / 2,
        clientY: y + zoom / 2,
        button: 5,
        buttons: name === 'pointerdown' ? 32 : 0,
        pressure: 0.7,
      })
    await expect.poll(async () => (await pixel(page))[3]).toBe(0)
    await expect(page.locator('.dr-options')).toContainText('Pencil Tool')
  }
})
