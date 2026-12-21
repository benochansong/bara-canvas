import { test, expect } from '@playwright/test'
import { fixture } from './helpers'
test('Master · pencil centers at nine zoom levels and four DPRs, accessible bilingual retouch bars at six resolutions', async ({
  browser,
}) => {
  test.setTimeout(160000)
  for (const [width, height, dpr] of [
    [1280, 720, 1.25],
    [1366, 768, 1.5],
    [1440, 900, 2],
    [1920, 1080, 1],
    [2560, 1440, 1],
    [3840, 2160, 1],
  ] as const) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    try {
      await page.goto('/')
      await page
        .locator('input[type=file]')
        .first()
        .setInputFiles(await fixture(page))
      await expect(page.locator('.layer')).toHaveCount(2)
      if (width <= 1920) {
        await page.keyboard.press('Shift+b')
        const stage = page.locator('.stage > canvas').first()
        for (const zoom of [0.125, 0.25, 0.5, 1, 2, 4, 8, 16, 32]) {
          await page.evaluate(async (z) => {
            const k = '/src/stores/workspace.ts',
              w = (await import(k)).useWorkspace.getState()
            w.zoom(z)
            await new Promise(requestAnimationFrame)
          }, zoom)
          const box = (await stage.boundingBox())!
          for (const name of ['pointerdown', 'pointerup'])
            await stage.dispatchEvent(name, {
              pointerId: 10,
              pointerType: 'mouse',
              isPrimary: true,
              button: 0,
              buttons: name === 'pointerdown' ? 1 : 0,
              clientX: box.x + (box.width + zoom) / 2,
              clientY: box.y + (box.height + zoom) / 2,
            })
          const result = await page.evaluate(async () => {
            const load = (k: string) => import('/src/' + k + '.ts'),
              { getTab } = await load('services/selection'),
              { render } = await load('engines/file/output')
            await new Promise(requestAnimationFrame)
            const g = render(getTab().doc),
              data = g.getImageData(24, 0, 24, 32).data
            const cells = []
            for (let i = 3; i < data.length; i += 4) if (data[i]) cells.push([i >> 2, data[i]])
            return cells
          })
          expect(result, zoom + ' @ ' + dpr).toEqual([[16 * 24, 255]])
          await page.keyboard.press('Control+z')
        }
      }
      for (const language of ['en', 'ko']) {
        await page.getByLabel('Language', { exact: true }).first().selectOption(language)
        for (const key of ['o', 'k']) {
          await page.keyboard.press(key)
          const bar = page.locator(key === 'k' ? '.fb-bar' : '.rt-bar:not(.fb-bar)')
          await expect(bar).toBeVisible()
          const strip = bar.locator('.cl-scroll')
          const overflow = await strip.evaluate((e) => e.scrollWidth > e.clientWidth + 1)
          if (overflow) {
            const next = bar.getByRole('button', {
              name: language === 'en' ? 'Scroll options right' : '옵션 오른쪽으로 이동',
            })
            await next.click({ timeout: 3000 })
            expect(await strip.evaluate((e) => e.scrollLeft)).toBeGreaterThan(0)
            await bar
              .getByRole('button', {
                name: language === 'en' ? 'Scroll options left' : '옵션 왼쪽으로 이동',
              })
              .click()
          }
          const bounds = (await bar.boundingBox())!
          expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1)
          expect(await bar.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(2)
        }
      }
      expect(errors).toEqual([])
    } finally {
      await page.close()
    }
  }
})
