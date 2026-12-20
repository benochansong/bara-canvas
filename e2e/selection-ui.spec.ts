import { test, expect, type Page } from '@playwright/test'
import { fixture, menu } from './helpers'
async function start(p: Page) {
  await p.goto('/')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.stage canvas').first()).toBeVisible()
  await p.keyboard.press('m')
  await expect(p.locator('.sel-options')).toBeVisible()
}
const info = (p: Page) =>
  p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { current, useWorkspace } = await load('stores/workspace')
    const t = current(useWorkspace.getState()),
      m = t.doc.marquee?.active
    return {
      count: m?.count ?? -1,
      box: m?.box,
      rev: t.past.length,
      id: m?.id,
      slots: t.doc.marquee?.saved.length ?? 0,
      quick: (await load('stores/selection')).prefs().quick,
    }
  })
async function point(p: Page, x: number, y: number) {
  return p.evaluate(
    async ({ x, y }) => {
      const load = (s: string) => import('/src/' + s + '.ts'),
        { current, useWorkspace } = await load('stores/workspace'),
        { documentToScreen } = await load('engines/render/coordinates')
      const s = useWorkspace.getState(),
        t = current(s)
      return documentToScreen(
        { x, y },
        document.querySelector('.stage')!.getBoundingClientRect(),
        t.doc,
        s.area,
        t.view,
      )
    },
    { x, y },
  )
}
async function drag(p: Page, x: number, y: number, u: number, v: number, modifier?: string) {
  const a = await point(p, x, y),
    b = await point(p, u, v)
  await p.mouse.move(a.x, a.y)
  if (modifier) await p.keyboard.down(modifier)
  await p.mouse.down()
  await p.mouse.move(b.x, b.y, { steps: 4 })
  await p.mouse.up()
  if (modifier) await p.keyboard.up(modifier)
}
test('Marquee · keyboard, masks, drafts, properties, transform, load and clipboard', async ({
  page: p,
}) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await start(p)
  await p.locator('.sel-group').click({ button: 'right' })
  await expect(p.locator('.sel-flyout button')).toHaveCount(4)
  await p.locator('.sel-flyout button').first().click()
  await drag(p, 3, 3, 13, 11)
  expect(await info(p)).toMatchObject({ count: 80, rev: 1 })
  await drag(p, 20, 3, 30, 11, 'Shift')
  expect((await info(p)).count).toBe(160)
  await drag(p, 6, 4, 9, 9, 'Alt')
  expect((await info(p)).count).toBe(145)
  await p.keyboard.press('Control+z')
  expect((await info(p)).count).toBe(160)
  await p.keyboard.press('Control+Shift+z')
  await p.keyboard.press('Control+d')
  expect((await info(p)).count).toBe(-1)
  await p.keyboard.press('Control+Shift+d')
  expect((await info(p)).count).toBe(145)
  await p.keyboard.press('q')
  expect((await info(p)).quick).toBeTruthy()
  await p.keyboard.press('q')
  await p.keyboard.press('ArrowRight')
  expect((await info(p)).box.x).toBe(4)
  const base = await info(p)
  const a = await point(p, 33, 21)
  await p.mouse.move(a.x, a.y)
  await p.mouse.down()
  await p.mouse.move(a.x + 30, a.y + 24)
  await p.keyboard.press('Escape')
  await p.mouse.up()
  expect(await info(p)).toEqual(base)
  await menu(p, 'Select', 'Save Selection')
  const field = p.locator('.sel-dialog input').first()
  await field.fill('Product')
  await field.press('Control+a')
  await field.fill('Ring Selection')
  await p
    .locator('.sel-dialog')
    .getByRole('button', { name: 'Save Selection', exact: true })
    .click()
  expect((await info(p)).slots).toBe(1)
  await p.keyboard.press('Control+a')
  expect((await info(p)).count).toBe(1536)
  await menu(p, 'Select', 'Load Selection')
  await p.locator('.sel-list button').first().click()
  await p.locator('.sel-dialog .primary').click()
  expect((await info(p)).count).toBe(145)
  await p.locator('.sel-options').getByText('Transform Selection').click()
  await expect(p.locator('.sel-options input[aria-label="W"]')).toBeVisible()
  await p.keyboard.press('Escape')
  await p.keyboard.press('Shift+F6')
  await p.locator('.sel-options input[type=range]').press('ArrowRight')
  await p.locator('.sel-options .primary').click()
  expect((await info(p)).count).toBeGreaterThan(145)
  await p.keyboard.press('Shift+m')
  await expect(p.locator('.sel-options select').first()).toHaveValue('selEllipse')
  await p.keyboard.press('Control+d')
  await p
    .locator('.layer .thumbnail')
    .first()
    .click({ modifiers: ['Control'] })
  expect((await info(p)).count).toBe(768)
  await p.keyboard.press('Control+c')
  await p.waitForTimeout(400)
  await p.keyboard.press('Control+v')
  await expect(p.locator('.layer')).toHaveCount(3)
  expect(errors).toEqual([])
})
test('Marquee · device coordinates and bilingual small screens', async ({ page: p }) => {
  test.setTimeout(90000)
  await start(p)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1920, 1080],
    [2560, 1440],
  ] as const) {
    await p.setViewportSize({ width, height })
    for (const z of [0.25, 0.5, 1, 2, 4, 8, 16]) {
      await p.evaluate(async (z) => {
        const load = (s: string) => import('/src/' + s + '.ts'),
          { useWorkspace } = await load('stores/workspace')
        useWorkspace.getState().zoom(z)
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      }, z)
      await drag(p, 16, 8, 32, 24)
      expect((await info(p)).count).toBe(256)
      await p.keyboard.press('Control+d')
    }
  }
  await p.locator('.language select').selectOption('ko')
  await expect(p.locator('.sel-group')).toHaveAttribute('title', /사각형/)
  expect(errors).toEqual([])
})

test.describe('DPR 2', () => {
  test.use({ deviceScaleFactor: 2 })
  test('Marquee · timed menu, row, column, Space, ellipse, handles and overlay exclusion', async ({
    page: p,
  }) => {
    await start(p)
    const group = p.locator('.sel-group')
    await group.hover()
    await p.mouse.down()
    await expect(p.locator('.sel-flyout')).toBeVisible()
    await p.mouse.up()
    await p.locator('.sel-flyout button').nth(2).click()
    await drag(p, 12, 2, 12, 12)
    expect((await info(p)).count).toBe(48)
    await p.keyboard.press('Shift+m')
    await drag(p, 8, 4, 32, 10)
    expect((await info(p)).count).toBe(32)
    await p.keyboard.press('Shift+m')
    await p.keyboard.press('Control+d')
    const a = await point(p, 4, 4),
      b = await point(p, 16, 12),
      c = await point(p, 20, 16)
    await p.mouse.move(a.x, a.y)
    await p.mouse.down()
    await p.mouse.move(b.x, b.y)
    await p.keyboard.down('Space')
    await p.mouse.move(c.x, c.y)
    await p.keyboard.up('Space')
    await p.mouse.up()
    expect((await info(p)).box).toEqual({ x: 8, y: 8, width: 12, height: 8 })
    await p.locator('.sel-options').getByText('Transform Selection').click()
    await drag(p, 20, 16, 24, 22)
    await p.keyboard.press('Enter')
    expect((await info(p)).count).toBeGreaterThan(96)
    await p.keyboard.press('Control+d')
    await p.keyboard.press('Shift+m')
    await p.mouse.move(a.x, a.y)
    await p.mouse.down()
    await p.keyboard.down('Shift')
    await p.mouse.move(b.x, b.y)
    await p.mouse.up()
    await p.keyboard.up('Shift')
    const { box } = await info(p)
    expect(box.width).toBe(box.height)
    const region = await point(p, 38, 15)
    const grab = () => p.screenshot({ clip: { ...region, width: 3, height: 3 } })
    const before = await grab()
    await p.keyboard.press('q')
    await expect.poll(async () => before.equals(await grab())).toBe(false)
    const out = await p.evaluate(async () => {
      const load = (s: string) => import('/src/' + s + '.ts'),
        { current, useWorkspace } = await load('stores/workspace')
      const { output } = await load('engines/file/output'),
        { defaults } = await load('engines/file/registry')
      const t = current(useWorkspace.getState()),
        { blob } = await output(t.doc, defaults('png'), new AbortController().signal)
      const im = await createImageBitmap(blob),
        g = document.createElement('canvas').getContext('2d')!
      g.drawImage(im, 0, 0)
      im.close()
      return { native: [...g.getImageData(38, 15, 1, 1).data], visible: devicePixelRatio === 2 }
    })
    expect(out).toEqual({ native: [0, 0, 0, 0], visible: true })
  })
})
