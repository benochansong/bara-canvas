import { test, expect, type Page } from '@playwright/test'
import { fixture, button, menu } from './helpers'
test.beforeEach(async ({ page }) => {
  await page.goto('/')
})
async function create(page: Page) {
  await button(page, 'New Document').click()
  await page.getByLabel('Width').fill('48')
  await page.getByLabel('Height').fill('32')
  await button(page, 'Create').click()
}
test('A C D · five rasters, rename, lock protection, nested selection, undo and redo', async ({
  page,
}) => {
  await create(page)
  const rows = page.locator('.layer')
  for (let i = 0; i < 5; i++) {
    if (i) await button(page, 'New Layer').click()
    else await page.keyboard.press('Control+Shift+n')
    await button(page, 'Create').click()
  }
  await expect(rows).toHaveCount(6)
  await page.keyboard.press('F2')
  await page.getByRole('dialog').getByRole('textbox').fill('Accent')
  await page.keyboard.press('Enter')
  await expect(rows.first()).toContainText('Accent')
  await page.keyboard.press('Control+j')
  await expect(rows.first()).toContainText('Accent Copy')
  await page.keyboard.press('Delete')
  await expect(rows).toHaveCount(6)
  await page.keyboard.press('Control+z')
  await expect(rows).toHaveCount(7)
  await page.keyboard.press('Control+Shift+z')
  await expect(rows).toHaveCount(6)
  await button(page, 'Lock All').click()
  await page.keyboard.press('Delete')
  await expect(page.getByText(/Unlock the layer/)).toBeVisible()
  await expect(rows).toHaveCount(6)
  await button(page, 'Lock All').click()
  await rows
    .nth(1)
    .locator('.select-layer')
    .click({ modifiers: ['Control'] })
  await page.keyboard.press('Control+g')
  await expect(rows).toHaveCount(7)
  await page.keyboard.press('Control+g')
  await expect(rows).toHaveCount(8)
  await page.screenshot({ path: '.tmp/layers-en.png' })
  await rows.first().getByLabel('Hide Layer').click()
  await rows.first().getByLabel('Show Layer').click()
  await page.keyboard.press('Control+Shift+g')
  await expect(rows).toHaveCount(7)
  await rows.first().click({ button: 'right' })
  await expect(page.locator('.layer-popup')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.layer-popup')).toHaveCount(0)
})
test('B E · place 3 images, drag, coalesce opacity, export and merge', async ({ page }) => {
  await create(page)
  const image = await fixture(page)
  await page
    .locator('input[type=file]')
    .last()
    .setInputFiles(['a', 'b', 'c'].map((k) => ({ ...image, name: k + '.png' })))
  const rows = page.locator('.layer')
  await expect(rows).toHaveCount(4)
  const from = await rows.first().boundingBox(),
    to = await rows.nth(2).boundingBox()
  await page.mouse.move(from!.x + 100, from!.y + 20)
  await page.mouse.down()
  await page.mouse.move(to!.x + 100, to!.y + to!.height - 5, { steps: 12 })
  await page.mouse.up()
  await expect(rows.nth(2)).toContainText('c.png')
  const range = page.locator('.lock-strip input'),
    r = (await range.boundingBox())!
  await page.mouse.move(r.x + r.width - 9, r.y + 8)
  await page.mouse.down()
  await page.mouse.move(r.x + 35, r.y + 8, { steps: 8 })
  await page.mouse.up()
  const number = page.getByRole('spinbutton', { name: 'Opacity' })
  await expect(number).not.toHaveValue('100')
  await range.blur()
  await page.keyboard.press('Control+z')
  await expect(number).toHaveValue('100')
  await page.getByLabel('Blend mode', { exact: true }).selectOption('multiply')
  await menu(page, 'File', 'Export Image')
  const event = page.waitForEvent('download')
  await button(page, 'Export Image').click()
  expect((await event).suggestedFilename()).toMatch(/png$/)
  await menu(page, 'Layer', 'Merge Visible')
  await page.getByRole('dialog').getByRole('button', { name: 'Merge Visible' }).click()
  await expect(rows).toHaveCount(1)
  await page.keyboard.press('Control+z')
  await expect(rows).toHaveCount(4)
})
test('A–F pixels, immutable duplicates, all merges and nested Korean project round trip', async ({
  page,
}) => {
  await page.locator('.language select').selectOption('ko')
  const result = await page.evaluate(async () => {
    const load = (p: string) => import(p)
    const { current, useWorkspace } = await load('/src/stores/workspace.ts')
    const { createDocument } = await load('/src/core/document/model.ts')
    const { layerDefaults } = await load('/src/core/layer/model.ts')
    const { resources } = await load('/src/services/resources.ts')
    const { stackCommand } = await load('/src/core/layer/operations.ts')
    const { merge } = await load('/src/services/merge.ts')

    const { composite } = await load('/src/engines/render/compositor.ts')
    const c = document.createElement('canvas')
    c.width = c.height = 6
    const ctx = c.getContext('2d')!
    const state = useWorkspace.getState(),
      tab = () => current(useWorkspace.getState()),
      doc = () => tab().doc
    const bitmap = async (color: string) => {
      ctx.fillStyle = color
      ctx.fillRect(0, 0, 6, 6)
      return resources.add(await createImageBitmap(c))
    }
    state.add(
      createDocument(
        { width: 6, height: 6, background: 'transparent', name: 'Color' },
        await bitmap('blue'),
      ),
    )
    state.insert({
      ...layerDefaults('빨강', 6, 6),
      type: 'image',
      resourceId: await bitmap('red'),
      x: 2,
    })
    const pixel = (x = 3) => {
      ctx.clearRect(0, 0, 6, 6)
      composite(ctx, doc())
      return Array.from(ctx.getImageData(x, 2, 1, 1).data)
    }
    const red = pixel()
    state.perform({ kind: 'moveDown' })
    const blue = pixel()
    state.history('undo')
    state.edit(doc().activeLayerId, 0.5)
    const half = pixel()
    state.history('undo')
    state.perform({ kind: 'duplicateLayer' })
    const copy = doc().layers.at(-1),
      source = doc().layers.at(-2)
    const changed = { ...copy, resourceId: await bitmap('yellow') }
    state.applyStack(
      tab().session,
      stackCommand(
        doc(),
        tab().selected,
        [...doc().layers.slice(0, -1), changed],
        [copy.id],
        'replacePixels',
      ),
    )
    const yellow = pixel()
    state.edit(copy.id, false)
    const original = pixel()
    state.history('undo')
    state.history('undo')
    state.history('undo')
    const merges = []
    for (const kind of ['mergeDown', 'mergeSelected', 'mergeVisible', 'flatten', 'mergedCopy']) {
      if (kind === 'mergeSelected')
        state.selectLayers(
          doc()
            .layers.slice(1)
            .map((l: { id: string }) => l.id),
        )
      const before = JSON.stringify(doc().layers)
      await merge(tab(), kind)
      const n = doc().layers.length,
        after = pixel()
      state.history('undo')
      const restored = JSON.stringify(doc().layers) === before
      state.history('redo')
      state.history('undo')
      merges.push([n, after, restored])
    }
    state.perform({ kind: 'groupLayers' })
    state.edit(doc().activeLayerId, 0.5)
    const overlap = pixel(),
      edge = pixel(0)
    state.perform({ kind: 'groupLayers' })
    const outer = doc().activeLayerId
    state.edit(outer, false)
    const hidden = pixel()
    state.edit(outer, true)
    state.edit(source.id, { blendMode: 'screen' })
    state.perform({ kind: 'attributes', values: { label: 'red' } }, [source.id])
    state.perform({ kind: 'lock', key: 'positionLock', value: true }, [source.id])
    state.edit(doc().layers[0].id, false)
    return { red, blue, half, overlap, edge, hidden, yellow, original, merges }
  })
  expect(result.red).toEqual([255, 0, 0, 255])
  expect(result.blue).toEqual([0, 0, 255, 255])
  expect(result.half[0]).toBeCloseTo(128, -1)
  expect(result.yellow).toEqual([255, 255, 0, 255])
  expect(result.original).toEqual(result.red)
  for (const [i, entry] of result.merges.entries())
    expect(entry).toEqual([[2, 2, 1, 1, 4][i], result.red, true])
  for (const alpha of [result.edge[3], result.overlap[3]])
    expect(Math.abs(alpha! - 128)).toBeLessThanOrEqual(1)
  expect(result.hidden[3]).toBe(0)
  await page.keyboard.press('F2')
  await page.getByRole('dialog').getByRole('textbox').fill('색상 그룹')
  await page.keyboard.press('Enter')
  await expect(page.locator('.layer').first()).toContainText('색상 그룹')
  const match = await page.evaluate(async () => {
    const load = (p: string) => import(p)
    const { current, useWorkspace } = await load('/src/stores/workspace.ts')
    const { serialize, deserialize } = await load('/src/engines/file/project/io.ts')
    const { composite } = await load('/src/engines/render/compositor.ts')
    const state = useWorkspace.getState(),
      tab = current(state),
      { signal } = new AbortController()
    const c = document.createElement('canvas'),
      ctx = c.getContext('2d')!
    const pixels = () => {
      ctx.clearRect(0, 0, 6, 6)
      composite(ctx, current(useWorkspace.getState()).doc)
      return [...ctx.getImageData(0, 0, 6, 6).data].join()
    }
    const before = pixels()
    const { file } = await serialize(tab.doc, tab.view, signal)
    state.close(tab.doc.id)
    const restored = await deserialize(file, signal)
    state.add(restored.doc)
    return { same: before === pixels(), before: tab.doc.layers, after: restored.doc.layers }
  })
  expect(match.same).toBe(true)
  expect(match.after).toEqual(match.before)
  await expect(page.locator('.layer').first()).toContainText('색상 그룹')
  await page.screenshot({ path: '.tmp/layers-ko.png' })
})
