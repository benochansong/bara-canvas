import { test, expect, type Page } from '@playwright/test'
import { button, menu } from './helpers'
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

async function drag(p: Page, x: number, y: number, u: number, v: number) {
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(u, v, { steps: 10 })
  await p.mouse.up()
}

test('Filter shortcuts, Alt, first smudge motion, Escape and deterministic history', async ({
  page: p,
}) => {
  await setup(p)
  const bar = p.locator('.rt-bar'),
    { x, y } = await area(p)
  const before = await read(p)
  await p.mouse.move(x + 250, y + 150)
  await p.mouse.down()
  await p.mouse.move(x + 280, y + 150)
  await p.keyboard.press('Escape')
  await p.mouse.up()
  expect(await read(p)).toEqual(before)
  await p.mouse.click(x + 250, y + 150)
  await expect.poll(async () => (await read(p)).pixel[0]).toBeGreaterThan(70)
  const first = await read(p, 249, 149)
  await p.keyboard.down('Alt')
  await p.mouse.click(x + 250, y + 150)
  await p.keyboard.up('Alt')
  await expect
    .poll(async () => (await read(p, 249, 149)).pixel[0])
    .toBeLessThan(Number(first.pixel[0]))
  await p.keyboard.press('Shift+k')
  await expect(bar.getByLabel('Tool', { exact: true })).toHaveValue('fbSharpen')
  await p.keyboard.press('Shift+k')
  await expect(bar.getByLabel('Tool', { exact: true })).toHaveValue('fbSmudge')
  const left = await read(p, 160, 75)
  await p.mouse.click(x + 160, y + 75)
  expect(await read(p, 160, 75)).toEqual(left)
  await drag(p, x + 130, y + 75, x + 170, y + 75)
  await expect.poll(async () => (await read(p, 160, 75)).pixel[0]).toBeGreaterThan(100)
  const after = await read(p, 160, 75)
  await bar.getByLabel('Strength', { exact: true }).fill('80')
  await p.mouse.move(x + 160, y + 75)
  await p.keyboard.press('Enter')
  await p.keyboard.press('Tab')
  await p.keyboard.press('Control+z')
  await expect.poll(() => read(p, 160, 75)).toEqual(left)
  await p.keyboard.press('Control+Shift+z')
  await expect.poll(() => read(p, 160, 75)).toEqual(after)
  await p.keyboard.down('Alt')
  const last = await area(p)
  await p.mouse.click(last.x + 207, last.y + 150)
  await p.keyboard.up('Alt')
  await expect.poll(async () => (await read(p, 207, 150)).pixel[2]).toBeLessThan(200)
})
for (const [width, height] of [
  [1280, 720],
  [1366, 768],
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
] as const) {
  test('Filter dock and live masks · ' + width, async ({ page: p }) => {
    test.setTimeout(90000)
    await p.setViewportSize({ width, height })
    const errors: string[] = []
    p.on('pageerror', (e) => errors.push(e.message))
    await setup(p)
    await menu(p, 'Window', 'Filter Brush Settings')
    const panel = p.locator('.fb-panel')
    await expect(panel).toBeVisible()
    await panel.getByLabel('Filter output', { exact: true }).selectOption('fbLocal')
    const { x, y } = await area(p)
    await p.mouse.click(x + 250, y + 150)
    await expect.poll(async () => (await read(p)).layers).toBe(3)
    const a = await read(p)
    expect(a.pixel[0]).toBeGreaterThan(70)
    await panel.getByRole('spinbutton', { name: 'Strength', exact: true }).fill('95')
    await panel.getByText('Apply Filter Settings').click()
    await expect.poll(async () => (await read(p)).pixel[0]).toBeGreaterThan(Number(a.pixel[0]))
    const ref = await read(p)
    for (const mode of ['fbDetailMap', 'fbEdgeMap', 'rtShowMask']) {
      await panel.getByLabel('View', { exact: true }).selectOption(mode)
      await expect
        .poll(() =>
          p.locator('.rt-screen').evaluate((c) => {
            const a = c as HTMLCanvasElement
            return a.getContext('2d')!.getImageData(a.width / 2, a.height / 2, 1, 1).data[3]
          }),
        )
        .toBe(255)
    }
    await p.getByLabel('Language', { exact: true }).first().selectOption('ko')
    await expect(panel.getByLabel('필터 출력', { exact: true })).toHaveValue('fbLocal')
    await panel.evaluate((v) => (v.scrollTop = 0))
    await p.screenshot({ path: '.tmp/fb-' + width + '.png' })
    for (const locator of [panel, p.locator('.rt-bar')])
      expect(await locator.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    expect(await read(p)).toEqual(ref)
    expect(errors).toEqual([])
  })
}
