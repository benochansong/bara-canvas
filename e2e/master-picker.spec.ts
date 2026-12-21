import { test, expect, type Page } from '@playwright/test'
import { button } from './helpers'
async function setup(p: Page) {
  await p.goto('/')
  await button(p, 'File').waitFor()
  const bytes = await p.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 300
    const g = c.getContext('2d')!
    g.fillStyle = '#6496c8'
    g.fillRect(0, 0, 512, 300)
    g.fillStyle = '#465372'
    g.fillRect(299, 149, 3, 3)
    g.fillRect(249, 149, 3, 3)
    g.fillStyle = '#bedcf5'
    g.fillRect(40, 20, 110, 110)
    return c.toDataURL().split(',')[1]!
  })
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'Texture.png',
      mimeType: 'image/png',
      buffer: Buffer.from(bytes, 'base64'),
    })
  await expect(p.locator('.layer')).toHaveCount(2)
  await p.evaluate(async () => {
    const k = '/src/stores/workspace.ts'
    ;(await import(k)).useWorkspace.getState().zoom(1)
  })
  await p.keyboard.press('k')
  await expect(p.locator('.rt-bar')).toContainText('Filter Brush Settings')
}
async function read(p: Page, x = 250, y = 150) {
  return p.evaluate(
    async ({ x, y }) => {
      const load = (s: string) => import('/src/' + s + '.ts')
      const t = (await load('services/selection')).getTab()
      return {
        n: t.past.length,
        layers: t.doc.layers.length,
        pixel: Array.from(
          (await load('engines/file/output')).render(t.doc).getImageData(x, y, 1, 1).data,
        ),
      }
    },
    { x, y },
  )
}
async function area(p: Page) {
  const box = (await p.locator('.stage').boundingBox())!
  return { x: box.x + box.width / 2 - 256, y: box.y + box.height / 2 - 150 }
}

test('I samples the foreground and Alt background without changing the document', async ({
  page: p,
}) => {
  await setup(p)
  const start = await read(p)
  await p.keyboard.press('i')
  const el = button(p, 'Eyedropper Tool')
  await expect(el).toHaveAttribute('aria-pressed', 'true')
  const { x, y } = await area(p)
  await p.mouse.click(x + 207, y + 150)
  await expect(p.locator('.options output')).toHaveText('#6496C8')
  await p.keyboard.down('Alt')
  await p.mouse.click(x + 90, y + 80)
  await p.keyboard.up('Alt')
  await p.keyboard.press('x')
  await expect(p.locator('.options output')).toHaveText('#BEDCF5')
  await p.getByLabel('Language', { exact: true }).first().selectOption('ko')
  await expect(button(p, '스포이트 도구')).toHaveAttribute('aria-pressed', 'true')
  await expect(p.locator('.options output')).toHaveText('#BEDCF5')
  expect(await read(p)).toEqual(start)
  await p.keyboard.press('b')
  await button(p, '스포이트 도구').click()
  await expect(button(p, '스포이트 도구')).toHaveAttribute('aria-pressed', 'true')
})
