import { test, expect, type Page } from '@playwright/test'
import { menu, fixture, button } from './helpers'
async function state(p: Page) {
  return p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { useWorkspace, current } = await load('/src/stores/workspace.ts')
    const t = current(useWorkspace.getState())
    return {
      id: t.stateId,
      draft: t.styleDraft,
      past: t.past.length,
      style: t.doc.layers.at(-1).style,
      light: t.doc.globalLight,
    }
  })
}
test('Style studio · controls, library, drafts, travel and saved project', async ({ page: p }) => {
  test.setTimeout(75000)
  p.setDefaultTimeout(4000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (e) => {
    if (['error', 'warning'].includes(e.type())) errors.push(e.text().slice(0, 150))
  })
  await p.addInitScript(() =>
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true }),
  )
  await p.setViewportSize({ width: 1280, height: 720 })
  await p.goto('/')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.layer')).toHaveCount(2)
  await p.keyboard.press('Control+j')
  await expect(p.locator('.layer')).toHaveCount(3)
  const initial = await state(p)
  await menu(p, 'Layer', 'Layer Style')
  const d = p.locator('.style-editor'),
    click = async (name: string) => d.getByRole('button', { name, exact: true }).first().click()
  await expect(d).toBeVisible()
  await click('Royal Gold')
  await p.screenshot({ path: '.tmp/style-window.png' })
  await click('Global Light')
  await d.getByRole('spinbutton', { name: 'Angle' }).fill('95')
  await d.getByLabel('Preview', { exact: true }).uncheck()
  await expect.poll(() => state(p)).toEqual(initial)
  await p.keyboard.press('Escape')
  await expect.poll(() => state(p)).toEqual(initial)
  await p.locator('.style-launch').click()
  await click('＋ Color Overlay')
  await d.getByLabel('HEX').fill('#49abed')
  await click('＋ Gradient Overlay')
  await d.getByLabel('Gradient', { exact: true }).first().selectOption({ label: 'Rose Gold' })
  await click('+ Add')
  await d.getByRole('spinbutton', { name: 'Midpoint' }).fill('42')
  await d.getByLabel('Reverse').check()
  await p.screenshot({ path: '.tmp/style-gradient.png' })
  await click('＋ Pattern Overlay')
  await d.getByLabel('Pattern', { exact: true }).selectOption({ label: 'Carbon Fiber' })
  await click('From layer')
  await expect(d.locator('fieldset option')).toHaveCount(24)
  await click('Global Light')
  await d.getByRole('spinbutton', { name: 'Angle' }).fill('143')
  await click('New Style')
  await d.locator('.st-commit input:not([type=checkbox])').fill('Custom Finish')
  await click('Save')
  await click('Custom Finish')
  const dl = p.waitForEvent('download')
  await click('Export .bstyle')
  const f = await dl
  await d.locator('input[type=file]').setInputFiles((await f.path())!)
  await expect(d.locator('.st-grid button').filter({ hasText: 'Custom Finish' })).toHaveCount(2)
  await click('OK')
  await expect(d).toHaveCount(0)
  const applied = await state(p)
  expect(applied.past).toBe(initial.past + 1)
  expect(applied.style.effects).toHaveLength(3)
  expect(applied.light.angle).toBe(143)
  await p.keyboard.press('Control+z')
  expect((await state(p)).style).toBeUndefined()
  await p.keyboard.press('Control+y')
  await expect.poll(async () => (await state(p)).style).toEqual(applied.style)
  await p.locator('.fx-badge').first().click()
  await expect(p.locator('.st-list>div')).toHaveCount(3)
  await p.locator('.st-list').getByText('Gradient Overlay').dblclick()
  await expect(d.locator('h3')).toHaveText('Gradient Overlay')
  await click('Cancel')
  await menu(p, 'Layer', 'Layer Style Tools')
  await p.getByRole('menuitem').filter({ hasText: 'Copy Layer Style' }).click()
  await p
    .locator('.select-layer')
    .nth(1)
    .click({ modifiers: ['Control'] })
  const n = (await state(p)).past
  await menu(p, 'Layer', 'Layer Style Tools')
  await p.getByRole('menuitem').filter({ hasText: 'Paste Layer Style to Selected Layers' }).click()
  await expect(p.locator('.fx-badge')).toHaveCount(2)
  expect((await state(p)).past).toBe(n + 1)
  await p.keyboard.press('Control+z')
  await expect(p.locator('.fx-badge')).toHaveCount(1)
  await p.keyboard.press('Control+y')
  await expect(p.locator('.fx-badge')).toHaveCount(2)
  await p.keyboard.press('Control+z')
  const pending = p.waitForEvent('download')
  await p.keyboard.press('Control+s')
  await button(p, 'Download').click()
  const path = (await (await pending).path())!
  await button(p, 'File saved').click()
  await p.reload()
  const { readFile } = await import('node:fs/promises')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'styled.bcanvas',
      mimeType: 'application/octet-stream',
      buffer: await readFile(path),
    })
  await expect(p.locator('.layer')).toHaveCount(3)
  expect((await state(p)).style).toEqual(applied.style)
  for (const lang of ['en', 'ko']) {
    await p.locator('.language select').selectOption(lang)
    await p.locator('.style-launch').click()
    for (const [width, height] of [
      [1280, 720],
      [1366, 768],
      [1920, 1080],
      [2560, 1440],
    ] as const) {
      await p.setViewportSize({ width, height })
      await expect
        .poll(() =>
          d.evaluate((el) =>
            [...el.querySelectorAll('.st-commit button')].every((a) => {
              const b = a.getBoundingClientRect()
              return b.x > 0 && b.bottom <= innerHeight && b.right <= innerWidth
            }),
          ),
        )
        .toBeTruthy()
    }
    await p.keyboard.press('Escape')
  }
  expect(errors).toEqual([])
})

test('Professional effects, contours, shadow drag and workers', async ({ page: p }) => {
  test.setTimeout(120000)
  p.setDefaultTimeout(11000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  await p.goto('/')
  const file = await fixture(p)
  const data = await p.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 900
    c.height = 600
    const g = c.getContext('2d')!
    g.fillStyle = '#847043'
    g.beginPath()
    g.arc(450, 300, 200, 0, 2 * Math.PI)
    g.arc(450, 300, 125, 0, 2 * Math.PI, true)
    g.fill('evenodd')
    return c.toDataURL().split(',')[1]!
  })
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({ ...file, buffer: Buffer.from(data, 'base64') })
  await expect(p.locator('.layer')).toHaveCount(2)
  const before = await state(p)
  await p.locator('.style-launch').click()
  const d = p.locator('.style-editor'),
    click = async (name: string) => d.getByRole('button', { name, exact: true }).first().click()
  await d.getByLabel('Category', { exact: true }).selectOption('Metal')
  await click('Royal Gold')
  await click('Bevel & Emboss')
  await d.getByRole('spinbutton', { name: 'Depth' }).fill('235')
  await d.getByText('Gloss Contour', { exact: true }).click()
  await d.locator('.st-curve[open] select').selectOption('Ring')
  await d.locator('.st-curve[open] button').first().click()
  await d.getByRole('spinbutton', { name: 'Output' }).fill('68')
  await d.getByLabel('Texture', { exact: true }).check()
  await d.getByLabel('Pattern', { exact: true }).selectOption({ label: 'Hammered Metal' })
  await d.getByLabel('Preview shape').selectOption('stRing')
  await d.getByLabel('Preview background').selectOption('stBright')
  await d.locator('.st-curve[open]').scrollIntoViewIfNeeded()
  await p.screenshot({ path: '.tmp/contour.png' })
  await click('Drop Shadow')
  await d.getByText(/Drag shadow on canvas/).click()
  await p.mouse.move(440, 250)
  await p.mouse.down()
  await p.keyboard.down('Shift')
  await p.mouse.move(470, 292, { steps: 4 })
  await p.mouse.up()
  await p.keyboard.up('Shift')
  await expect.poll(async () => (await state(p)).draft?.light.angle % 15).toBe(0)
  const distance = Number(await d.getByRole('spinbutton', { name: 'Distance' }).inputValue())
  expect(distance).toBeGreaterThan(8)
  await d.getByText(/Drag shadow on canvas/).click()
  await p.mouse.down()
  await p.mouse.move(580, 355)
  await p.keyboard.press('Escape')
  await p.mouse.up()
  await expect(d.getByRole('spinbutton', { name: 'Distance' })).toHaveValue(String(distance))
  for (const name of ['Outer Glow', 'Inner Glow', 'Satin', 'Stroke', 'Inner Shadow'])
    await click('＋ ' + name)
  await click('OK')
  await expect(d).toHaveCount(0)
  expect((await state(p)).past).toBe(before.past + 1)
  const stats = await p.evaluate(async () => {
    const load = (s: string) => import(s)
    return (await load('/src/engines/styles/queue.ts')).workerStats
  })
  console.log('WORKER15', JSON.stringify(stats))
  expect(stats.done).toBeGreaterThan(0)
  expect(stats.fallbacks).toBe(0)
  await p.keyboard.press('Control+z')
  await expect.poll(async () => (await state(p)).style).toBeUndefined()
  await p.keyboard.press('Control+y')
  await expect.poll(async () => (await state(p)).style?.effects.length).toBe(9)
  expect(errors).toEqual([])
})
