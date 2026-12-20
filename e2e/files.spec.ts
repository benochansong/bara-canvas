import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
import { fixture, menu, button } from './helpers'
import { detect } from '../src/engines/file/detection'
import { writePsd, type Layer } from 'ag-psd'
const input = (p: Page) => p.locator('input[type=file]').first()
const d = (p: Page) => p.getByRole('dialog')
const field = (p: Page, name: string) => d(p).getByLabel(name, { exact: true })
const format = (p: Page, value: string) => field(p, 'Format').selectOption(value)
async function fileCommand(p: Page, title: string, section = 'Export') {
  await button(p, 'File').click()
  await p.getByRole('menuitem', { name: new RegExp('^' + section + '\\s+›') }).click()
  await p.getByRole('menuitem').filter({ hasText: title }).first().click()
}
async function get(p: Page, action = 'Export Image') {
  const dl = p.waitForEvent('download')
  await d(p).getByRole('button', { name: action, exact: true }).click()
  const file = await dl
  return { name: file.suggestedFilename(), buffer: await readFile(await file.path()) }
}
async function open(p: Page, f = 'png') {
  await input(p).setInputFiles(await fixture(p, f))
  await expect(p.locator('.layer')).toHaveCount(2)
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true }),
  )
  await page.goto('/')
})
test('A/C/J · JPEG resize, PNG reopen, comparison preview, presets and cancellation', async ({
  page: p,
}) => {
  await open(p, 'jpeg')
  await p.keyboard.press('Control+Alt+i')
  await field(p, 'Width').fill('120')
  await button(p, 'Apply').click()
  await expect(p.locator('.status')).toContainText('120 × 80')
  await p.keyboard.press('Control+Alt+Shift+s')
  const file = await get(p)
  expect(detect(new Uint8Array(file.buffer))).toMatchObject({
    format: 'png',
    width: 120,
    height: 80,
  })
  await input(p).setInputFiles({ ...file, mimeType: 'image/png' })
  await expect(p.locator('.tabs span')).toHaveCount(2)
  await fileCommand(p, 'Export As')
  await format(p, 'jpeg')
  await field(p, 'Quality preset').selectOption('mediumQ')
  await field(p, 'Compare').selectOption('sideBySide')
  await expect(d(p).locator('canvas:visible')).toHaveCount(2)
  await d(p).locator('summary').filter({ hasText: 'Save Preset' }).click()
  await field(p, 'Preset name').fill('샘플')
  await button(p, 'Save Preset').click()
  await expect(field(p, 'Preset')).toContainText('샘플')
  const info = await d(p).locator('.compare strong').innerText()
  const jpg = await get(p)
  expect(jpg.buffer.length).toBe(+info.replace(/,/g, ''))
  expect(detect(new Uint8Array(jpg.buffer)).format).toBe('jpeg')
  await p.evaluate(() =>
    Object.defineProperty(window, 'showSaveFilePicker', {
      value: async () => {
        throw new DOMException('cancel', 'AbortError')
      },
    }),
  )
  await menu(p, 'File', 'Export Image')
  await button(p, 'Save to file…').click()
  await expect(d(p).locator('footer')).toContainText(/ancel/)
  await button(p, 'Cancel').click()
  await input(p).setInputFiles({
    ...jpg,
    buffer: jpg.buffer.subarray(0, 45),
    mimeType: 'image/jpeg',
  })
  await expect(p.getByRole('alert')).toContainText(jpg.name)
  await expect(p.locator('.layer')).toHaveCount(2)
  await expect(p.locator('.status')).toContainText('120 × 80')
})
test('B/E · transparent WebP, selected bounds, trim ten files with duplicate names', async ({
  page: p,
}) => {
  await open(p)
  await button(p, 'Duplicate Layer').click()
  const number = p.getByRole('spinbutton', { name: 'Opacity' })
  await number.fill('50')
  await number.press('Enter')
  await fileCommand(p, 'Export Selected Layers')
  await field(p, 'Bounds').selectOption('trimBounds')
  const selected = await get(p)
  expect(detect(new Uint8Array(selected.buffer)).width).toBe(24)
  for (let i = 0; i < 8; i++) await button(p, 'Duplicate Layer').click()
  await fileCommand(p, 'Layers to Files')
  await field(p, 'Bounds').selectOption('trimBounds')
  await button(p, 'Start').click()
  await expect(d(p).locator('.queued-file small')).toHaveCount(10, { timeout: 20000 })
  const zip = unzipSync((await get(p, 'Download ZIP')).buffer)
  expect(Object.keys(zip)).toHaveLength(10)
  for (const b of Object.values(zip)) expect(detect(new Uint8Array(b)).width).toBe(24)
  await d(p).getByRole('button', { name: 'Close', exact: true }).last().click()
  await menu(p, 'File', 'Export Image')
  await format(p, 'webp')
  await field(p, 'Lossless').check()
  const webp = await get(p)
  await input(p).setInputFiles({ ...webp, mimeType: 'image/webp' })
  await expect(p.locator('.layer')).toHaveCount(2)
  const alpha = await p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { current, useWorkspace } = await load('/src/stores/workspace.ts')
    const { render } = await load('/src/engines/file/output.ts')
    return render(current(useWorkspace.getState()).doc).getImageData(40, 7, 1, 1).data[3]
  })
  expect(alpha).toBe(0)
})
test('D · PSD with five colors, group, hidden layer, unsupported clipping, edit, native project reopen', async ({
  page: p,
}) => {
  const pixel = (i: number) => ({
    width: 8,
    height: 6,
    data: Uint8ClampedArray.from({ length: 8 * 6 * 4 }, (_, j) =>
      j % 4 === 3 ? 255 : (i * 73 + (j % 4) * 50) % 256,
    ),
  })
  const layers: Layer[] = Array.from({ length: 5 }, (_, i) => ({
    name: '레이어' + i,
    left: i * 5 - 2,
    top: i * 2,
    imageData: pixel(i),
    hidden: i === 2,
    opacity: i === 4 ? 0.5 : 1,
    clipping: i === 1,
  }))
  const data = writePsd(
    {
      width: 40,
      height: 30,
      children: [{ name: '그룹', children: layers.slice(0, 2) }, ...layers.slice(2)],
      imageData: { width: 40, height: 30, data: new Uint8ClampedArray(40 * 30 * 4) },
    },
    { noBackground: true },
  )
  await input(p).setInputFiles({
    name: '샘플.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: Buffer.from(data),
  })
  await expect(d(p)).toContainText('clipping')
  await expect(d(p)).toContainText('Different pixels')
  await field(p, 'Source file').selectOption('both')
  await button(p, 'Open').click()
  await expect(p.locator('.layer')).toHaveCount(2)
  await p.locator('.tabs span').first().click()
  await expect(p.locator('.layer')).toHaveCount(6)
  await p.keyboard.press('v')
  await p.keyboard.press('ArrowLeft')
  await p
    .locator('input[type=file]')
    .last()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.layer')).toHaveCount(7)
  await p.keyboard.press('Control+s')
  const project = await get(p, 'Download')
  await button(p, 'File saved').click()
  await expect(p.locator('.file-progress')).toHaveCount(0)
  await input(p).setInputFiles({ ...project, mimeType: 'application/octet-stream' })
  await expect(p.locator('.tabs span')).toHaveCount(3)
  await expect(p.locator('.layer')).toHaveCount(7)
  await expect(p.locator('.layer').last()).toContainText('레이어0')
})
test('F · convert twenty files, cancel, retry and isolate a damaged item', async ({ page: p }) => {
  test.setTimeout(90000)
  const png = await fixture(p)
  await fileCommand(p, 'Batch Export', 'Automate')
  await d(p)
    .locator('input[type=file]')
    .setInputFiles([
      ...Array.from({ length: 20 }, () => ({ ...png, name: '일괄.png' })),
      { ...png, buffer: png.buffer.subarray(0, 43) },
    ])
  await format(p, 'webp')
  await field(p, 'Output').selectOption('maxSize')
  await button(p, 'Start').click()
  await button(p, 'Cancel').click()
  await expect(button(p, 'Start')).toBeEnabled()
  await button(p, 'Start').click()
  await expect(button(p, 'Retry failed')).toBeEnabled({ timeout: 60000 })
  const data = unzipSync((await get(p, 'Download ZIP')).buffer)
  expect(Object.keys(data)).toHaveLength(20)
  for (const bytes of Object.values(data))
    expect(detect(new Uint8Array(bytes))).toMatchObject({
      format: 'webp',
      width: 1024,
      height: 683,
    })
  await button(p, 'Retry failed').click()
  await expect(button(p, 'Retry failed')).toBeEnabled()
})
test('G/H · safe high resolution SVG to PNG, ICO chooser and blocked active content', async ({
  page: p,
}) => {
  const svg = (body: string) => ({
    name: 'icon.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">' + body + '</svg>',
    ),
  })
  const remote: string[] = []
  p.on('request', (r) => {
    if (r.url().startsWith('https://')) remote.push(r.url())
  })
  await input(p).setInputFiles(
    svg(
      '<defs><linearGradient id="g"><stop stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient><clipPath id="clip"><circle cx="16" cy="16" r="12"/></clipPath></defs><path clip-path="url(#clip)" fill="url(#g)" d="M0 0H32V32H0Z"/><text x="5" y="17">A</text>',
    ),
  )
  await field(p, 'Width').fill('2048')
  await button(p, 'Open').click()
  await expect(p.locator('.status')).toContainText('2048 × 2048')
  await menu(p, 'File', 'Export Image')
  const png = await get(p)
  expect(detect(new Uint8Array(png.buffer))).toMatchObject({ alpha: true, width: 2048 })
  await menu(p, 'File', 'Export Image')
  await format(p, 'ico')
  const ico = await get(p)
  expect(detect(new Uint8Array(ico.buffer)).pages?.map((i) => i.width)).toEqual([
    16, 24, 32, 48, 64, 128, 256,
  ])
  await input(p).setInputFiles({ ...ico, mimeType: 'image/x-icon' })
  await field(p, 'Page or icon').selectOption('5')
  await button(p, 'Open').click()
  await expect(p.locator('.status')).toContainText('128 × 128')
  await input(p).setInputFiles(
    svg('<image href="https://example.invalid/icon"/><script>0</script>'),
  )
  await expect(p.getByRole('alert')).toContainText('unsafe')
  expect(remote).toEqual([])
})
test('H · four asset intents, actual alpha, ZIP dimensions and manifest', async ({ page: p }) => {
  await open(p)
  await button(p, 'Duplicate Layer').click()
  await p.keyboard.press('Control+g')
  await fileCommand(p, 'BARA ENGINE Assets')
  await field(p, 'Square padding').check()
  for (const [index, type] of ['colorTexture', 'sprite', 'appIcon', 'uiTexture'].entries()) {
    await field(p, 'Asset type').selectOption(type)
    await field(p, 'Texture resolution').selectOption(['1024', '256', '128', '64'][index]!)
    await button(p, 'Add to package').click()
    await expect(d(p).locator('.queued-file small')).toHaveCount(index + 1, { timeout: 10000 })
  }
  const zip = unzipSync((await get(p, 'Download ZIP')).buffer)
  const { assets } = JSON.parse(strFromU8(zip['GameAssets/manifest.json']!))
  expect(assets).toHaveLength(4)
  for (const [i, item] of assets.entries()) {
    const n = [1024, 256, 128, 64][i]
    const h = detect(new Uint8Array(zip['GameAssets/' + item.path]!))
    expect(item).toMatchObject({ width: n, height: n, alpha: true, format: 'png' })
    expect(h).toMatchObject({
      width: item.width,
      height: item.height,
      alpha: item.alpha,
      format: item.format,
    })
  }
})
