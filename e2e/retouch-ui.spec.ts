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
    g.fillStyle = '#000'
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
  await p.keyboard.press('o')
  await expect(p.locator('.rt-bar')).toContainText('Retouch Settings')
}
async function read(p: Page, x = 207, y = 150) {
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

test('Retouch shortcuts, direction held through pen up, cancellation, line, erase and edit', async ({
  page: p,
}) => {
  await setup(p)
  const bar = p.locator('.rt-bar')
  const { x, y } = await area(p)
  const before = await read(p)
  await p.keyboard.press('5')
  await expect(bar.getByLabel('Exposure')).toHaveValue('50')
  await p.mouse.click(x + 207, y + 150)
  await expect.poll(async () => (await read(p)).pixel[0]).toBeGreaterThan(100)
  const first = await read(p)
  await p.keyboard.down('Alt')
  await p.mouse.move(x + 207, y + 150)
  await p.mouse.down()
  await p.keyboard.up('Alt')
  await p.mouse.move(x + 214, y + 154)
  await p.mouse.up()
  await expect.poll(async () => (await read(p)).pixel[0]).toBeLessThan(Number(first.pixel[0]))
  await p.keyboard.press('Control+z')
  await expect.poll(() => read(p)).toEqual(first)
  await p.keyboard.press('Control+z')
  await expect.poll(() => read(p)).toEqual(before)
  await p.mouse.down()
  await p.mouse.move(x + 234, y + 150)
  await p.keyboard.press('Escape')
  await p.mouse.up()
  expect(await read(p)).toEqual(before)
  await p.keyboard.press('Shift+o')
  await expect(bar.getByLabel('Tool', { exact: true })).toHaveValue('rtBurn')
  await p.keyboard.press('Shift+o')
  await expect(bar.getByLabel('Tool', { exact: true })).toHaveValue('rtSponge')
  await bar.getByLabel('Mode', { exact: true }).selectOption('rtDesaturate')
  await bar.getByLabel('Output', { exact: true }).selectOption('rtMask')
  await bar.getByLabel('Adjustment Strength').fill('100')
  await bar.getByLabel('Flow', { exact: true }).fill('100')
  await p.mouse.click(x + 207, y + 150)
  await expect.poll(async () => (await read(p)).layers).toBe(3)
  const sponge = await read(p)
  expect(Math.abs(Number(sponge.pixel[0]) - Number(sponge.pixel[2]))).toBeLessThan(3)
  await p.keyboard.down('Shift')
  await p.mouse.click(x + 382, y + 150)
  await p.keyboard.up('Shift')
  await expect.poll(async () => (await read(p, 300)).n).toBe(sponge.n + 1)
  expect((await read(p, 340)).pixel[0]).toBeGreaterThan(100)
  await bar.getByLabel('Retouch Settings').click()
  const panel = p.locator('.rt-panel')
  await panel.getByText('Erase Mask', { exact: true }).click()
  const q = await area(p)
  await p.mouse.click(q.x + 207, q.y + 150)
  await expect.poll(async () => (await read(p)).pixel).toEqual(before.pixel)
  await p.keyboard.press('Control+z')
  await expect.poll(async () => (await read(p)).pixel).toEqual(sponge.pixel)
  await panel.getByText('Reset Adjustment Mask').click()
  await expect.poll(async () => (await read(p)).pixel).toEqual(before.pixel)
})
for (const [width, height] of [
  [1280, 720],
  [1366, 768],
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
] as const) {
  test('Retouch workspace · ' + width, async ({ page: p }) => {
    test.setTimeout(90000)
    await p.setViewportSize({ width, height })
    await setup(p)
    await menu(p, 'Window', 'Retouch Settings')
    const panel = p.locator('.rt-panel')
    await expect(panel).toBeVisible()
    await panel.getByText('Advanced', { exact: true }).click()
    await panel.getByLabel('Output', { exact: true }).selectOption('rtGray')
    const b = await area(p)
    await drag(p, b.x + 207, b.y + 150, b.x + 226, b.y + 150)
    await expect.poll(async () => (await read(p)).layers).toBe(3)
    const start = await read(p)
    expect(start.pixel[0]).toBeGreaterThan(100)
    await panel.getByRole('spinbutton', { name: 'Exposure', exact: true }).fill('90')
    await panel.getByText('Apply Settings to Layer').click()
    await expect.poll(async () => (await read(p)).pixel[0]).toBeGreaterThan(Number(start.pixel[0]))
    await panel.getByLabel('View', { exact: true }).selectOption('rtVertical')
    const grip = p.locator('.rt-divider')
    await expect(grip).toBeVisible()
    const box = (await grip.boundingBox())!
    await drag(p, box.x + 6, box.y + 120, box.x + 60, box.y + 120)
    await expect(panel.getByRole('spinbutton', { name: 'Divider' })).not.toHaveValue('50')
    await panel.getByText('Histogram', { exact: true }).click()
    await expect(panel.locator('.rt-chart')).toBeVisible()
    await panel.getByLabel('Clipping Warning', { exact: true }).check()
    await panel.getByLabel('Newly Clipped Only').check()
    await panel.getByLabel('RGB Channel Clipping').check()
    const ref = await read(p)
    await panel.getByLabel('View', { exact: true }).selectOption('rtShowMask')
    await expect(p.locator('.rt-screen')).toBeVisible()
    await p.getByLabel('Language', { exact: true }).first().selectOption('ko')
    await expect(panel.getByText('보정 전후 비교', { exact: true })).toBeVisible()
    await expect(panel.getByLabel('출력', { exact: true })).toHaveValue('rtGray')
    await panel.evaluate((v) => (v.scrollTop = 0))
    await p.screenshot({ path: '.tmp/rt-' + width + '.png' })
    for (const locator of [panel, p.locator('.rt-bar')])
      expect(await locator.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    expect(await read(p)).toEqual(ref)
  })
}
