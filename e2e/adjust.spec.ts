import { test, expect, type Page } from '@playwright/test'
import { fixture, button, menu } from './helpers'
async function open(p: Page) {
  await p.setViewportSize({ width: 1280, height: 720 })
  await p.goto('/')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.layer')).toHaveCount(2)
}
async function add(p: Page, name: string) {
  await menu(p, 'Layer', 'New Adjustment Layer')
  await p.getByRole('menuitem').filter({ hasText: name }).first().click()
  await expect(p.locator('.aj header')).toContainText(name, { timeout: 4500 })
}
const state = (p: Page) =>
  p.evaluate(async () => {
    const path = '/src/stores/workspace.ts'
    const { current, useWorkspace } = await import(path)
    const t = current(useWorkspace.getState())
    return { id: t.stateId, value: t.doc.layers.at(-1).adjustment, count: t.doc.layers.length }
  })
test('Adjustments · drag, escape, undo, compare and save a user preset', async ({ page: p }) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await open(p)
  await add(p, 'Exposure')
  const a = await state(p)
  const range = p.getByRole('slider', { name: 'Exposure', exact: true })
  await range.scrollIntoViewIfNeeded()
  const b = (await range.boundingBox())!
  await p.mouse.move(b.x + b.width / 2, b.y + 6)
  await p.mouse.down()
  await p.mouse.move(b.x + b.width * 0.65, b.y + 6, { steps: 8 })
  await p.mouse.up()
  const changed = await state(p)
  expect(changed.value.ev).toBeGreaterThan(1)
  await p.locator('.aj header').click()
  await p.keyboard.press('Control+z')
  expect(await state(p)).toEqual(a)
  await p.keyboard.press('Control+y')
  await expect.poll(() => state(p)).toEqual(changed)
  const number = p.getByRole('spinbutton', { name: 'Exposure', exact: true })
  await number.fill('3')
  await p.keyboard.press('Escape')
  expect(await state(p)).toEqual(changed)
  await p.locator('.aj select[aria-label=Preview]').selectOption('ajVertical')
  await expect(p.locator('.aj-v')).toBeVisible()
  expect(await state(p)).toEqual(changed)
  await p
    .getByText(/My presets ·/)
    .first()
    .click()
  await p.getByPlaceholder('Preset name').fill('Bright')
  await button(p, 'Save preset').click()
  expect(await p.evaluate(() => localStorage.getItem('bara.adjustments.1'))).toContain('Bright')
  await button(p, 'Reset Adjustment').click()
  expect((await state(p)).value.ev).toBe(0)
  await p.locator('.aj-row').getByText('Apply', { exact: true }).first().click()
  expect((await state(p)).value.ev).toBe(changed.value.ev)
  expect(errors).toEqual([])
})
test('Adjustments panel · curve point and preset group', async ({ page: p }) => {
  await open(p)
  await menu(p, 'Window', 'Adjustments')
  await p.locator('.aj-grid').getByText('Curves', { exact: true }).first().click()
  const plot = p.locator('.aj-graph')
  await plot.scrollIntoViewIfNeeded()
  const b = (await plot.boundingBox())!
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await p.mouse.down()
  await p.mouse.move(b.x + b.width / 2, b.y + b.height * 0.32, { steps: 6 })
  await p.mouse.up()
  const a = await state(p)
  expect(a.value.channels[0][1].y).toBeGreaterThan(150)
  await p.locator('.aj header').click()
  await p.keyboard.press('Control+z')
  expect((await state(p)).value.channels[0]).toHaveLength(2)
  const props = p.locator('.aj').filter({ has: p.locator('header') })
  await props.getByLabel('Presets', { exact: true }).selectOption('29')
  await props.getByText('Apply', { exact: true }).click()
  await expect.poll(async () => (await state(p)).count).toBe(7)
})
