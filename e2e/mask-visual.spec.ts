import { test, expect } from '@playwright/test'
import { fixture, button } from './helpers'
test('Layer Mask · pointer, grayscale and overlay centers at eight zoom levels after pan on four DPRs', async ({
  browser,
}) => {
  test.setTimeout(150000)
  for (const ratio of [1, 1.25, 1.5, 2]) {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: ratio,
    })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    try {
      await page.goto('/')
      await page
        .locator('input[type=file]')
        .first()
        .setInputFiles(await fixture(page))
      await expect(page.locator('.layer')).toHaveCount(2)
      await button(page, 'Add Layer Mask').click()
      await page.keyboard.press('b')
      const stage = page.locator('.stage > canvas').first()
      for (const z of [0.125, 0.25, 0.5, 1, 2, 4, 8, 16]) {
        const b = (await stage.boundingBox())!
        await page.evaluate(async (z) => {
          const load = (k: string) => import('/src/' + k + '.ts'),
            w = (await load('stores/workspace')).useWorkspace.getState()
          w.zoom(z)
          w.pan({ x: 18, y: -9 })
          ;(await load('stores/drawing')).modify({
            size: 9,
            hardness: 100,
            opacity: 100,
            flow: 100,
          })
          ;(await load('services/maskSession')).maskView('only')
          await new Promise(requestAnimationFrame)
        }, z)
        for (const name of ['pointerdown', 'pointerup'])
          await stage.dispatchEvent(name, {
            pointerId: 10,
            pointerType: 'mouse',
            isPrimary: true,
            button: 0,
            buttons: name === 'pointerdown' ? 1 : 0,
            clientX: b.x + b.width / 2 + 18 - 11.5 * z,
            clientY: b.y + b.height / 2 - 9 - 3.5 * z,
          })
        const result = await page.evaluate(async (z) => {
          const load = (k: string) => import('/src/' + k + '.ts'),
            t = (await load('services/selection')).getTab()
          const { render } = await load('engines/file/output')
          await new Promise(requestAnimationFrame)
          const sample = () => {
            const c = document.querySelector<HTMLCanvasElement>('.lm-screen')!,
              ctx = c.getContext('2d')!,
              box = c.getBoundingClientRect(),
              stage = document.querySelector('.stage > canvas')!.getBoundingClientRect()
            return [12, 21].map((x) =>
              Array.from(
                ctx.getImageData(
                  Math.floor(
                    (c.width * (stage.x + stage.width / 2 + 18 + (x + 0.5 - 24) * z - box.x)) /
                      box.width,
                  ),
                  Math.floor(
                    (c.height * (stage.y + stage.height / 2 - 9 - 3.5 * z - box.y)) / box.height,
                  ),
                  1,
                  1,
                ).data,
              ),
            )
          }
          const only = sample()
          ;(await load('services/maskSession')).maskView('overlay')
          await new Promise(requestAnimationFrame)
          const g = render(t.doc)
          return {
            only,
            overlay: sample(),
            rgba: [12, 21].map((x) => g.getImageData(x, 12, 1, 1).data[3]),
          }
        }, z)
        expect(result, z + ' DPR ' + ratio).toEqual({
          only: [
            [0, 0, 0, 255],
            [255, 255, 255, 255],
          ],
          overlay: [
            [255, 0, 0, 128],
            [0, 0, 0, 0],
          ],
          rgba: [0, 255],
        })
        await page.keyboard.press('Control+z')
        await page.locator('.mx-launch button').first().click()
        const pivot = (await page.locator('[data-part=pivot]').boundingBox())!
        expect(Math.abs(pivot.x + pivot.width / 2 - (b.x + b.width / 2 + 18))).toBeLessThan(0.6)
        expect(Math.abs(pivot.y + pivot.height / 2 - (b.y + b.height / 2 - 9))).toBeLessThan(0.6)
        await page.keyboard.press('Escape')
        await expect(page.locator('.mx-handles')).toHaveCount(0)
      }
      expect(errors).toEqual([])
    } finally {
      await page.close()
    }
  }
})
