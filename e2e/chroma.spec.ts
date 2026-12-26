import { test, expect, type Page } from '@playwright/test'
import { button, menu } from './helpers'
import { mkdir } from 'node:fs/promises'
async function setup(page: Page, width = 640, height = 400) {
  await page.goto('/')
  await button(page, 'File').waitFor()
  await page.evaluate(
    async ({ width, height }) => {
      const load = (s: string) => import('/src/' + s + '.ts')
      const w = (await load('stores/workspace')).useWorkspace.getState()
      w.add(
        (await load('core/document/model')).createDocument({
          width,
          height,
          name: 'Chroma 51',
          background: 'transparent',
          color: '',
        }),
      )
      w.perform({ kind: 'newLayer' })
      w.zoom(1)
    },
    { width, height },
  )
  await page.keyboard.press('b')
  await expect(page.locator('.br-options')).toBeVisible()
  const r = (await page.locator('.stage canvas').first().boundingBox())!
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
}
async function snapshot(p: Page, key: string) {
  await mkdir('.tmp/chroma51', { recursive: true })
  await p.screenshot({ path: '.tmp/chroma51/' + key + '.png' })
}
const foreground = (p: Page) => p.locator('.br-swatches button').first()
const picker = (p: Page) => p.locator('.bc-picker')
test('A · 56,57,58,59 live HEX and RGB, cancel, apply, ink, native round trip', async ({
  page: p,
}) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  const { x, y } = await setup(p)
  await foreground(p).click()
  const dialog = picker(p),
    h = dialog.getByLabel('HEX', { exact: true }),
    ok = dialog.locator('.primary')
  await h.fill('#12')
  await expect(ok).toBeDisabled()
  await h.fill('#FF0000')
  await expect(dialog.locator('[data-model=rgb] input').first()).toHaveValue('255')
  await expect(dialog.locator('[data-model=hsv] input').nth(1)).toHaveValue('100')
  await dialog.locator('[data-model=rgb] input').first().fill('128')
  await expect(h).toHaveValue('#800000')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(foreground(p)).toHaveCSS('background-color', 'rgb(0, 0, 0)')
  await foreground(p).click()
  await h.fill('')
  await h.pressSequentially('#ff0000')
  await expect(dialog.locator('input[type=range]').last()).toHaveValue('100')
  await ok.click()
  await p.mouse.click(x, y)
  const result = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const t = (await load('services/selection')).getTab()
    const { render } = await load('engines/file/output')
    const pixel = (d: typeof t.doc) => Array.from(render(d).getImageData(320, 200, 1, 1).data)
    const { serialize, deserialize } = await load('engines/file/project/io'),
      signal = new AbortController().signal
    const saved = await serialize(t.doc, t.view, signal)
    const fresh = await deserialize(saved.file, signal)
    return [pixel(t.doc), pixel(fresh.doc)]
  })
  expect(result).toEqual([
    [255, 0, 0, 255],
    [255, 0, 0, 255],
  ])
  expect(errors).toEqual([])
})
test('B F · color coordinates, gamut, field, localization, history and responsive screens', async ({
  page: p,
}) => {
  test.setTimeout(95000)
  await setup(p)
  await menu(p, 'Window', 'Color Studio')
  const d = picker(p),
    h = d.getByLabel('HEX', { exact: true })
  await h.fill('#3366CC')
  const m = d.getByLabel('Color model', { exact: true })
  for (const model of ['rgb', 'hsl', 'lab', 'oklab', 'oklch', 'rgb', 'hwb', 'xyz', 'lch']) {
    await m.selectOption(model)
    await expect(h).toHaveValue('#3366CC')
  }
  await m.selectOption('oklch')
  await d.locator('[data-model=oklch] input').nth(1).fill('0.54')
  await expect(d).toContainText('Out of gamut')
  await expect(d).toContainText('→ sRGB')
  const result = await h.inputValue()
  expect(result).toMatch(/^#[A-F0-9]{6}$/)
  await snapshot(p, 'gamut')
  await m.selectOption('hsv')
  await h.fill('#00CCFF')
  await d.locator('.bc-field').focus()
  await p.keyboard.press('ArrowLeft')
  await expect(h).not.toHaveValue('#00CCFF')
  await h.fill('#00CCFF')
  await d.getByTitle('Add to Swatches').click()
  await d.getByLabel('Copy format').selectOption('rgb')
  await expect(d.getByLabel('Color value')).toHaveValue('rgb(0 204 255)')
  await d.getByLabel('Copy format').selectOption('sRGB 0–1')
  await expect(d.getByLabel('Color value')).toHaveValue('0, 0.8, 1')
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1920, 1080],
    [2560, 1440],
    [3840, 2160],
  ] as const) {
    await p.setViewportSize({ width, height })
    for (const lang of ['en', 'ko']) {
      await p.evaluate(async (lang) => {
        const i = 'i18n'
        ;(await import('/src/' + i + '/index.ts')).setLanguage(lang)
      }, lang)
      await expect(h).toHaveValue('#00CCFF')
      expect(await d.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1)
      expect(
        await d.locator('.bc-columns').evaluate((e) => e.scrollWidth - e.clientWidth),
      ).toBeLessThanOrEqual(2)
      expect(
        await d.locator('.primary').evaluate((e) => e.getBoundingClientRect().bottom < innerHeight),
      ).toBeTruthy()
      if (width === 1280 || width === 1920) await snapshot(p, 'picker-' + lang + width)
    }
  }
  await d.locator('.primary').click()
  await p.reload()
  await p.waitForSelector('.start')
  expect(
    await p.evaluate(async () => {
      const s = 'stores/chroma'
      const lib = (await import('/src/' + s + '.ts')).library()
      return [lib.history.length, lib.swatches.at(-1).name]
    }),
  ).toEqual([1, '#00CCFFFF'])
})
test('D · fill, stroke and transparent 1024 UI PNG', async ({ page: p }) => {
  await setup(p, 1024, 1024)
  await p.locator('.toolbar').getByRole('button', { name: 'Shape Tool', exact: true }).click()
  const d = p.locator('dialog.artwork')
  await d.locator('input[type=color]').first().fill('#00ccff')
  await d.locator('input[type=color]').last().fill('#7b42ff')
  await d.getByLabel('Stroke (px)').fill('12')
  await d.locator('.primary').click()
  await expect(d).toHaveCount(0)
  const pixels = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const t = (await load('services/selection')).getTab()
    const png = await (
      await load('engines/file/output')
    ).output(
      t.doc,
      (await load('engines/file/registry')).defaults('png', 72),
      new AbortController().signal,
    )
    const bitmap = await createImageBitmap(png.blob),
      c = document.createElement('canvas')
    c.width = bitmap.width
    c.height = bitmap.height
    const g = c.getContext('2d')!
    g.drawImage(bitmap, 0, 0)
    return [c.width, ...[0, 205, 512].map((x) => Array.from(g.getImageData(x, 512, 1, 1).data))]
  })
  expect(pixels).toEqual([1024, [0, 0, 0, 0], [123, 66, 255, 255], [0, 204, 255, 255]])
})
