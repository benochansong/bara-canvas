import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { menu, button } from './helpers'
async function layer(p: Page) {
  return p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { current, useWorkspace } = await load('/src/stores/workspace.ts')
    const t = current(useWorkspace.getState())
    return {
      layers: t.doc.layers,
      active: t.doc.activeLayerId,
      id: t.stateId,
      past: t.past.length,
      dirty: t.doc.dirty,
      zoom: t.view.zoom,
    }
  })
}
async function setup(p: Page, n = 1) {
  await p.evaluate(async (n) => {
    const load = (s: string) => import(s)
    const { useWorkspace } = await load('/src/stores/workspace.ts')
    const { createDocument } = await load('/src/core/document/model.ts')
    const { layerDefaults } = await load('/src/core/layer/model.ts')
    const { resources } = await load('/src/services/resources.ts')
    const doc = createDocument({ width: 420, height: 340, name: 'Grid', background: 'transparent' })
    for (let i = 0; i < n; i++) {
      const c = document.createElement('canvas')
      c.width = 140 + i * 10
      c.height = 100
      const g = c.getContext('2d')!
      g.fillStyle = ['#e03040', '#00ee12', '#3535ef'][i % 3]!
      g.fillRect(0, 0, c.width, 100)
      g.fillStyle = 'white'
      for (let k = 0; k < 100; k += 10) {
        g.fillRect(k, 0, 1, 100)
        g.fillRect(0, k, c.width, 1)
      }
      if (i) g.clearRect(40, 20, 35, 60)
      const l = {
        ...layerDefaults('Grid ' + i, c.width, 100),
        type: 'image',
        resourceId: resources.add(await createImageBitmap(c)),
        x: 100 + i * 17,
        y: 120 + i * 4,
      }
      doc.layers.push(l)
      doc.activeLayerId = l.id
    }
    const s = useWorkspace.getState()
    s.add(doc)
    if (n === 5) s.selectLayers(doc.layers.slice(1).map((l: { id: string }) => l.id))
  }, n)
  await expect(p.locator('.stage canvas')).toBeVisible()
  await p.keyboard.press('Control+1')
  await p.keyboard.press('v')
  await expect(p.locator('[data-handle="8"]')).toBeVisible()
  const b = (await p.locator('.stage canvas').boundingBox())!
  return { x: b.x + b.width / 2 - 210, y: b.y + b.height / 2 - 170 }
}
async function drag(p: Page, x: number, y: number, dx: number, dy: number, abort = false) {
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + dx, y + dy, { steps: 7 })
  if (abort) await p.keyboard.press('Escape')
  await p.mouse.up()
}
const field = async (p: Page, id: string, n: number) => {
  const f = p.locator('.move-options input[aria-label="' + id + '"]')
  await f.fill(String(n))
  await f.press('Enter')
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true }),
  )
  await page.goto('/')
})
test('A D H · drag, high zoom nudge, undo, redo and Alt copy', async ({ page: p }) => {
  const { x, y } = await setup(p)
  const old = await layer(p)
  await drag(p, x + 120, y + 144, 50, -30, true)
  expect(await layer(p)).toEqual(old)
  await drag(p, x + 120, y + 144, 50, -30)
  expect((await layer(p)).layers[1]).toMatchObject({ x: 150, y: 90 })
  await p.evaluate(async () => {
    const load = (s: string) => import(s)
    ;(await load('/src/stores/workspace.ts')).useWorkspace.getState().zoom(8)
  })
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('Shift+ArrowDown')
  expect((await layer(p)).layers[1]).toMatchObject({ x: 151, y: 100 })
  await p.keyboard.press('Control+z')
  await p.keyboard.press('Control+Shift+z')
  await p.keyboard.press('Control+1')
  await p.keyboard.down('Alt')
  await drag(p, x + 174, y + 125, 43, 21, true)
  expect((await layer(p)).layers).toHaveLength(2)
  await drag(p, x + 174, y + 125, 43, 21)
  await p.keyboard.up('Alt')
  const result = await layer(p)
  expect(result.layers).toHaveLength(3)
  expect(result.layers[2].resourceId).toBe(old.layers[1].resourceId)
  expect(result.layers[1].x).toBe(151)
  await p.keyboard.press('Control+z')
  expect((await layer(p)).layers).toHaveLength(2)
})
test('B · three overlapping image layers, transparent pass-through', async ({ page: p }) => {
  const { x, y } = await setup(p, 3)
  const initial = await layer(p)
  await p.mouse.click(x + 156, y + 145)
  expect((await layer(p)).active).toBe(initial.layers[3].id)
  await p.mouse.click(x + 180, y + 155)
  expect((await layer(p)).active).toBe(initial.layers[1].id)
  await p.mouse.click(x + 261, y + 141)
  expect((await layer(p)).active).toBe(initial.layers[3].id)
})
test('C G I · numeric free transform, workspace, save guard, cancellation and one command', async ({
  page: p,
}) => {
  await setup(p)
  const before = await layer(p)
  await menu(p, 'Edit', 'Free Transform')
  await field(p, 'sx', 50)
  await field(p, 'rotation', 30)
  await field(p, 'kx', 14)
  await field(p, 'x', 230)
  await p.locator('.workspace-picker').selectOption('photography')
  await p.locator('.language select').selectOption('ko')
  await expect(p.locator('[data-handle]')).toHaveCount(10)
  await p.locator('.language select').selectOption('en')
  await p.locator('.language select').blur()
  await p.keyboard.press('Control+s')
  await button(p, 'Keep editing').click()
  await p.keyboard.press('Escape')
  expect(await layer(p)).toEqual(before)
  await p.keyboard.press('Control+Alt+t')
  await field(p, 'sx', 50)
  await field(p, 'rotation', 30)
  await field(p, 'x', 220)
  await p.screenshot({ path: '.tmp/move.png' })
  await p.keyboard.press('Enter')
  const saved = await layer(p)
  expect(saved.past).toBe(1)
  expect(saved.layers[1].transform[1]).toBeCloseTo(0.25)
  await p.keyboard.press('Control+z')
  expect((await layer(p)).layers).toEqual(before.layers)
  await p.keyboard.press('Control+Shift+z')
  expect((await layer(p)).layers).toEqual(saved.layers)
})
test('E · alignment and spacing five widths, smart guide and undo', async ({ page: p }) => {
  const { x, y } = await setup(p, 5)
  await button(p, 'Align Layers…').click()
  await button(p, 'Align top').click()
  p.once('dialog', (d) => d.accept())
  await button(p, 'Equal horizontal gaps').click()
  await p.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).last().click()
  expect((await layer(p)).layers[4].y).toBe(0)
  await p.keyboard.press('Control+z')
  await p.mouse.move(x + 240, y + 52)
  await p.mouse.down()
  await p.mouse.move(x + 238, y + 54, { steps: 2 })
  await p.mouse.move(x + 231, y + 54)
  await expect(p.locator('.smart-guide').first()).toBeVisible()
  await p.mouse.up()
})
test('F J · perspective handles, pixel output, project round trip and native exports', async ({
  page: p,
}) => {
  await setup(p, 2)
  await menu(p, 'Edit', 'Perspective')
  const handle = await p.locator('[data-handle="0"]').boundingBox()
  await drag(p, handle!.x + 7, handle!.y + 7, 20, 0)
  await button(p, 'Apply Transform').click()
  const a = await layer(p)
  expect(a.layers[2].projection).toBeTruthy()
  const sample = () =>
    p.evaluate(async () => {
      const load = (s: string) => import(s)
      const { useWorkspace, current } = await load('/src/stores/workspace.ts')
      const { exportImage } = await load('/src/engines/file/images.ts')
      const doc = current(useWorkspace.getState()).doc
      const png = await exportImage(doc, 'png', 1),
        jpeg = await exportImage(doc, 'jpeg', 0.95)
      const bitmap = await createImageBitmap(png)
      const c = document.createElement('canvas')
      c.width = 420
      c.height = 340
      const ctx = c.getContext('2d')!
      ctx.drawImage(bitmap, 0, 0)
      bitmap.close()
      const rgb = Array.from(ctx.getImageData(166, 137, 1, 1).data)
      const data = ctx.getImageData(0, 0, 420, 340).data
      const jpg = await createImageBitmap(jpeg)
      ctx.drawImage(jpg, 0, 0)
      jpg.close()
      const sample = Array.from(ctx.getImageData(166, 137, 1, 1).data)
      return {
        rgb,
        sample,
        digest: Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data))),
      }
    })
  const before = await sample()
  const visual = await p.locator('.stage canvas').evaluate(async (c: HTMLCanvasElement) => {
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    )
    const ctx = c.getContext('2d')!
    const view = ctx.getImageData(
      Math.floor(c.width / 2) - 210,
      Math.floor(c.height / 2) - 170,
      420,
      340,
    )
    const pixel = Array.from(view.data.slice(4 * (137 * 420 + 166), 4 * (137 * 420 + 167)))
    return pixel
  })
  expect(visual[1]).toBeGreaterThan(180)
  expect(before.rgb[1]).toBeGreaterThan(180)
  expect(before.sample[1]).toBeGreaterThan(150)
  await p.keyboard.press('Control+z')
  expect((await layer(p)).layers[2].projection).toBeUndefined()
  await p.keyboard.press('Control+Shift+z')
  await p.keyboard.press('Control+s')
  const event = p.waitForEvent('download')
  await button(p, 'Download').click()
  const f = await event
  const file = {
    name: f.suggestedFilename(),
    mimeType: 'application/octet-stream',
    buffer: await readFile(await f.path()),
  }
  await button(p, 'File saved').click()
  await p.reload()
  await p.locator('input[type=file]').first().setInputFiles(file)
  await expect(p.locator('.layer')).toHaveCount(3)
  const b = await layer(p)
  expect(b.layers[2].projection).toEqual(a.layers[2].projection)
  expect(b.layers[2].transform).toEqual(a.layers[2].transform)
  expect(await sample()).toEqual(before)
})

test('F · drag linked artwork, rotate and scale, detach and travel history', async ({
  page: p,
}) => {
  const { x, y } = await setup(p, 3)
  await p
    .locator('.select-layer')
    .nth(1)
    .click({ modifiers: ['Control'] })
  await p
    .locator('.select-layer')
    .nth(2)
    .click({ modifiers: ['Control'] })
  await menu(p, 'Layer', 'Link Layers')
  await expect(p.locator('.link-mark')).toHaveCount(3)
  await p.locator('.select-layer').first().click()
  await drag(p, x + 149, y + 141, 30, 9)
  expect((await layer(p)).layers.slice(1).map((l: { x: number }) => l.x)).toEqual([130, 147, 164])
  await p.keyboard.press('Control+Alt+t')
  await field(p, 'rotation', 30)
  await field(p, 'sx', 50)
  await p.keyboard.press('Enter')
  const edited = await layer(p)
  for (const l of edited.layers.slice(1)) expect(l.transform[1]).toBeCloseTo(0.25)
  await p.locator('.select-layer').nth(1).click()
  await menu(p, 'Layer', 'Unlink Layers')
  await expect(p.locator('.link-mark')).toHaveCount(2)
  await p.keyboard.press('ArrowRight')
  const next = await layer(p)
  expect(next.layers[2].x).toBeCloseTo(edited.layers[2].x + 1)
  expect(next.layers[3].x).toEqual(edited.layers[3].x)
  await p.keyboard.press('Control+z')
  expect((await layer(p)).layers).toEqual(edited.layers)
  await p.keyboard.press('Control+Shift+z')
  expect((await layer(p)).layers).toEqual(next.layers)
})
