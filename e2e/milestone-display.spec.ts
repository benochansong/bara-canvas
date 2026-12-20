import { test, expect } from '@playwright/test'
import { button, fixture } from './helpers'
for (const scale of [100, 125, 150, 200]) {
  test(
    'Milestone · bilingual menus, scaled display and editable fields at ' + scale + '%',
    async ({ browser }) => {
      test.setTimeout(95000)
      const page = await browser.newPage({
        deviceScaleFactor: scale / 100,
        viewport: { width: 1280, height: 720 },
      })
      try {
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        page.on('console', (m) => {
          if (m.type() === 'error') errors.push(m.text())
        })
        await page.goto('/')
        const file = await fixture(page)
        await page
          .locator('input[type=file]')
          .first()
          .setInputFiles({ ...file, name: 'Bara 아주 긴 문서 '.repeat(8) + '.png' })
        await expect(page.locator('.layer')).toHaveCount(2)
        await page.evaluate(async (scale) => {
          const load = (s: string) => import(s)
          const { updateLayout } = await load('/src/workspace/layout/store.ts')
          updateLayout((l: { appearance: { scale: number } }) => {
            l.appearance.scale = scale
          })
        }, scale)
        for (const language of ['en', 'ko']) {
          await page.evaluate(async (language) => {
            const load = (s: string) => import(s)
            ;(await load('/src/i18n/index.ts')).setLanguage(language)
          }, language)
          for (const [width, height] of [
            [1280, 720],
            [1366, 768],
            [1440, 900],
            [1536, 864],
            [1920, 1080],
            [2560, 1440],
            [3840, 2160],
          ] as const) {
            await page.setViewportSize({ width, height })
            const checks = await page.evaluate(async () => {
              await document.fonts.ready
              await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
              const out: string[] = []
              for (const q of [
                '.titlebar',
                '.toolbar',
                '.status',
                '.stage',
                '.menu > button',
                '.workspace-picker',
              ]) {
                for (const el of document.querySelectorAll<HTMLElement>(q)) {
                  const b = el.getBoundingClientRect()
                  if (
                    b.width < 1 ||
                    b.height < 1 ||
                    b.left < -1 ||
                    b.top < -1 ||
                    b.right > innerWidth + 1 ||
                    b.bottom > innerHeight + 1
                  )
                    out.push(q + ' ' + [b.x, b.y, b.width, b.height])
                }
              }
              return out
            })
            expect(checks, language + ' ' + width).toEqual([])
            if (width === 1280) {
              let total = 0
              for (const b of await page.locator('.menu > button').all()) {
                await b.click()
                const box = (await page.locator('.dropdown').boundingBox())!
                expect(box.x + box.width).toBeLessThanOrEqual(width + 1)
                expect(box.y + box.height).toBeLessThanOrEqual(height + 1)
                const rows = await page.locator('.dropdown button').allTextContents()
                total += rows.length
                expect(
                  rows.every((x) => !!x.trim() && !/undefined|\[object Object\]/.test(x)),
                ).toBe(true)
                await page.keyboard.press('Escape')
              }
              console.log('MENUS20 ' + scale + ' ' + language + ' ' + total)
              await button(page, language === 'en' ? 'Object' : '객체').click()
              await page
                .getByRole('menuitem')
                .filter({ hasText: language === 'en' ? 'Precision Move' : '정밀 이동' })
                .click()
              const d = page.locator('.al-editor')
              await expect(d).toBeVisible()
              const rect = (await d.boundingBox())!
              expect(rect.x + rect.width).toBeLessThanOrEqual(width + 1)
              expect(rect.y + rect.height).toBeLessThanOrEqual(height + 1)
              await page.keyboard.press('Escape')
            }
          }
        }
        expect(errors).toEqual([])
      } finally {
        await page.close()
      }
    },
  )
}
