import { test, expect } from '@playwright/test'
import { menu, fixture, button } from './helpers'
import type { Tab } from '../src/stores/workspace'
test('Alignment · panels, smart overlay, key, movement, previews, locale and escape', async ({
  page: p,
}) => {
  test.setTimeout(60000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  p.setDefaultTimeout(4500)
  await p.setViewportSize({ width: 1280, height: 720 })
  await p.goto('/')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.layer')).toHaveCount(2)
  const data = () =>
    p.evaluate(async () => {
      const load = (s: string) => import('/src/' + s + '.ts')
      const { current, useWorkspace } = await load('stores/workspace'),
        t: Tab = current(useWorkspace.getState())
      return {
        key: t.keyObject,
        n: t.past.length,
        x: t.doc.layers[1]!.x,
        active: (await load('stores/alignment')).align().preview !== undefined,
      }
    })
  await p.keyboard.press('v')
  await button(p, 'Fit to Screen').click()
  const area = (await p.locator('.stage').boundingBox())!,
    x = area.x + area.width / 2 - 37,
    y = area.y + area.height / 2
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + 5, y)
  await expect(p.locator('.al-ink')).toBeVisible()
  await p.keyboard.press('Escape')
  await p.mouse.up()
  await expect(p.locator('.al-ink')).toHaveCount(0)
  await menu(p, 'Object', 'Precision Move')
  const d = p.locator('.al-editor')
  await d.getByLabel('Horizontal').fill('-2.5')
  await expect.poll(async () => (await data()).active).toBeTruthy()
  expect((await data()).x).toBe(0)
  await d.locator('.primary').click()
  expect((await data()).x).toBe(-2.5)
  await p.keyboard.down('Alt')
  await p.mouse.move(x + 3, y + 2)
  await expect(p.locator('.al-ink text').first()).toBeVisible()
  await p.keyboard.up('Alt')
  await p.keyboard.press('Control+z')
  expect((await data()).x).toBe(0)
  await p.keyboard.press('Control+j')
  await expect(p.locator('.layer')).toHaveCount(3)
  await p
    .locator('.select-layer')
    .nth(1)
    .click({ modifiers: ['Control'] })
  await p.mouse.click(x, y)
  expect((await data()).key).toBeTruthy()
  await menu(p, 'Window', 'Align')
  const panel = p.locator('.al-panel')
  await expect(panel).toBeVisible()
  await expect(panel.getByLabel('◆ Key Object')).toHaveValue((await data()).key!)
  await p.screenshot({ path: '.tmp/align19.png' })
  const n = (await data()).n
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1920, 1080],
    [2560, 1440],
  ] as const) {
    await p.setViewportSize({ width, height })
    for (const item of [
      'Smart Guides & Snapping',
      'Precision Move',
      'Radial Alignment',
      'Align to Path',
      'Auto Layout',
    ]) {
      await menu(p, 'Object', item)
      const dialog = p.locator('.al-settings,.al-editor')
      await expect(dialog).toBeVisible()
      const b = (await dialog.boundingBox())!
      expect(b.x + b.width).toBeLessThanOrEqual(width + 1)
      expect(b.y + b.height).toBeLessThanOrEqual(height + 1)
      expect(b.y).toBeGreaterThanOrEqual(-1)
      if (item === 'Align to Path' && width === 1366)
        await p.screenshot({ path: '.tmp/path19.png' })
      await p.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
    }
  }
  expect((await data()).n).toBe(n)
  await p.evaluate(async () => {
    const load = (s: string) => import(s)
    ;(await load('/src/i18n/index.ts')).setLanguage('ko')
  })
  await expect(panel.getByText('객체 정렬', { exact: true })).toBeVisible()
  const field = panel.getByLabel('사용자 지정 간격')
  await field.fill('간격')
  await field.press('ArrowLeft')
  await expect(field).toHaveValue('간격')
  expect((await data()).n).toBe(n)
  expect(errors).toEqual([])
})
