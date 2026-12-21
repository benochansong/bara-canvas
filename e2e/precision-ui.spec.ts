import { test, expect, type Page } from '@playwright/test'
import { menu, button, fixture } from './helpers'
import type { Tab } from '../src/stores/workspace'
async function begin(p: Page, width = 1280, height = 720) {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  p.setDefaultTimeout(4500)
  await p.setViewportSize({ width, height })
  await p.goto('/')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.layer')).toHaveCount(2)
  await button(p, 'Fit to Screen').click()
  return errors
}
async function state(page: Page) {
  return page.evaluate(async () => {
    const load = (p: string) => import(p)
    const w = await load('/src/stores/workspace.ts'),
      tab: Tab = w.current(w.useWorkspace.getState())
    return {
      n: tab.past.length,
      precision: tab.doc.precision,
      z: tab.view.zoom,
      ppi: tab.doc.resolution,
    }
  })
}
async function sub(p: Page, name: string, item: string) {
  await menu(p, 'View', name)
  await p.getByRole('menuitem').filter({ hasText: item }).first().click()
}
async function drag(p: Page, x: number, y: number, a: number, b: number) {
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(a, b, { steps: 6 })
  await p.mouse.up()
}
test('Precision · drag, shift, cancel, protected guides, history, center, layout and manager', async ({
  page: p,
}) => {
  test.setTimeout(55000)
  const errors = await begin(p)
  const area = (await p.locator('.stage').boundingBox())!,
    x = area.x + area.width / 2,
    y = area.y + area.height / 2
  await p.keyboard.press('Control+Alt+Shift+r')
  await drag(p, x, area.y + 10, x, y)
  await expect.poll(async () => (await state(p)).precision?.guides.length).toBe(1)
  expect((await state(p)).precision!.guides[0]!.point.y).toBeCloseTo(16, 5)
  await drag(p, x, y, x, y + 44)
  expect((await state(p)).n).toBe(2)
  await p.keyboard.press('Control+z')
  await expect.poll(async () => (await state(p)).n).toBe(1)
  await p.keyboard.press('Control+Shift+z')
  await expect.poll(async () => (await state(p)).n).toBe(2)
  await p.mouse.move(area.x + 8, y)
  await p.mouse.down()
  await p.mouse.move(x + 36, y)
  await p.keyboard.press('Escape')
  await p.mouse.up()
  expect((await state(p)).n).toBe(2)
  await drag(p, area.x + 10, area.y + 8, x, y)
  expect((await state(p)).precision?.origin).toEqual({ x: 24, y: 16 })
  await p.mouse.dblclick(area.x + 10, area.y + 10)
  await expect.poll(async () => (await state(p)).precision?.origin).toEqual({ x: 0, y: 0 })
  const d = p.locator('.prec-form')
  await sub(p, 'Guides', 'New Guide')
  await d.getByLabel('Position').fill('50%')
  await d.getByLabel('Locked').check()
  await d.getByText('Apply', { exact: true }).click()
  expect((await state(p)).precision?.guides[1]!.point.x).toBe(24)
  const n = (await state(p)).n
  await p.keyboard.press('Control+Alt+;')
  await p.keyboard.press('Control+;')
  await p.keyboard.press('Control+;')
  await p.keyboard.press('Control+Alt+;')
  expect((await state(p)).n).toBe(n)
  await sub(p, 'Guides', 'New Guide Layout')
  await d.getByLabel('Layout Presets').selectOption({ label: 'Rule of Thirds' })
  await d.getByText('Apply', { exact: true }).click()
  expect((await state(p)).precision?.guides.length).toBe(6)
  await menu(p, 'Window', 'Guides')
  await expect(p.locator('.pr-list button')).toHaveCount(6)
  await p.locator('.pr-list button').first().click()
  await p.locator('.prec-panel').getByText('Duplicate Guides', { exact: true }).click()
  await expect(p.locator('.pr-list button')).toHaveCount(7)
  await p.screenshot({ path: '.tmp/guides18.png' })
  expect(errors).toEqual([])
})
test('Precision · polar grid, scale, editing a dimension, angle, polygon and Info', async ({
  page: p,
}) => {
  test.setTimeout(55000)
  const errors = await begin(p, 1366, 768),
    d = p.locator('.prec-form')
  await menu(p, 'View', 'Ruler Settings')
  await d.getByLabel('Measurement Unit').selectOption('mm')
  await d.getByRole('button', { name: '300', exact: true }).click()
  await d.getByText('Apply', { exact: true }).click()
  expect((await state(p)).ppi).toBe(300)
  await sub(p, 'Grids', 'Grid Settings')
  await d.getByLabel('Grid Presets').selectOption({ label: 'Jewelry Polar 24' })
  await d.getByLabel('Radial Divisions').fill('36')
  await d.getByText('Apply', { exact: true }).click()
  expect((await state(p)).precision?.grid.rays).toBe(36)
  await button(p, 'Measure Tool').click()
  await p.keyboard.press('Control+Shift+;')
  await p.locator('.prec-options').getByText('Document Scale', { exact: false }).click()
  await d.getByLabel('Drawing Scale', { exact: false }).last().selectOption('1:100')
  await d.getByText('Apply', { exact: true }).click()
  const area = (await p.locator('.stage').boundingBox())!,
    x = area.x + area.width / 2,
    y = area.y + area.height / 2
  await drag(p, x - 120, y - 60, x + 100, y - 60)
  await expect.poll(async () => (await state(p)).precision?.marks.length).toBe(1)
  await button(p, 'Dimension').click()
  await d.getByLabel('Dimension', { exact: false }).last().selectOption('horizontal')
  await d.getByText('Apply', { exact: true }).click()
  expect((await state(p)).precision?.marks[0]?.dimension?.kind).toBe('horizontal')
  await button(p, 'Angle').click()
  await p.mouse.click(x - 100, y + 100)
  await p.mouse.click(x, y + 100)
  await p.mouse.click(x, y + 25)
  await button(p, 'Area').click()
  await p.mouse.click(x + 70, y + 25)
  await p.mouse.click(x + 170, y + 25)
  await p.mouse.click(x + 200, y + 25)
  await p.keyboard.press('Backspace')
  await p.mouse.click(x + 170, y + 120)
  await p.mouse.click(x + 70, y + 120)
  await p.mouse.click(x + 70, y + 25)
  await expect.poll(async () => (await state(p)).precision?.marks.length).toBe(3)
  await p.setViewportSize({ width: 1920, height: 1080 })
  await menu(p, 'Window', 'Info')
  const r = (await p.locator('.stage').boundingBox())!
  await p.mouse.move(r.x + r.width / 2 - 20, r.y + r.height / 2)
  await expect(p.locator('.prec-options')).toBeVisible()
  await expect(p.locator('.pr-info')).toContainText('#FF0000')
  await p.screenshot({ path: '.tmp/polar18.png' })
  await p.setViewportSize({ width: 2560, height: 1440 })
  await sub(p, 'Grids', 'Grid Settings')
  await p.evaluate(async () => {
    const load = (s: string) => import(s)
    ;(await load('/src/i18n/index.ts')).setLanguage('ko')
  })
  await expect(d).toContainText('원형 격자')
  await p.keyboard.press('Escape')
  expect(errors).toEqual([])
})

test('Precision · angled guide, locked exclusions, non-destructive preview, navigator, calibration, keyboard focus and dimensions PNG', async ({
  page: p,
}) => {
  test.setTimeout(60000)
  const errors = await begin(p, 1280, 720)
  const d = p.locator('.prec-form')
  await sub(p, 'Guides', 'New Guide')
  await d.getByLabel('Orientation').selectOption('angled')
  await d.getByLabel('X', { exact: true }).fill('4px')
  await d.getByLabel('Y', { exact: true }).fill('8px')
  await d.getByLabel('Name', { exact: true }).fill('Accent')
  await p.keyboard.press('Control+Alt+Shift+r')
  await d.getByText('Apply', { exact: true }).click()
  expect((await state(p)).precision!.guides[0]).toMatchObject({ angle: 45, point: { x: 4, y: 8 } })
  await sub(p, 'Guides', 'New Guide Layout')
  await d.getByLabel('Columns', { exact: true }).fill('12')
  await d.getByLabel('Column Gutter').fill('24')
  await expect(d.getByText('Apply', { exact: true })).toBeDisabled()
  await p.keyboard.press('Escape')
  expect((await state(p)).n).toBe(1)
  await menu(p, 'Window', 'Guides')
  const panel = p.locator('.prec-panel')
  await panel.getByLabel('Locked', { exact: true }).first().check()
  await expect(panel.getByText('Edit Guide', { exact: true })).toBeDisabled()
  await panel.getByLabel('Locked', { exact: true }).first().uncheck()
  await panel.getByText('Edit Guide', { exact: true }).click()
  await d.getByLabel('Angle', { exact: true }).fill('120')
  await d.getByText('Apply', { exact: true }).click()
  expect((await state(p)).precision!.guides[0]!.angle).toBe(120)
  await p.getByLabel('Navigator Zoom (%)').fill('1250')
  await p.keyboard.press('Enter')
  expect((await state(p)).z).toBe(12.5)
  await p.locator('.nav-extra').getByText('Guides').click()
  await expect(p.locator('.preview .precision-ink')).toHaveCount(1)
  await p.locator('.preview').hover()
  await p.mouse.wheel(0, -100)
  await expect.poll(async () => (await state(p)).z).toBeGreaterThan(12.5)
  await button(p, 'Measure Tool').click()
  await button(p, 'Calibrate Scale').click()
  await d.getByLabel('Reference Length (px)').fill('500')
  await d.getByLabel('Known Length').fill('5')
  await d.getByText('Apply', { exact: true }).click()
  expect((await state(p)).precision?.mmPerPixel).toBeCloseTo(10)
  const r = (await p.locator('.stage').boundingBox())!
  await drag(
    p,
    r.x + r.width / 2 - 90,
    r.y + r.height / 2,
    r.x + r.width / 2 + 90,
    r.y + r.height / 2,
  )
  await button(p, 'Dimension').click()
  await d.getByLabel('Text Offset').fill('2')
  await d.getByText('Apply', { exact: true }).click()
  const download = p.waitForEvent('download')
  await sub(p, 'Measurements', 'Export PNG with Dimensions')
  expect((await download).suggestedFilename()).toContain('dimensions.png')
  expect(errors).toEqual([])
})
