import { test, expect, type Page } from '@playwright/test'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).first()
async function launch(p: Page) {
  await p.goto('/')
  const encoded = await p.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 120
    c.height = 80
    const g = c.getContext('2d')!
    for (const [i, s] of ['#ff0000', '#0000ff', '#00ff00'].entries()) {
      g.fillStyle = s
      g.fillRect(i * 40, 0, 40, 80)
    }
    return c.toDataURL().split(',')[1]!
  })
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'Colors.png',
      mimeType: 'image/png',
      buffer: Buffer.from(encoded, 'base64'),
    })
  await expect(p.locator('.stage canvas').first()).toBeVisible()
}

const menu = (p: Page, name: string) =>
  p
    .getByRole('menuitem')
    .filter({ hasText: new RegExp('^' + name + '( *›)?$') })
    .first()
    .click()
const dialog = (p: Page) => p.locator('.mo-dialog')
const action = (p: Page, name: string) =>
  dialog(p).getByRole('button', { name, exact: true }).first()
const ready = async (p: Page) => expect(action(p, 'Apply')).toBeEnabled()
const state = (p: Page) =>
  p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { getTab, active } = await load('services/selection'),
      t = getTab(),
      m = active(t)
    return {
      id: m?.id,
      past: t.past.length,
      bounds: m?.box,
      count: m?.count,
      layers: t.doc.layers.length,
      source: t.doc.layers[1].resourceId,
      visible: t.doc.layers[1].visible,
    }
  })
async function begin(p: Page) {
  await launch(p)
  await p.keyboard.press('Control+a')
  await expect.poll(async () => (await state(p)).count).toBe(9600)
  await button(p, 'Select').click()
  await menu(p, 'Modify')
  await menu(p, 'Contract')
  await ready(p)
}
test('Modify · precision, presets, no-op, preview cancel, undo and redo', async ({ page: p }) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await begin(p)
  const m = dialog(p),
    old = await state(p)
  await m.getByRole('spinbutton', { name: 'Radius (px)' }).fill('5')
  await m.getByLabel('Structuring Element').selectOption('moSquare')
  await ready(p)
  expect(await state(p)).toEqual(old)
  await action(p, 'Save Preset').click()
  await m.getByRole('textbox').fill('Square 5')
  await action(p, 'Save Preset').click()
  await m.getByTitle('Favorite').click()
  await action(p, 'Use Preset').click()
  await ready(p)
  await action(p, 'Apply').click()
  const changed = await state(p)
  expect(changed.count).toBe(7700)
  expect(changed.past).toBe(old.past + 1)
  await p.keyboard.press('Control+z')
  expect(await state(p)).toEqual(old)
  await p.keyboard.press('Control+Shift+z')
  expect(await state(p)).toEqual(changed)
  await button(p, 'Select').click()
  await menu(p, 'Modify Selection')
  await ready(p)
  await action(p, 'Presets').click()
  await expect(m.locator('option').filter({ hasText: '★ Square 5' })).toHaveCount(1)
  await p.keyboard.press('Escape')
  await expect(m).toHaveCount(0)
  expect(await state(p)).toEqual(changed)
  await button(p, 'Select').click()
  await menu(p, 'Modify')
  await menu(p, 'Shift Edge')
  await ready(p)
  await action(p, 'Apply').click()
  expect(await state(p)).toEqual(changed)
  expect(errors).toEqual([])
})
test('Modify · sizes, stage order, seeds, seven zooms, comparison and language', async ({
  page: p,
}) => {
  test.setTimeout(90000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await begin(p)
  const m = dialog(p)
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1920, 1080],
    [2560, 1440],
  ] as const) {
    await p.setViewportSize({ width, height })
    for (const n of [0.25, 0.5, 1, 2, 4, 8, 16]) {
      await m.getByLabel('Zoom').selectOption(String(n))
      for (const label of ['Cancel', 'Apply']) {
        const b = (await action(p, label).boundingBox())!
        expect(b.y + b.height).toBeLessThanOrEqual(height)
        expect(b.x + b.width).toBeLessThanOrEqual(width)
      }
    }
  }
  await m.getByLabel('Zoom').selectOption('0')
  for (const op of [
    'moExpand',
    'moSmooth',
    'moBorder',
    'moFeather',
    'moOpen',
    'moClose',
    'moIslands',
    'moHoles',
    'moShift',
    'moContrast',
    'moThreshold',
    'moDilate',
    'moErode',
    'moGradient',
    'moBand',
  ]) {
    await m.getByLabel(/Edit step/).selectOption(op)
    await ready(p)
  }
  await m.getByLabel('Add step').selectOption('moContract')
  await m.getByTitle('Move up').click()
  await m.getByLabel('Enable step 2').uncheck()
  await action(p, 'Options').click()
  await m.getByLabel('Preserve Thin Details').check()
  const canvas = m.locator('canvas')
  await canvas.click({ modifiers: ['Shift'] })
  await expect(m.getByLabel('Protect foreground seeds')).toBeChecked()
  for (const view of [
    'moWhiteBg',
    'moBlackBg',
    'moTransparent',
    'moAnts',
    'moBW',
    'moBoundary',
    'moTrimap',
    'moDifference',
  ]) {
    await m.getByLabel('View', { exact: true }).selectOption(view)
    await ready(p)
  }
  for (const key of ['moPair', 'moSplitY', 'moSplitX']) {
    await m.getByLabel('Before and After').selectOption(key)
    const b = (await canvas.boundingBox())!
    await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await p.mouse.down()
    await p.mouse.move(b.x + b.width * 0.75, b.y + b.height * 0.75)
    await p.mouse.up()
  }
  await action(p, 'Statistics').click()
  await expect(m.getByText('Perimeter (px)', { exact: true })).toBeVisible()
  await expect(m.getByRole('table')).toBeVisible()
  await action(p, '한국어').click()
  await expect(m.getByText('선택 영역 수정')).toBeVisible()
  await action(p, 'English').click()
  await action(p, 'Cancel').click()
  await button(p, 'Select').click()
  await menu(p, 'Cleanup Selection')
  await ready(p)
  await expect(m.locator('.mo-list button')).toHaveCount(6)
  await action(p, 'Cancel').click()
  expect(errors).toEqual([])
})
test('Matting · rendered rim, white and black, preserve source, history', async ({ page: p }) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/')
  for (const op of ['Defringe', 'Remove White Matte', 'Remove Black Matte']) {
    const encoded = await p.evaluate((op) => {
      const c = document.createElement('canvas')
      c.width = 100
      c.height = 100
      const g = c.getContext('2d')!
      g.fillStyle = op === 'Remove Black Matte' ? 'rgba(40,60,70,.5)' : 'rgba(167,187,197,.5)'
      g.fillRect(9, 9, 82, 82)
      g.fillStyle = 'rgb(80,120,140)'
      g.fillRect(10, 10, 80, 80)
      return c.toDataURL().split(',')[1]!
    }, op)
    await p
      .locator('input[type=file]')
      .first()
      .setInputFiles({
        name: op + '.png',
        mimeType: 'image/png',
        buffer: Buffer.from(encoded, 'base64'),
      })
    await expect
      .poll(() =>
        p.evaluate(async () => {
          const path = '/src/services/selection.ts'
          return (await import(path)).getTab()?.doc.name
        }),
      )
      .toContain(op)
    const prev = await state(p)
    await button(p, 'Layer').click()
    await menu(p, 'Matting')
    await menu(p, op)
    await ready(p)
    await action(p, 'Apply').click()
    await expect(dialog(p)).toHaveCount(0)
    const next = await state(p)
    expect(next.source).toBe(prev.source)
    expect(next.layers).toBe(prev.layers + 1)
    expect(next.visible).toBe(false)
    await p.keyboard.press('Control+z')
    expect(await state(p)).toEqual(prev)
    await p.keyboard.press('Control+Shift+z')
    expect(await state(p)).toEqual(next)
  }
  expect(errors).toEqual([])
})
