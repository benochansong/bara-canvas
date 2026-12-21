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
  await p.keyboard.press('j')
  await expect(p.locator('.hl-bar')).toContainText('Healing Settings')
}
async function read(p: Page, x = 300, y = 150) {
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

test('J targets an aligned source, Shift+J auto repairs, one history per click', async ({
  page: p,
}) => {
  await setup(p)
  const { x, y } = await area(p),
    base = await read(p)
  await p.mouse.click(x + 300, y + 150)
  await expect(p.locator('.br-warning')).toContainText('Alt-click')
  await p.keyboard.down('Alt')
  await p.mouse.click(x + 86, y + 70)
  await p.keyboard.up('Alt')
  await p.mouse.move(x + 300, y + 150)
  await expect(p.locator('.cl-ghost')).toBeVisible()
  await p.mouse.click(x + 300, y + 150)
  await expect.poll(async () => (await read(p)).n).toBe(base.n + 1)
  const { pixel } = await read(p)
  expect(Number(pixel[0])).toBeGreaterThan(90)
  expect(Number(pixel[0])).toBeLessThan(134)
  await p.keyboard.press('Control+z')
  await expect.poll(() => read(p)).toEqual(base)
  await p.keyboard.press('Shift+j')
  await expect(p.locator('.hl-bar').getByLabel('Size', { exact: true })).toHaveValue('25')
  await p.mouse.click(x + 300, y + 150)
  await expect.poll(() => read(p)).toMatchObject({ pixel: [100, 150, 200, 255], n: base.n + 1 })
  await p.keyboard.press('Control+z')
  await expect.poll(() => read(p)).toEqual(base)
  await p.keyboard.press('Control+Shift+z')
  await expect.poll(() => read(p)).toMatchObject({ pixel: [100, 150, 200, 255] })
  await p.keyboard.press('s')
  await expect(p.locator('.hl-bar')).toHaveCount(0)
  await expect(p.locator('.cl-bar')).toContainText('Texture')
})
test('Candidate previews, retry, map, cancel, nondestructive commit, languages and five sizes', async ({
  page: p,
}) => {
  test.setTimeout(90000)
  await setup(p)
  await p.keyboard.press('Shift+j')
  await menu(p, 'Window', 'Healing Settings')
  const dock = p.locator('.hl-panel'),
    bar = p.locator('.hl-bar')
  await dock.getByLabel('Non-Destructive Mode').selectOption('hlRetouch')
  await dock.getByLabel('Preview Before Applying').check()
  const { x, y } = await area(p),
    base = await read(p)
  await p.mouse.click(x + 300, y + 150)
  await expect(dock.locator('.hl-candidates button')).toHaveCount(3)
  await dock.getByRole('button', { name: 'Next Candidate' }).click()
  await dock.getByLabel('Preview', { exact: true }).selectOption('hlConfidence')
  await expect(p.locator('.hl-preview')).toBeVisible()
  expect(await read(p)).toEqual(base)
  await dock.getByRole('button', { name: 'Retry Healing' }).click()
  await expect(dock.locator('.hl-candidates button')).toHaveCount(3)
  await p.keyboard.press('Escape')
  await expect(p.locator('.hl-preview')).toHaveCount(0)
  expect(await read(p)).toEqual(base)
  await p.mouse.click(x + 300, y + 150)
  await expect(dock.locator('.hl-candidates button')).toHaveCount(3)
  await p.keyboard.press('Enter')
  await expect
    .poll(() => read(p))
    .toMatchObject({ layers: 3, n: base.n + 1, pixel: [100, 150, 200, 255] })
  await p.keyboard.press('Control+z')
  await expect.poll(() => read(p)).toEqual(base)
  await p.keyboard.press('Control+Shift+z')
  await expect.poll(() => read(p)).toMatchObject({ layers: 3, pixel: [100, 150, 200, 255] })
  for (const lang of ['ko', 'en']) {
    await p.evaluate(async (lang) => {
      const k = '/src/i18n/index.ts'
      ;(await import(k)).setLanguage(lang)
    }, lang)
    await expect(dock).toContainText(lang === 'ko' ? '복원 설정' : 'Healing Settings')
    for (const [width, height] of [
      [1280, 720],
      [1366, 768],
      [1920, 1080],
      [2560, 1440],
      [3840, 2160],
    ] as const) {
      await p.setViewportSize({ width, height })
      await expect(bar.locator('button').last()).toBeInViewport()
      await expect(dock).toBeInViewport()
      expect(await dock.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(4)
    }
  }
})
test('Escape, pointer cancellation and switching tools discard provisional masks', async ({
  page: p,
}) => {
  await setup(p)
  await p.keyboard.press('Shift+j')
  const { x, y } = await area(p),
    base = await read(p)
  for (const action of ['Escape', 'pointercancel', 'b']) {
    await p.mouse.move(x + 300, y + 150)
    await p.mouse.down()
    await p.mouse.move(x + 280, y + 150, { steps: 3 })
    await expect(p.locator('.hl-preview')).toBeVisible()
    if (action === 'pointercancel')
      await p
        .locator('.stage canvas.paint-canvas')
        .first()
        .dispatchEvent('pointercancel', { pointerId: 1 })
    else await p.keyboard.press(action)
    await p.mouse.up()
    await expect(p.locator('.hl-preview')).toHaveCount(0)
    expect(await read(p)).toEqual(base)
  }
})
