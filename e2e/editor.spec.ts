import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

export const button = (p: Page, name: string) =>
  p.getByRole('button', { name, exact: true }).first()
export async function menu(p: Page, name: string, action: string) {
  await button(p, name).click()
  await p.getByRole('menuitem').filter({ hasText: action }).first().click()
}
export async function fixture(p: Page, format = 'png') {
  const encoded = await p.evaluate((format) => {
    const c = document.createElement('canvas')
    c.width = 48
    c.height = 32
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#ff0000'
    ctx.fillRect(0, 0, 24, 32)
    return c.toDataURL('image/' + format).split(',')[1]!
  }, format)
  return {
    name: 'spot.' + format,
    mimeType: 'image/' + format,
    buffer: Buffer.from(encoded, 'base64'),
  }
}
async function exported(page: Page, format: string) {
  await menu(page, 'File', 'Export Image')
  await page.getByRole('combobox', { name: 'Format' }).selectOption(format)
  const event = page.waitForEvent('download')
  await button(page, 'Export Image').click()
  const data = await readFile(await (await event).path())
  return page.evaluate(
    async (url) => {
      const img = new Image()
      img.src = url
      await img.decode()
      const ctx = document.createElement('canvas').getContext('2d')!
      ctx.drawImage(img, 0, 0)
      return [img.width, img.height, ...ctx.getImageData(40, 10, 1, 1).data]
    },
    'data:image/' + format + ';base64,' + data.toString('base64'),
  )
}
test.beforeEach(async ({ page }) => {
  await page.goto('/')
})
test('create, validate, navigate, switch tabs, undo and change language', async ({ page }) => {
  await page.getByRole('button', { name: /^Square/ }).click()
  const width = page.getByLabel('Width')
  await expect(width).toHaveValue('1080')
  await width.fill('8193')
  await expect(button(page, 'Create')).toBeDisabled()
  await width.fill('400')
  await button(page, 'Create').click()
  await expect(page.locator('.status')).toContainText('400 × 1080')
  await button(page, 'Actual Size').click()
  await page.keyboard.press('z')
  const stage = page.locator('.stage canvas')
  await stage.click()
  await expect(page.locator('.percent')).toHaveValue('125%')
  await page.mouse.wheel(0, -100)
  await expect(page.locator('.percent')).not.toHaveValue('125%')
  const zoom = await page.locator('.percent').inputValue()
  await page.keyboard.down('Space')
  await page.mouse.move(500, 350)
  await page.mouse.down()
  await page.mouse.move(550, 360)
  await page.mouse.up()
  await page.keyboard.up('Space')
  await menu(page, 'File', 'New Document')
  await button(page, 'Create').click()
  await page.locator('.tabs span').first().click()
  await expect(page.locator('.percent')).toHaveValue(zoom)
  await button(page, 'Rename Layer').click()
  await page.getByRole('dialog').getByRole('textbox').fill('Zone H')
  await page.getByRole('dialog').getByRole('button', { name: 'Rename Layer' }).click()
  await button(page, 'Hide Layer').click()
  await page.keyboard.press('Control+z')
  await expect(button(page, 'Hide Layer')).toBeVisible()
  await page.keyboard.press('Control+Shift+z')
  await expect(button(page, 'Show Layer')).toBeVisible()
  await page.locator('.language select').selectOption('ko')
  await expect(button(page, '파일')).toBeVisible()
  await page.reload()
  await expect(button(page, '새 문서')).toBeVisible()
})
for (const format of ['png', 'jpeg', 'webp']) {
  test('decode ' + format + ' and composite the stage', async ({ page }) => {
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles(await fixture(page, format))
    await expect(page.locator('.layer')).toHaveCount(2)
    const red = () =>
      page.locator('.stage canvas').evaluate((c: HTMLCanvasElement) => {
        const ctx = c.getContext('2d')!
        return ctx.getImageData(c.width / 2 - 38, c.height / 2, 1, 1).data[1]!
      })
    await expect.poll(red).toBeLessThan(15)
    await button(page, 'Hide Layer').click()
    await expect.poll(red).toBeGreaterThan(150)
    await button(page, 'Show Layer').click()
    if (format === 'png') {
      await button(page, 'Actual Size').click()
      await page.mouse.move(400, 300)
      await page.mouse.down()
      await page.mouse.move(480, 320)
      await page.mouse.up()
      expect(await exported(page, 'png')).toEqual([48, 32, 0, 0, 0, 0])
      expect(await exported(page, 'jpeg')).toEqual([48, 32, 255, 255, 255, 255])
    }
  })
}
test('rejects damaged and unsupported input without losing the open document', async ({ page }) => {
  const input = page.locator('input[type=file]').first()
  await input.setInputFiles([
    await fixture(page),
    { name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('invalid') },
    { name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from('oops') },
  ])
  await expect(page.getByRole('alert')).toContainText('bad.png')
  await expect(page.getByRole('alert')).toContainText('Unsupported')
  await expect(page.locator('.stage canvas')).toBeVisible()
})
