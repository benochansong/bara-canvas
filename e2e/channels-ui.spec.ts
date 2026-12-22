import { test, expect, type Page } from '@playwright/test'
import { fixture, menu, button } from './helpers'
import { decode, png } from '../src/engines/channels/png'
import { unzipSync } from 'fflate'
import { readFileSync } from 'node:fs'
async function open(p: Page) {
  p.setDefaultTimeout(10000)
  await p.goto('/')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.layer')).toHaveCount(2)
}
async function state(p: Page) {
  return p.evaluate(async () => {
    const path = '/src/stores/workspace.ts',
      m = await import(path)
    const t = m.current(m.useWorkspace.getState())
    return {
      items: t.doc.channels?.items.map((a: { id: string; pixels: { sum: number } }) => [
        a.id,
        a.pixels.sum,
      ]),
      id: t.stateId,
      selection: t.doc.marquee?.active?.sum,
      layer: t.doc.layers.at(-1).pasteMask?.pixels.sum,
      lab: t.doc.channels?.lab?.layout,
    }
  })
}
test('Channels · alpha, stroke, history, mask, selection, calculations and translation', async ({
  page: p,
}) => {
  test.setTimeout(110000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await open(p)
  await menu(p, 'Image', 'Channels')
  const panel = p.locator('.ch-panel'),
    sheet = p.locator('.ch-dialog')
  await expect(panel.locator('.ch-item')).toHaveCount(5)
  await panel.locator('.ch-name').nth(1).click()
  await expect(p.locator('.ch-overlay canvas')).toBeVisible()
  await panel.getByTitle('Duplicate Channel').click()
  const before = await state(p)
  expect(before.items[0][1]).toBe(24 * 32 * 255)
  await panel.getByRole('button', { name: 'Paint channel', exact: true }).click()
  const canvas = sheet.locator('.ch-paper')
  const b = (await canvas.boundingBox())!
  await p.mouse.click(b.x + b.width * 0.72, b.y + b.height * 0.5)
  await expect.poll(async () => (await state(p)).id).not.toBe(before.id)
  const painted = await state(p)
  expect(painted.items[0][1]).toBeGreaterThan(before.items[0][1])
  await sheet.getByRole('button', { name: 'Undo', exact: true }).click()
  expect((await state(p)).items).toEqual(before.items)
  await sheet.getByRole('button', { name: 'Redo', exact: true }).click()
  expect((await state(p)).items).toEqual(painted.items)
  await sheet.locator('header button').click()
  await panel.getByRole('button', { name: 'Load Channel as Selection' }).click()
  expect((await state(p)).selection).toBe(painted.items[0][1])
  await panel.getByRole('button', { name: 'Create mask from channel' }).click()
  await sheet.locator('.ch-primary').click()
  expect((await state(p)).layer).toBe(painted.items[0][1])
  await panel.getByRole('button', { name: 'Channel Calculations' }).click()
  await expect(sheet.locator('.ch-backdrop canvas')).toBeVisible()
  await sheet.locator('.ch-primary').click()
  await expect(panel.locator('.ch-item')).toHaveCount(7)
  await button(p, 'Apply Image').click()
  await sheet.getByLabel('Destination').selectOption('alpha')
  await sheet.locator('.ch-primary').click()
  await expect(sheet).toHaveCount(0)
  await p.evaluate(async () => {
    const path = '/src/i18n/index.ts'
    ;(await import(path)).setLanguage('ko')
  })
  await expect(panel).toContainText('텍스처 랩')
  await p.screenshot({ path: '.tmp/panel47.png' })
  expect(errors).toEqual([])
})
test('Texture Lab · data PNG, WebGL controls, download, unzip and re-open settings', async ({
  page: p,
}) => {
  test.setTimeout(100000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await open(p)
  await menu(p, 'Image', 'Texture Lab')
  const sheet = p.locator('.ch-dialog')
  const wire = (n: number) =>
    Buffer.from(
      png({
        width: 48,
        height: 32,
        data: Uint8Array.from({ length: 48 * 32 * 4 }, (_, i) => (i % 4 === 3 ? 0 : n)),
      }),
    )
  for (const [i, v] of [185, 91, 38].entries()) {
    await sheet.locator('.ch-slots button').nth(i).click()
    await sheet
      .locator('aside')
      .last()
      .locator('input[type=file]')
      .first()
      .setInputFiles({ name: 'test' + i + '.png', mimeType: 'image/png', buffer: wire(v) })
    await expect(sheet.locator('aside').first().locator('.ch-name')).toHaveCount(i + 1)
  }
  await sheet.locator('.ch-slots button').last().click()
  await sheet.getByRole('spinbutton', { name: 'Constant' }).fill('0')
  await expect(sheet.locator('[role=status]')).toContainText('48 × 32')
  await sheet.getByRole('button', { name: /3D/ }).click()
  await expect(sheet.locator('.ch-3d')).toBeVisible()
  await sheet.getByLabel('Model', { exact: true }).selectOption('roundedCube')
  await sheet.getByLabel('Light', { exact: true }).selectOption('warmStudio')
  await p.waitForTimeout(650)
  await p.screenshot({ path: '.tmp/texture47.png' })
  const exportData = async () => {
    const got = p.waitForEvent('download')
    await sheet.locator('footer .ch-primary').click()
    return readFileSync(await (await got).path())
  }
  const rgba = decode(await exportData())
  expect([...rgba.data.slice(0, 4)]).toEqual([185, 91, 38, 0])
  await sheet.getByLabel('Format', { exact: true }).selectOption('package')
  const files = unzipSync(await exportData())
  expect(files['Material.bmaterial.json']).toBeDefined()
  expect(decode(files['Material_ORM.png']!).data).toEqual(rgba.data)
  await sheet.getByRole('button', { name: 'Apply settings' }).click()
  await expect(sheet).toHaveCount(0)
  expect((await state(p)).lab).toBe('ORM')
  await menu(p, 'Image', 'Texture Lab')
  await expect(sheet.locator('aside').first().locator('.ch-name')).toHaveCount(3)
  expect(errors).toEqual([])
})
test('Transparency is read only, independent copy and locked alpha never write RGB', async ({
  page: p,
}) => {
  await open(p)
  await menu(p, 'Image', 'Channels')
  const panel = p.locator('.ch-panel'),
    sheet = p.locator('.ch-dialog')
  const resource = () =>
    p.evaluate(async () => {
      const path = '/src/stores/workspace.ts',
        m = await import(path)
      return m.current(m.useWorkspace.getState()).doc.layers.at(-1).resourceId
    })
  const id = await resource()
  await panel.locator('.ch-name').nth(4).click()
  await panel.getByRole('button', { name: 'Paint channel', exact: true }).click()
  await expect(sheet.locator('.ch-paper')).toHaveCount(0)
  await sheet.getByRole('button', { name: 'Create editable copy' }).click()
  await expect(sheet.locator('.ch-paper')).toBeVisible()
  expect((await state(p)).items[0][1]).toBe(24 * 32 * 255)
  await sheet.getByRole('button', { name: 'Fill', exact: true }).click()
  await expect.poll(async () => (await state(p)).items[0][1]).toBe(48 * 32 * 255)
  await sheet.locator('header button').click()
  await panel.getByTitle('Lock', { exact: true }).click()
  await expect(panel.getByTitle('Delete Channel')).toBeDisabled()
  await expect(panel.getByRole('button', { name: 'Paint channel', exact: true })).toBeDisabled()
  expect(await resource()).toBe(id)
})
test('Texture Lab · import an open document, cancel export and retain the original', async ({
  page: p,
}) => {
  test.setTimeout(75000)
  await open(p)
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({ ...(await fixture(p)), name: 'Other.png' })
  await expect(p.getByText('Other.png', { exact: false }).first()).toBeVisible()
  const before = await state(p)
  await menu(p, 'Image', 'Texture Lab')
  const s = p.locator('.ch-dialog')
  await s.getByLabel('Import document snapshot').selectOption({ index: 1 })
  await expect(s.locator('aside').first().locator('.ch-name')).toHaveCount(1)
  await s.getByRole('button', { name: '8192' }).click()
  await expect(s).toContainText('Some inputs will be resampled')
  const downloads: string[] = []
  p.on('download', (d) => downloads.push(d.suggestedFilename()))
  await s.locator('footer .ch-primary').click()
  await expect(s.locator('footer .ch-primary')).toBeDisabled()
  await s.locator('footer').getByRole('button', { name: 'Cancel' }).click()
  await expect(s).toHaveCount(0)
  expect(await state(p)).toEqual(before)
  expect(downloads).toEqual([])
})
test('Channel Mixer · preview and masked output creates an independent plane', async ({
  page: p,
}) => {
  await open(p)
  await menu(p, 'Image', 'Channels')
  const panel = p.locator('.ch-panel'),
    s = p.locator('.ch-dialog')
  await panel.getByRole('button', { name: 'Channel Calculations' }).click()
  await s.locator('aside').last().getByRole('checkbox').first().check()
  await expect(s.locator('.ch-hist')).toBeVisible()
  await s.getByLabel('Mask · constant = none').selectOption('merged')
  await s.getByRole('spinbutton', { name: 'Red', exact: true }).fill('0')
  await s.locator('footer .ch-primary').click()
  await expect(panel.locator('.ch-item')).toHaveCount(6)
  expect((await state(p)).items[0][1]).toBe(24 * 32 * 43)
})
