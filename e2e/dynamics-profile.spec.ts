import { test, expect } from '@playwright/test'
import { menu } from './helpers'
test('Profiles · export, invalid file, independent import, rename, reset and reload', async ({
  page,
  browser,
}) => {
  test.setTimeout(90000)
  await page.goto('/')
  await menu(page, 'Window', 'Brush Dynamics')
  const panel = page.locator('.dy-panel')
  const button = (name: string) => panel.getByRole('button', { name, exact: true })
  await button('Tablet').click()
  await panel.locator('select[aria-label="Pressure Curve"]').selectOption('veryFirm')
  await panel.locator('summary').filter({ hasText: 'Pressure Profile' }).click()
  await panel.getByLabel('Profile name').fill('Drawing A')
  await button('Rename').click()
  const saving = page.waitForEvent('download')
  await button('Export').click()
  const path = await (await saving).path()
  await button('Duplicate').click()
  await panel.locator('details').getByRole('button', { name: 'Reset', exact: true }).click()
  await expect(panel.locator('select[aria-label="Pressure Curve"]')).toHaveValue('linear')
  await button('Delete').click()
  await expect(panel.locator('select[aria-label="Pressure Curve"]')).toHaveValue('veryFirm')
  const other = await browser.newPage()
  try {
    await other.goto(page.url())
    await menu(other, 'Window', 'Brush Dynamics')
    const ui = other.locator('.dy-panel')
    await ui.locator('summary').filter({ hasText: 'Pressure Profile' }).click()
    const file = ui.locator('input[type=file]')
    await file.setInputFiles({
      name: 'broken.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"version":5}'),
    })
    await expect(ui.getByRole('alert')).toBeVisible()
    await expect(ui.locator('.dy-row select').first().locator('option')).toHaveCount(1)
    await file.setInputFiles(path)
    await expect(ui.locator('.dy-row select').first().locator('option')).toHaveCount(2)
    await ui.getByRole('button', { name: 'Set Default' }).click()
    await other.reload()
    await menu(other, 'Window', 'Brush Dynamics')
    await ui.locator('nav').getByText('Tablet', { exact: true }).click()
    await expect(ui.locator('select[aria-label="Pressure Curve"]')).toHaveValue('veryFirm')
    await expect(ui.locator('.dy-row select').first().locator('option:checked')).toHaveText(
      '★ Drawing A',
    )
  } finally {
    await other.close()
  }
})
