import { test, expect, type Page } from '@playwright/test'
import { button, menu } from './helpers'
async function setup(page: Page) {
  await page.goto('/')
  await button(page, 'File').waitFor()
  await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState()
    w.add(
      (await load('core/document/model')).createDocument({
        width: 640,
        height: 400,
        name: 'Paint',
        background: 'transparent',
      }),
    )
    w.perform({ kind: 'newLayer' })
    w.zoom(1)
  })
  await page.keyboard.press('b')
  await expect(page.locator('.br-options')).toBeVisible()
  const box = (await page.locator('.stage').boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}
async function read(page: Page, x = 320, y = 200) {
  return page.evaluate(
    async ({ x, y }) => {
      const load = (s: string) => import('/src/' + s + '.ts')
      const t = (await load('services/selection')).getTab()
      const g = (await load('engines/file/output')).render(t.doc)
      const rgba = Array.from(g.getImageData(x, y, 1, 1).data)
      return { rgba, n: t.past.length }
    },
    { x, y },
  )
}

test('Window, presets, simulated pen, taper, lazy guides, profile change and pixel-exact redo', async ({
  page,
}) => {
  test.setTimeout(90000)
  const issues: string[] = []
  page.on('pageerror', (e) => issues.push(e.message))
  const { x, y } = await setup(page),
    base = await read(page)
  await menu(page, 'Window', 'Brush Dynamics')
  const panel = page.locator('.dy-panel'),
    preset = panel.getByLabel('Dynamics preset')
  for (const value of [
    'basicPen',
    'sketch',
    'shading',
    'calligraphy',
    'hair',
    'concept',
    'precision',
    'pressureEraser',
    'mouseDrawing',
    'inking',
  ]) {
    await preset.selectOption(value)
    await expect(panel.locator('canvas')).toBeVisible()
  }
  const stage = page.locator('.stage canvas').first()
  const send = (name: string, p: number, dx: number, dy = 0) =>
    stage.dispatchEvent(name, {
      pointerType: 'pen',
      pointerId: 42,
      clientX: x + dx,
      clientY: y + dy,
      pressure: p,
      tiltX: 39,
      twist: 330 + Math.floor(p * 25),
      buttons: name === 'pointerup' ? 0 : 1,
      button: 0,
    })
  await send('pointerdown', 0.05, -120)
  for (let i = 1; i <= 24; i++)
    await send('pointermove', Math.sin((i / 24) * Math.PI), -120 + i * 10)
  await send('pointerup', 0, 120)
  const drawn = await read(page, 320, 206)
  expect(drawn.n).toBe(base.n + 1)
  expect(drawn.rgba[3]).toBeGreaterThan(200)
  expect((await read(page, 205, 206)).rgba[3]).toBe(0)
  await page.keyboard.press('Control+z')
  expect(await read(page)).toEqual(base)
  await panel.locator('nav').getByText('Tablet', { exact: true }).click()
  await panel
    .getByLabel('Pressure Curve', { exact: true })
    .filter({ visible: true })
    .first()
    .selectOption('firm')
  await page.keyboard.press('Control+y')
  expect(await read(page, 320, 206)).toEqual(drawn)
  await panel.locator('nav').getByText('Brush Dynamics').click()
  await panel.locator('summary').filter({ hasText: 'Stroke Stabilizer' }).click()
  await panel.getByLabel('Stroke Stabilizer', { exact: true }).selectOption('lazy')
  await send('pointerdown', 0.6, -120, 60)
  await send('pointermove', 0.6, -10, 60)
  await expect(page.locator('.dyn-guide')).toBeVisible()
  await send('pointercancel', 0, -10, 60)
  await expect(page.locator('.dyn-guide')).toBeHidden()
  expect(await read(page, 320, 206)).toEqual(drawn)
  expect(issues).toEqual([])
})
test('Calibration review, curve edit, live diagnostics isolated from history and restored after reload', async ({
  page,
}) => {
  test.setTimeout(90000)
  const issues: string[] = []
  page.on('pageerror', (e) => issues.push(e.message))
  await setup(page)
  const before = await read(page)
  await menu(page, 'Edit', 'Preferences')
  await page.getByRole('dialog').getByRole('button', { name: 'Tablet', exact: true }).click()
  const panel = page.locator('.dy-panel'),
    graph = panel.locator('.dy-graph')
  await graph.click({ position: { x: 87, y: 98 } })
  await expect(graph.locator('[data-knot]')).toHaveCount(4)
  const knot = graph.locator('[data-knot="1"]'),
    box = (await knot.boundingBox())!
  await page.mouse.move(box.x + 4, box.y + 4)
  await page.mouse.down()
  await page.mouse.move(box.x + 25, box.y - 12)
  await page.mouse.up()
  await knot.click({ button: 'right' })
  await expect(graph.locator('[data-knot]')).toHaveCount(3)
  await graph.click({ position: { x: 90, y: 95 } })
  await panel.getByText('Calibrate', { exact: true }).click()
  const pad = panel.locator('.dy-cal canvas')
  for (const p of [0.12, 0.46, 0.85]) {
    await pad.scrollIntoViewIfNeeded()
    const b = (await pad.boundingBox())!
    for (let i = 0; i <= 20; i++)
      await pad.dispatchEvent(i === 0 ? 'pointerdown' : i === 20 ? 'pointerup' : 'pointermove', {
        pointerType: 'pen',
        pointerId: 10,
        pressure: i === 20 ? 0 : p,
        clientX: b.x + 24 + i * 11,
        clientY: b.y + 60,
        buttons: i === 20 ? 0 : 1,
        button: 0,
        twist: 85,
        tiltY: 42,
      })
    await panel.getByText('Next', { exact: true }).click()
  }
  await panel.getByText('Apply', { exact: true }).click()
  const load = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('bara.dynamics.1')!).list[0].pressure)
  const saved = await load()
  expect(saved.curve).toBe('custom')
  expect(saved.low).toBeCloseTo(0.12, 1)
  expect(saved.high).toBeCloseTo(0.85, 1)
  await panel.locator('nav').getByText('Tablet Diagnostics').click()
  const c = panel.locator('canvas')
  const b = (await c.boundingBox())!
  await page.mouse.move(b.x + 30, b.y + 65)
  await page.mouse.down()
  await page.mouse.move(b.x + 240, b.y + 75, { steps: 20 })
  await page.mouse.up()
  await expect(panel.locator('.dy-meter')).toContainText('mouse')
  expect(
    await c.evaluate((el) =>
      (el as HTMLCanvasElement)
        .getContext('2d')!
        .getImageData(0, 0, 320, 162)
        .data.some((v) => v > 0),
    ),
  ).toBe(true)
  expect(await read(page)).toEqual(before)
  await page.reload()
  await button(page, 'File').waitFor()
  expect(await load()).toEqual(saved)
  expect(issues).toEqual([])
})
test('Dynamics panel fits five desktop sizes and both languages', async ({ page }) => {
  test.setTimeout(90000)
  await setup(page)
  await menu(page, 'Window', 'Brush Dynamics')
  const panel = page.locator('.dy-panel')
  for (const language of ['en', 'ko']) {
    await page.evaluate(async (l) => {
      const s = 'i18n/index'
      ;(await import('/src/' + s + '.ts')).setLanguage(l)
    }, language)
    for (const [width, height] of [
      [1280, 720],
      [1366, 768],
      [1920, 1080],
      [2560, 1440],
      [3840, 2160],
    ] as const) {
      await page.setViewportSize({ width, height })
      for (let i = 0; i < 3; i++) {
        await panel.locator('nav button').nth(i).click()
        expect(
          await panel.evaluate((v) => {
            const b = v.getBoundingClientRect(),
              s = v.querySelector('.dy-scroll')!
            return (
              b.right <= innerWidth && b.bottom <= innerHeight && s.scrollWidth <= s.clientWidth + 1
            )
          }),
        ).toBe(true)
      }
    }
  }
})
