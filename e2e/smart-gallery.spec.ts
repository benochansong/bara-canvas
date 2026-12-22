import { test, expect, type Page } from '@playwright/test'
import { button, fixture, menu } from './helpers'
async function open(p: Page) {
  await p.goto('/')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.layer')).toHaveCount(2)
  await menu(p, 'Filter', 'Filter Gallery')
  await expect(p.locator('.sf-gallery')).toBeVisible()
}
const state = (p: Page) =>
  p.evaluate(async () => {
    const path = '/src/stores/workspace.ts'
    const { current, useWorkspace } = await import(path)
    const t = current(useWorkspace.getState())
    return { id: t.stateId, stack: t.doc.layers.at(-1).filterStack }
  })
test('Filter Gallery · cancel, filter mask, preset, order, apply, undo, properties', async ({
  page: p,
}) => {
  test.setTimeout(100000)
  const faults: string[] = []
  p.on('pageerror', (e) => faults.push(e.message))
  p.setDefaultTimeout(7000)
  await open(p)
  const sheet = p.locator('.sf-gallery')
  const baseline = await state(p)
  await button(p, 'Gaussian Blur').click()
  const radius = sheet.getByRole('spinbutton', { name: 'Radius', exact: true })
  await radius.fill('8.5')
  await radius.press('Enter')
  await expect(radius).toHaveValue('8.5')
  await sheet.getByRole('button', { name: 'Cancel', exact: true }).click()
  expect(await state(p)).toEqual(baseline)
  await menu(p, 'Filter', 'Filter Gallery')
  await button(p, 'Motion Blur').click()
  await button(p, 'Drag on preview').click()
  const box = (await sheet.locator('.sf-paper').boundingBox())!
  await p.mouse.move(box.x + box.width / 4, box.y + box.height / 2)
  await p.mouse.down()
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 })
  await p.mouse.up()
  await expect(sheet.getByRole('spinbutton', { name: 'Distance' })).toHaveValue('12')
  await button(p, 'Hide all').click()
  await button(p, 'Paint mask').click()
  await sheet.getByRole('spinbutton', { name: 'Gray value' }).fill('200')
  await p.mouse.click(box.x + box.width * 0.35, box.y + box.height * 0.5)
  await button(p, 'Add Noise').click()
  await sheet.getByLabel('Presets', { exact: true }).selectOption('29')
  await sheet.getByTitle('Apply filter preset').click()
  await expect(sheet.locator('.sf-chain button')).toHaveCount(4)
  await sheet.getByRole('button', { name: 'Reorder filter ←' }).click()
  await sheet.getByLabel('Preview', { exact: true }).selectOption('ajHorizontal')
  await expect(sheet.locator('.sf-cut')).toBeVisible()
  await sheet.locator('summary').filter({ hasText: 'My presets' }).click()
  await sheet.getByPlaceholder('Preset name').fill('Night')
  await button(p, 'Save stack').click()
  expect(await p.evaluate(() => localStorage.getItem('bara.sf.presets'))).toContain('Night')
  await sheet.locator('.sf-apply').click()
  await expect(sheet).toHaveCount(0)
  const saved = await state(p)
  expect(saved.stack.filters[0].parameters.distance).toBe(12)
  expect(saved.stack.filters[0].mask.pixels.peak).toBe(200)
  expect(saved.stack.filters).toHaveLength(4)
  await p.keyboard.press('Control+z')
  expect(await state(p)).toEqual(baseline)
  await p.keyboard.press('Control+y')
  expect(await state(p)).toEqual(saved)
  await p.locator('.fx-badge').first().click()
  await expect(p.locator('.sf-item')).toHaveCount(4)
  await p.locator('.sf-item').first().getByTitle('Blending options').click()
  await expect(p.locator('.sf-props h3')).toContainText('Motion Blur')
  const input = p.locator('.sf-props').getByRole('spinbutton', { name: 'Distance' })
  await input.fill('19')
  await input.press('Enter')
  expect((await state(p)).stack.filters[0].parameters.distance).toBe(19)
  expect(faults).toEqual([])
})
test('All 22 filters and bilingual selection · settings and gallery preview', async ({
  page: p,
}) => {
  test.setTimeout(90000)
  await open(p)
  const sheet = p.locator('.sf-gallery'),
    cards = sheet.locator('.sf-cards>div>button:first-child')
  await expect(cards).toHaveCount(22)
  for (let i = 0; i < 22; i++) {
    const card = cards.nth(i)
    await card.click()
    await expect(sheet.locator('h3')).toHaveText((await card.innerText()).trim())
    await expect(sheet.locator('.sf-controls input[type=number]').first()).toBeVisible()
  }
  await p.evaluate(async () => {
    const path = '/src/i18n/index.ts'
    ;(await import(path)).setLanguage('ko')
  })
  await expect(sheet.locator('h3')).toHaveText('광선 가장자리')
  await expect(sheet.locator('.sf-chain button')).toHaveCount(22)
  await expect
    .poll(() =>
      sheet
        .locator('canvas')
        .first()
        .evaluate((e) => (e as HTMLCanvasElement).width),
    )
    .toBe(48)
  await sheet.locator('.sf-apply').click()
  await expect(sheet).toHaveCount(0)
  expect((await state(p)).stack.filters).toHaveLength(22)
})
