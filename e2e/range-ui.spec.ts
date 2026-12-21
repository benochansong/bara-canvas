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
const info = (p: Page) =>
  p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const v = (await load('stores/range')).range(),
      { current, useWorkspace } = await load('stores/workspace'),
      t = current(useWorkspace.getState())
    return {
      rev: t.past.length,
      id: t.doc.marquee?.active?.id,
      count: t.doc.marquee?.active?.count,
      samples: v.samples,
      preview: v.progress === undefined ? v.result?.mask.count : -1,
      mode: v.options.mode,
      angle: v.options.angle,
      range: v.options.range,
      limit: v.options.limit,
      kind: t.doc.marquee?.recipe?.kind,
      active: t.doc.marquee?.recipe?.samples?.length,
    }
  })
async function show(p: Page) {
  await button(p, 'Select').click()
  await p
    .getByRole('menuitem')
    .filter({ hasText: /^Color Range$/ })
    .first()
    .click()
  await expect(p.locator('.cr-dialog')).toBeVisible()
  await expect(p.locator('.cr-hist')).toBeVisible()
}
const mode = (p: Page, m: string) => p.getByLabel('Select Mode', { exact: true }).selectOption(m)
const wait = (p: Page, n: number) => expect.poll(async () => (await info(p)).preview).toBe(n)
async function pick(p: Page, x: number, key?: string) {
  const box = (await p.locator('.cr-viewport canvas').boundingBox())!
  if (key) await p.keyboard.down(key)
  await p.mouse.click(box.x + box.width * x, box.y + box.height * 0.5)
  if (key) await p.keyboard.up(key)
}

test('Range · sampled colors, modifiers, manager, undo and session cancel', async ({ page: p }) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.setViewportSize({ width: 1280, height: 720 })
  await launch(p)
  const start = Date.now()
  await show(p)
  console.log('OPEN26', Date.now() - start)
  await expect(button(p, 'OK')).toBeDisabled()
  await pick(p, 0.24)
  await wait(p, 3200)
  await pick(p, 0.5, 'Shift')
  await wait(p, 6400)
  await pick(p, 0.24, 'Alt')
  await wait(p, 3200)
  expect((await info(p)).samples).toHaveLength(3)
  await p.getByRole('spinbutton', { name: 'Fuzziness', exact: true }).fill('0')
  await p.getByLabel('Localized Color Clusters').check()
  await p.getByRole('spinbutton', { name: 'Range (%)', exact: true }).fill('15')
  await expect
    .poll(async () => {
      const n = (await info(p)).preview
      return n > 0 && n < 3200
    })
    .toBe(true)
  await p.getByLabel('Localized Color Clusters').uncheck()
  await button(p, 'Color Samples 3').click()
  await button(p, 'Duplicate').click()
  await expect(button(p, 'Color Samples 4')).toBeVisible()
  await button(p, 'Move Up').click()
  await button(p, 'Delete').click()
  await p.locator('.cr-body input[maxlength]').fill('Test')
  await p.getByLabel('Enabled', { exact: true }).uncheck()
  await wait(p, 6400)
  await p.getByLabel('Enabled', { exact: true }).check()
  await wait(p, 3200)
  expect((await info(p)).rev).toBe(0)
  await button(p, 'OK').click()
  await expect(p.locator('.cr-dialog')).toHaveCount(0)
  const after = await info(p)
  expect(after).toMatchObject({ rev: 1, count: 3200, kind: 'range', active: 3 })
  await p.keyboard.press('Control+z')
  expect((await info(p)).rev).toBe(0)
  await p.keyboard.press('Control+Shift+z')
  expect((await info(p)).id).toBe(after.id)
  await show(p)
  await wait(p, 3200)
  await mode(p, 'crAlpha')
  await wait(p, 0)
  await p.keyboard.press('Escape')
  await expect(p.locator('.cr-dialog')).toHaveCount(0)
  expect((await info(p)).id).toBe(after.id)
  expect(errors).toEqual([])
})
test('Range · hue handles, histogram gating and named presets', async ({ page: p }) => {
  await launch(p)
  await show(p)
  await mode(p, 'crHue')
  await wait(p, 3200)
  const wheel = (await p.locator('.cr-hue svg').boundingBox())!
  await p.mouse.click(wheel.x + wheel.width * 0.25, wheel.y + wheel.height * 0.933)
  await expect.poll(async () => (await info(p)).angle).toBeCloseTo(120, 0)
  await wait(p, 3200)
  const hist = (await p.locator('.cr-hist svg').boundingBox())!
  await p.mouse.click(hist.x + hist.width * 0.4, hist.y + 12)
  await wait(p, 0)
  await p.locator('.cr-hist button').click()
  await wait(p, 3200)
  await button(p, 'Save Preset').click()
  await p.locator('.cr-body input[maxlength]').fill('Grass')
  await p.locator('.cr-body button.primary').click()
  await button(p, 'Favorite').click()
  await p.getByLabel('Preset', { exact: true }).selectOption('24')
  await wait(p, 3200)
  await p.getByLabel('Selection Preview', { exact: true }).selectOption('crSpill')
  await p.getByLabel('Preset', { exact: true }).selectOption('@Grass')
  await wait(p, 3200)
  expect((await info(p)).angle).toBeCloseTo(120, 0)
  await button(p, 'Cancel').click()
  await p.reload()
  expect(
    await p.evaluate(
      () => JSON.parse(localStorage.getItem('bara.colorRange.1')!).presets[0].favorite,
    ),
  ).toBe(true)
})

test.describe('Range · precision', () => {
  test.use({ deviceScaleFactor: 2 })
  test('four sizes, seven zooms, backdrop coordinates, language and comparison', async ({
    page: p,
  }) => {
    test.setTimeout(130000)
    const errors: string[] = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text())
    })
    await launch(p)
    for (const [width, height] of [
      [1280, 720],
      [1366, 768],
      [1920, 1080],
      [2560, 1440],
    ] as const) {
      await p.setViewportSize({ width, height })
      await p.evaluate(
        () =>
          new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))),
          ),
      )
      for (const z of [0.25, 0.5, 1, 2, 4, 8, 16]) {
        const pt = await p.evaluate(async (z) => {
          const path = '/src/stores/workspace.ts',
            w = (await import(path)).useWorkspace.getState()
          w.zoom('actual')
          w.zoom(z)
          w.pan({ x: 40 - w.area.width / 2 + 40 * z, y: 0 })
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
          const b = document.querySelector('.stage canvas')!.getBoundingClientRect()
          return { x: b.left + 40, y: b.top + b.height / 2 }
        }, z)
        await show(p)
        await p.mouse.click(pt.x, pt.y)
        await wait(p, 3200)
        const a = await info(p)
        expect(a.samples[0].rgba).toEqual([255, 0, 0, 255])
        expect(Math.abs(a.samples[0].x - 20)).toBeLessThanOrEqual(2)
        await expect(button(p, 'OK')).toBeInViewport()
        await expect(button(p, 'Cancel')).toBeInViewport()
        if (z === 1) {
          await pick(p, 0.5, 'Shift')
          await wait(p, 6400)
          await p.locator('.cr-dialog footer select').selectOption('crSplit')
          const b = (await p.locator('.cr-viewport canvas').boundingBox())!
          await p.mouse.move(b.x + b.width / 2, b.y + 30)
          await p.mouse.down()
          await p.mouse.move(b.x + b.width * 0.75, b.y + 30)
          await p.mouse.up()
          await button(p, '한국어').click()
          await expect(p.locator('.cr-dialog')).toContainText('색상 허용 범위')
          await button(p, 'English').click()
          for (const name of [
            'crHorizontal',
            'crSide',
            'crMask',
            'crMatch',
            'crInfluence',
            'crGray',
            'crNegative',
            'crTransparent',
            'crBlack',
            'crWhite',
            'crImage',
            'crSelection',
          ])
            await p.locator('.cr-dialog footer select').selectOption(name)
          await button(p, 'Analysis').click()
          await button(p, 'Save Palette').click()
          await expect(p.locator('.cr-chip')).toHaveCount(3)
        }
        await button(p, 'Cancel').click()
        await expect(p.locator('.cr-dialog')).toHaveCount(0)
      }
    }
    expect(errors).toEqual([])
  })
})
