import { expect, test, type Page } from '@playwright/test'
import { fixture, menu } from './helpers'
const panel = (page: Page) => page.locator('.bl-library')
const btn = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true })
async function open(p: Page) {
  await p.goto('/')
  await menu(p, 'Window', 'Brushes')
  await expect(panel(p)).toBeVisible()
}
test('Brush library size, keyboard, tag search, EN & KO', async ({ page }) => {
  await open(page)
  const root = panel(page)
  await expect(root.locator('.bl-card')).toHaveCount(49)
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1920, 1080],
    [2560, 1440],
    [3840, 2160],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect(btn(page, 'Use Brush')).toBeInViewport()
    await expect(btn(page, 'New Brush')).toBeInViewport()
    expect(await root.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(2)
  }
  await root.getByRole('searchbox').fill('leaf,NATURE')
  await expect(root.locator('.bl-card')).toHaveCount(1)
  await btn(page, 'Leaf Scatter').press('Enter')
  await expect(root).toBeHidden()
  await page.evaluate(async () => {
    const path = '/src/i18n/index.ts'
    ;(await import(path)).setLanguage('ko')
    const lib = '/src/stores/library.ts'
    ;(await import(lib)).openLibrary()
  })
  await expect(btn(page, '나뭇잎 분산')).toBeVisible()
})
test('Image decoding, editor, favorites, rename, duplicate, delete, portable .bbrush, reload and import', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(100000)
  await open(page)
  const root = panel(page),
    pick = (v: string) => btn(page, v).click()
  await pick('New Brush')
  for (const type of ['jpeg', 'webp', 'png']) {
    await root
      .locator('.bl-file input')
      .first()
      .setInputFiles(await fixture(page, type))
    await expect(root.locator('.bl-comparison small').first()).toContainText('48')
    await expect(btn(page, 'Save and Use')).toBeEnabled()
  }
  await root.getByLabel('Brush Name').fill('Scarlet')
  await root.getByLabel('Tags').fill('test, red')
  await pick('Brush Settings')
  await expect(root.getByRole('checkbox', { name: 'Preserve Original Color' })).toBeChecked()
  await pick('Texture')
  await root.getByRole('checkbox', { name: 'Dual Brush' }).check()
  await root.getByRole('checkbox', { name: 'Texture', exact: true }).check()
  await pick('Save Brush')
  await pick('Favorites Scarlet')
  await btn(page, 'Scarlet').click({ button: 'right' })
  await pick('Duplicate')
  await btn(page, 'Scarlet 2').click({ button: 'right' })
  await pick('Rename')
  await root.getByRole('textbox', { name: 'Name' }).fill('Cherry')
  await root.locator('.bl-action .primary').click()
  await btn(page, 'Cherry').click({ button: 'right' })
  await pick('Delete')
  await root.locator('.bl-action .primary').click()
  await expect(btn(page, 'Cherry')).toHaveCount(0)
  await open(page)
  await expect(btn(page, 'Favorites Scarlet')).toHaveAttribute('aria-pressed', 'true')
  await pick('Scarlet')
  await pick('Export Brushes')
  const file = info.outputPath('test.bbrush'),
    download = page.waitForEvent('download')
  await root.locator('.bl-exchange .primary').click()
  await (await download).saveAs(file)
  const p = await browser.newPage()
  try {
    await open(p)
    await btn(p, 'Import Brushes').click()
    await panel(p).locator('input[type=file]').setInputFiles(file)
    await expect(panel(p).locator('.bl-exchange')).toContainText('Scarlet')
    await panel(p).locator('.bl-exchange .primary').click()
    await expect(btn(p, 'Favorites Scarlet')).toHaveAttribute('aria-pressed', 'true')
    await btn(p, 'Scarlet').press('Enter')
    await expect(panel(p)).toBeHidden()
  } finally {
    await p.close()
  }
})
test('Define Brush Preset from an actual selected drawing and apply scattered leaf tips', async ({
  page,
}) => {
  await page.goto('/')
  await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { getTab, apply } = await load('services/selection'),
      a = (await load('stores/workspace')).useWorkspace.getState()
    a.add(
      (await load('core/document/model')).createDocument({
        name: 'Leaf',
        width: 400,
        height: 300,
        background: 'transparent',
      }),
    )
    a.perform({ kind: 'newLayer' })
    a.zoom(1)
    const l = await load('stores/library')
    await l.initialize()
    const { blank } = await load('engines/library/definition'),
      leaf = blank('Leaf')
    leaf.material.shape = 'leaf'
    leaf.settings.size = 72
    await l.saveBrush(leaf, {}, true)
    const s = (await load('services/brush')).begin(getTab())
    s.engine.path.add((await load('engines/brush/input')).point({ x: 75, y: 75 }))
    s.engine.path.finish()
    s.flush()
    if (!s.commit()) throw Error('leaf')
    const { raster } = await load('engines/lasso/raster')
    apply(
      getTab(),
      raster(
        getTab().doc,
        [
          [20, 20],
          [120, 20],
          [120, 120],
          [20, 120],
        ].map(([x, y]) => ({ x, y, k: 'line' })),
        { aa: true, rule: 'evenodd', radius: 0 },
      ),
    )
  })
  await page.locator('.sel-group').click({ button: 'right' })
  await expect(page.locator('.sel-flyout [role=menuitemradio]')).toHaveCount(4)
  await page.locator('.sel-flyout').getByText('Define Brush Preset', { exact: false }).click()
  const root = panel(page)
  await expect(root.locator('.bl-comparison small').first()).toContainText('100')
  await root.getByLabel('Brush Name').fill('Forest')
  await btn(page, 'Brush Settings').click()
  await root.getByRole('checkbox', { name: 'Scattering' }).check()
  await root.getByRole('spinbutton', { name: 'Random Rotation' }).fill('65')
  await root.getByRole('checkbox', { name: 'Color Dynamics' }).check()
  await root.getByRole('spinbutton', { name: 'Hue Jitter' }).fill('15')
  await btn(page, 'Save and Use').click()
  await expect(root).toBeHidden()
  await page.keyboard.press('Control+d')
  const area = (await page.locator('.stage').first().boundingBox())!
  await page.mouse.move(area.x + area.width / 2 - 80, area.y + area.height / 2)
  await page.mouse.down()
  await page.mouse.move(area.x + area.width / 2 + 100, area.y + area.height / 2, { steps: 20 })
  await page.mouse.up()
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const load = (s: string) => import('/src/' + s + '.ts'),
          doc = (await load('services/selection')).getTab().doc
        return (await load('engines/file/output'))
          .render(doc)
          .getImageData(125, 5, 265, 285)
          .data.some((n: number) => n > 0)
      }),
    )
    .toBe(true)
})
