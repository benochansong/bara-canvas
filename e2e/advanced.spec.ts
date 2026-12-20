import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { unzipSync } from 'fflate'
import { button, fixture, menu } from './helpers'
test.beforeEach(async ({ page: p }) => {
  await p.addInitScript(() =>
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true }),
  )
  await p.goto('/')
})
async function open(p: Page) {
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.layer')).toHaveCount(2)
}
const active = async (p: Page) =>
  p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { current, useWorkspace } = await load('/src/stores/workspace.ts')
    const t = current(useWorkspace.getState())
    return {
      layer: t.doc.layers.find((l: { id: string }) => l.id === t.doc.activeLayerId),
      past: t.past.length,
      dirty: t.doc.dirty,
    }
  })
test('A F · real numeric and slider edits, reorder, bypass, copy, locks, raster and travel', async ({
  page: p,
}) => {
  await open(p)
  await p.keyboard.press('Control+j')
  await menu(p, 'Layer', 'Effects')
  await p.getByRole('menuitem').filter({ hasText: 'Brightness' }).click()
  const editor = p.locator('.selected-props .effects-box')
  const value = editor.getByRole('spinbutton', { name: 'Brightness' })
  await value.fill('35')
  await value.press('Enter')
  const add = editor.getByLabel('Add effect')
  await add.selectOption('contrast')
  const range = editor.getByRole('slider', { name: 'Contrast %' })
  const before = await active(p)
  await range.press('ArrowRight')
  expect((await active(p)).past).toBe(before.past + 1)
  await editor.getByLabel('Move effect up').click()
  expect((await active(p)).layer.effects[0].type).toBe('contrast')
  await editor.getByLabel('Disable effect').first().click()
  await add.selectOption('invert')
  await add.selectOption('grayscale')
  await editor.getByLabel('Bypass all effects in preview').click()
  await expect(p.locator('.only-banner')).toBeVisible()
  await p.keyboard.press('Escape')
  await expect(p.locator('.only-banner')).toHaveCount(0)
  await p.screenshot({ path: '.tmp/advanced.png' })
  await editor.getByLabel('Remove effect').click()
  await menu(p, 'Layer', 'Copy and paste')
  await p.getByRole('menuitem').filter({ hasText: 'Copy effects' }).click()
  await menu(p, 'Layer', 'Rasterize')
  await p.getByRole('menuitem').filter({ hasText: 'Rasterize to new layer' }).click()
  await p.getByRole('dialog').getByRole('button', { name: 'Rasterize to new layer' }).click()
  await expect(p.getByRole('dialog')).toHaveCount(0)
  const end = await active(p)
  expect(end.layer.type).toBe('raster')
  for (let i = 0; i < end.past; i++) await p.keyboard.press('Control+z')
  const start = await active(p)
  expect(start.past).toBe(0)
  expect(start.layer.effects).toBeUndefined()
  for (let i = 0; i < end.past; i++) await p.keyboard.press('Control+Shift+z')
  expect(await active(p)).toEqual(end)
})
test('B C · Fill on PNG, isolation and group, export without preview', async ({ page: p }) => {
  await open(p)
  for (const name of ['Fill', 'Opacity']) {
    const input = p.getByRole('spinbutton', { name, exact: true }).first()
    await input.fill('50')
    await input.press('Enter')
  }
  expect((await active(p)).layer.fillOpacity).toBe(0.5)
  await p.keyboard.press('Control+z')
  expect((await active(p)).layer.opacity).toBe(1)
  await p.keyboard.press('Control+Shift+z')
  await menu(p, 'File', 'Export Image')
  const event = p.waitForEvent('download')
  await button(p, 'Export Image').click()
  const bytes = readFileSync(await (await event).path())
  const alpha = await p.evaluate(
    async (b) => {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(b)]))
      const ctx = document.createElement('canvas').getContext('2d')!
      ctx.drawImage(bitmap, 0, 0)
      return ctx.getImageData(4, 4, 1, 1).data[3]
    },
    [...bytes],
  )
  expect(Math.abs(alpha! - 64)).toBeLessThanOrEqual(1)
  for (let i = 0; i < 8; i++) await p.keyboard.press('Control+j')
  await expect(p.locator('.layer')).toHaveCount(10)
  await p.keyboard.press('Control+g')
  await p.keyboard.press('Control+Shift+g')
  await menu(p, 'Layer', 'Isolate selection')
  await expect(p.locator('.only-banner')).toBeVisible()
  const n = (await active(p)).past
  await p.locator('.only-strip select').selectOption('dimOthers')
  await p.locator('.only-strip select').blur()
  expect((await active(p)).past).toBe(n)
  await p.keyboard.press('v')
  await p.keyboard.press('ArrowRight')
  await menu(p, 'Layer', 'Effects')
  await p.getByRole('menuitem').filter({ hasText: 'Invert' }).click()
  await p.keyboard.press('Escape')
  expect((await active(p)).layer.effects[0].type).toBe('invert')
  await expect(p.locator('.only-banner')).toHaveCount(0)
})
test('D E G H · design comps, ZIP, native reopen, bilingual floating panel and redock', async ({
  page: p,
}) => {
  test.setTimeout(80000)
  await open(p)
  await menu(p, 'Window', 'Layer Comps')
  const panel = p.locator('.comp-panel')
  const create = async (name: string) => {
    await panel.getByLabel('New layer comp').click()
    await p.getByLabel('Comp name').fill(name)
    await p.keyboard.press('Enter')
    await expect(panel.getByText(name, { exact: true })).toBeVisible()
  }
  await create('Day')
  await p.keyboard.press('v')
  await p.keyboard.press('ArrowRight')
  await menu(p, 'Layer', 'Hide Layer')
  await create('Hidden')
  await menu(p, 'Layer', 'Show Layer')
  await menu(p, 'Layer', 'Effects')
  await p.getByRole('menuitem').filter({ hasText: 'Invert' }).click()
  await p.locator('[data-tab=layerComps]').click()
  await create('Night')
  for (const name of ['Day', 'Hidden', 'Night', 'Day', 'Night'])
    await panel.getByText(name, { exact: true }).click()
  const before = await active(p)
  await menu(p, 'File', 'Export  ›')
  await p.getByRole('menuitem').filter({ hasText: 'Layer Comps to Files' }).click()
  const downloads = p.waitForEvent('download')
  await p.getByRole('dialog').getByRole('button', { name: 'Download ZIP' }).click()
  const files = unzipSync(readFileSync(await (await downloads).path()))
  expect(Object.keys(files)).toEqual(['Day.png', 'Hidden.png', 'Night.png'])
  expect(files['Night.png']).not.toEqual(files['Day.png'])
  expect(await active(p)).toEqual(before)
  const download = p.waitForEvent('download')
  await p.keyboard.press('Control+s')
  await button(p, 'Download').click()
  const file = await download,
    bytes = readFileSync(await file.path())
  await button(p, 'File saved').click()
  await expect(p.locator('.status')).toContainText('Saved')
  await p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { current, useWorkspace } = await load('/src/stores/workspace.ts')
    const s = useWorkspace.getState()
    s.close(current(s).doc.id)
  })
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'D.bcanvas', mimeType: 'application/octet-stream', buffer: bytes })
  await expect(panel.locator('.comp-rows button')).toHaveCount(3)
  expect((await active(p)).layer.effects[0].type).toBe('invert')
  const drag = async (key: string, x: number, y: number) => {
    const box = (await p.locator('[data-tab=' + key + ']').boundingBox())!
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await p.mouse.down()
    await p.mouse.move(x, y, { steps: 9 })
    await p.mouse.up()
  }
  await drag('layerComps', 485, 215)
  await expect(p.locator('.float .comp-panel')).toBeVisible()
  await p.locator('.language select').selectOption('ko')
  await expect(panel.getByLabel('새 레이어 구성')).toBeVisible()
  await expect(panel.locator('canvas').first()).toHaveCSS('position', 'static')
  await p.screenshot({ path: '.tmp/comps-ko.png' })
  const dest = (await p.locator('[data-tab=layers]').boundingBox())!
  await drag('layerComps', dest.x + 6, dest.y + 8)
  await expect(p.locator('.float .comp-panel')).toHaveCount(0)
  await p.locator('.language select').selectOption('en')
})
