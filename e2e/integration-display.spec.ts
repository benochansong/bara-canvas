import { test, expect } from '@playwright/test'
import { fixture } from './helpers'
test('Integration · reachable actions through compact zoom layouts and language changes', async ({
  browser,
}) => {
  test.setTimeout(150000)
  for (const [w, h, zoom, dpr] of [
    [1280, 720, 200, 2],
    [1366, 768, 150, 1.5],
    [1440, 900, 125, 1.25],
    [1920, 1080, 100, 1],
    [2560, 1440, 80, 1],
    [3840, 2160, 100, 1],
  ] as const) {
    const width = Math.round((100 * w) / zoom),
      height = Math.round((100 * h) / zoom)
    const p = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr })
    try {
      await p.goto('/')
      await p
        .locator('input[type=file]')
        .first()
        .setInputFiles(await fixture(p))
      await expect(p.locator('.layer')).toHaveCount(2)
      await p.keyboard.press('Control+a')
      await p.keyboard.press('Control+Alt+r')
      const studio = p.locator('dialog.sm-studio')
      await expect(studio).toBeVisible()
      for (const lang of ['en', 'ko']) {
        if (lang === 'ko') await studio.getByRole('button', { name: '한국어', exact: true }).click()
        await p.evaluate(() => document.fonts.ready)
        const bounds = (await studio.boundingBox())!
        expect(bounds.width).toBeCloseTo(width, 0)
        expect(bounds.height).toBeCloseTo(height, 0)
        for (const s of [
          'header button.primary',
          'header > button:nth-last-child(2)',
          '.sm-stage canvas',
          '.mt-hair',
        ]) {
          const el = studio.locator(s).first()
          await expect(el).toBeVisible()
          const b = (await el.boundingBox())!
          expect(b.width).toBeGreaterThan(14)
          expect(b.height).toBeGreaterThan(14)
          expect(b.x).toBeGreaterThanOrEqual(-1)
          expect(b.x + b.width).toBeLessThanOrEqual(width + 1)
          expect(b.y + b.height).toBeLessThanOrEqual(height + 1)
        }
      }
      await studio.locator('header > button:nth-last-child(2)').click()
      await expect(studio).toHaveCount(0)
      await p.reload()
      await expect(p.locator('html')).toHaveAttribute('lang', /ko/)
    } finally {
      await p.close()
    }
  }
})

test('Integration · keyboard undo immediately follows the first mask menu action', async ({
  page,
}) => {
  await page.goto('/')
  await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState()
    const { createDocument } = await load('core/document/model'),
      { surface } = await load('engines/blend/renderer'),
      { resources } = await load('services/resources')
    const { attached } = await load('engines/clipboard/mask'),
      { build } = await load('engines/selection/mask')
    const g = surface(64, 64)
    g.fillRect(0, 0, 64, 64)
    const d = createDocument(
      { width: 64, height: 64, name: 'Mask', background: 'transparent' },
      resources.add(await createImageBitmap(g.canvas)),
    )
    d.layers[1].pasteMask = attached(d.layers[1], build(d, 180))
    w.add(d)
  })
  const pixel = () =>
    page
      .locator('.layer.chosen .sm-thumb')
      .evaluate((c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(18, 16, 1, 1).data[0])
  await expect.poll(pixel).toBe(180)
  const action = async (name: string) => {
    await page.getByRole('button', { name: 'Layer', exact: true }).first().click()
    await page
      .getByRole('menuitem')
      .filter({ hasText: /^Layer Mask/ })
      .first()
      .click()
    await page.getByRole('menuitem').filter({ hasText: name }).first().click()
  }
  await action('Invert Layer Mask')
  await page.keyboard.press('Control+z')
  await expect.poll(pixel).toBe(180)
  await page.keyboard.press('Control+Shift+z')
  await expect.poll(pixel).toBe(75)
  await action('Load Mask as Selection')
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const load = (s: string) => import('/src/' + s + '.ts')
        return (await load('services/selection')).getTab().doc.marquee?.active.peak
      }),
    )
    .toBe(75)
  await action('Delete Layer Mask')
  await expect(page.locator('.sm-thumb')).toHaveCount(1)
  await page.getByRole('dialog').getByRole('button', { name: 'Delete Mask', exact: true }).click()
  await expect(page.locator('.sm-thumb')).toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect.poll(pixel).toBe(75)
})
