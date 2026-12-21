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
    g.fillStyle = '#53b97a'
    g.fillRect(22, 20, 156, 160)
    g.fillStyle = '#ff8822'
    g.fillRect(100, 20, 78, 160)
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
  await p.keyboard.press('s')
  await expect(p.locator('.cl-bar')).toContainText('Source Not Set')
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
test('S, Alt source, clone preview, overlap, cancellation, straight clone and ordinary eyedropper', async ({
  page: p,
}) => {
  await setup(p)
  const { x, y } = await area(p),
    initial = await read(p)
  await p.mouse.click(x + 300, y + 150)
  await expect(p.locator('.br-warning')).toContainText('Alt-click')
  await p.keyboard.down('Alt')
  await p.mouse.click(x + 85, y + 65)
  await p.keyboard.up('Alt')
  await p.mouse.move(x + 300, y + 150)
  await expect(p.locator('.cl-ghost')).toBeVisible()
  await expect(p.locator('.cl-marker')).toHaveText('1')
  expect(await read(p)).toEqual(initial)
  await p.mouse.click(x + 300, y + 150)
  await expect.poll(() => read(p)).toMatchObject({ n: initial.n + 1, pixel: [83, 185, 122, 255] })
  await p.mouse.click(x + 340, y + 150)
  await expect
    .poll(() => read(p, 340, 150))
    .toMatchObject({ n: initial.n + 2, pixel: [255, 136, 34, 255] })
  await p.mouse.move(x + 330, y + 205)
  await p.mouse.down()
  await p.mouse.move(x + 346, y + 223, { steps: 8 })
  await p.keyboard.press('Escape')
  await p.mouse.up()
  expect(await read(p, 330, 205)).toMatchObject({ ...initial, n: initial.n + 2 })
  await p.keyboard.down('Shift')
  await p.mouse.click(x + 341, y + 202)
  await p.keyboard.up('Shift')
  await expect
    .poll(() => read(p, 340, 177))
    .toMatchObject({ n: initial.n + 3, pixel: [255, 136, 34, 255] })
  await p.keyboard.press('Control+z')
  await expect.poll(() => read(p, 340, 177)).toMatchObject({ ...initial, n: initial.n + 2 })
  await p.keyboard.press('Control+Shift+z')
  await p.keyboard.press('BracketRight')
  await expect(p.locator('.cl-bar').getByRole('spinbutton', { name: 'Size' })).toHaveValue('55')
  await p.keyboard.press('b')
  await expect(p.locator('.cl-ghost')).toHaveCount(0)
  await p.keyboard.down('Alt')
  await p.mouse.click(x + 128, y + 80)
  await p.keyboard.up('Alt')
  await p.mouse.click(x + 218, y + 220)
  await expect
    .poll(() => read(p, 218, 220))
    .toMatchObject({ n: initial.n + 4, pixel: [255, 136, 34, 255] })
})
test('Clone Source dock, retouch, slots, language, keyboard offset and display sizes', async ({
  page: p,
}) => {
  test.setTimeout(85000)
  await setup(p)
  await menu(p, 'Window', 'Clone Source')
  const dock = p.locator('.cl-panel'),
    bar = p.locator('.cl-bar')
  await expect(dock.locator('.cl-slots button')).toHaveCount(5)
  await dock.getByLabel('Non-Destructive Mode').selectOption('clRetouch')
  await expect(bar.getByLabel('Sample')).toHaveValue('clBelow')
  const { x, y } = await area(p)
  await p.keyboard.down('Alt')
  await p.mouse.click(x + 72, y + 72)
  await p.keyboard.up('Alt')
  await dock.getByLabel('Copy to Slot').selectOption('1')
  await dock.getByRole('button', { name: 'Source 2', exact: true }).click()
  await dock.getByRole('button', { name: '90°', exact: true }).click()
  await dock.getByRole('button', { name: 'Flip Horizontal' }).click()
  await dock.getByLabel('Scale Width').fill('200')
  await dock.getByLabel('Overlay Blend Mode').selectOption('difference')
  await dock.getByLabel('Clipped', { exact: true }).uncheck()
  await p.mouse.move(x + 300, y + 150)
  await expect(p.locator('.cl-ghost')).toHaveCSS('mix-blend-mode', 'difference')
  await dock.getByRole('button', { name: 'Source 1', exact: true }).click()
  await expect(dock.getByRole('spinbutton', { name: 'Rotation' })).toHaveValue('0')
  await p.keyboard.press('ArrowRight')
  await expect(dock.getByLabel('Horizontal Offset')).toHaveValue('1')
  await p.mouse.click(x + 300, y + 150)
  await expect.poll(() => read(p)).toMatchObject({ layers: 3, pixel: [83, 185, 122, 255] })
  await p.keyboard.press('Control+z')
  await expect.poll(() => read(p)).toMatchObject({ layers: 2, pixel: [0, 0, 0, 0] })
  await p.keyboard.press('Control+Shift+z')
  for (const lang of ['ko', 'en']) {
    await p.evaluate(async (lang) => {
      const k = '/src/i18n/index.ts'
      ;(await import(k)).setLanguage(lang)
    }, lang)
    await expect(dock).toContainText(lang === 'ko' ? '정렬 유지' : 'Aligned')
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
  await dock.getByRole('button', { name: 'Source 2', exact: true }).click()
  await expect(dock.getByRole('spinbutton', { name: 'Rotation' })).toHaveValue('90')
  await dock.getByRole('button', { name: 'Clear All Sources' }).click()
  await expect(bar).toContainText('Source Not Set')
})
test('Pointer cancellation, lost capture and window blur leave no pixels or history', async ({
  page: p,
}) => {
  await setup(p)
  const { x, y } = await area(p),
    initial = await read(p)
  await p.keyboard.down('Alt')
  await p.mouse.click(x + 75, y + 67)
  await p.keyboard.up('Alt')
  for (const kind of ['pointercancel', 'lostpointercapture', 'blur']) {
    await p.mouse.move(x + 300, y + 150)
    await p.mouse.down()
    await p.mouse.move(x + 315, y + 150, { steps: 5 })
    await p.locator('.paint-canvas').evaluate((el, k) => {
      if (k === 'blur') window.dispatchEvent(new Event('blur'))
      else
        el.dispatchEvent(new PointerEvent(k, { pointerId: 1, bubbles: true, pointerType: 'mouse' }))
    }, kind)
    await p.mouse.up()
    expect(await read(p)).toEqual(initial)
  }
})
