import { test, expect, type Page } from '@playwright/test'
import { button, fixture, menu } from './helpers'
async function open(p: Page) {
  await p.goto('/')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.layer')).toHaveCount(2)
  await menu(p, 'Filter', 'Filter Gallery')
  await expect(p.locator('.sf-gallery')).toBeVisible()
}
const state = (p: Page) =>
  p.evaluate(async () => {
    const path = '/src/stores/workspace.ts'
    const { current, useWorkspace } = await import(path)
    const t = current(useWorkspace.getState())
    return { id: t.stateId, stack: t.doc.layers.at(-1).filterStack }
  })

test('Stack gradient and vector, layer drag and Alt-copy, context paste, rasterize and undo', async ({
  page: p,
}) => {
  test.setTimeout(90000)
  const faults: string[] = []
  p.on('pageerror', (e) => faults.push(e.message))
  await open(p)
  const sheet = p.locator('.sf-gallery')
  await button(p, 'Add Noise').click()
  await button(p, 'Gaussian Blur').click()
  const scope = sheet.getByLabel('Edit filter mask', { exact: true })
  await scope.selectOption('stack')
  await sheet.getByRole('button', { name: 'Reveal all', exact: true }).click()
  await sheet.getByRole('button', { name: 'Gradient', exact: true }).click()
  const b = (await sheet.locator('.sf-paper').boundingBox())!
  await p.mouse.move(b.x + b.width * 0.1, b.y + b.height * 0.5)
  await p.mouse.down()
  await p.mouse.move(b.x + b.width * 0.9, b.y + b.height * 0.5, { steps: 5 })
  await p.mouse.up()
  await scope.selectOption('vector')
  await sheet.getByRole('button', { name: 'Circle', exact: true }).click()
  await sheet.getByRole('button', { name: 'X +10' }).click()
  await sheet.locator('.sf-apply').click()
  await expect(sheet).toHaveCount(0)
  const before = await state(p)
  expect(before.stack.vector.path.parts).toHaveLength(1)
  expect(before.stack.vector.transform[2]).toBe(10)
  expect(before.stack.mask.pixels.peak).toBe(255)
  await p.locator('.fx-badge[aria-label="Filter Stack"]').click()
  const items = p.locator('.sf-item')
  await expect(items).toHaveCount(2)
  await items.first().dragTo(items.last())
  expect((await state(p)).stack.filters[0].parameters.type).toBe('gaussianBlur')
  await p.keyboard.down('Alt')
  await items.first().dragTo(items.last())
  await p.keyboard.up('Alt')
  await expect(items).toHaveCount(3)
  const copied = (await state(p)).stack.filters
  expect(copied[1].id).not.toBe(copied[0].id)
  expect(copied[1].parameters).toEqual(copied[0].parameters)
  await items.first().click({ button: 'right' })
  await button(p, 'Copy filter').click()
  await items.last().click({ button: 'right' })
  await button(p, 'Paste filter').click()
  await expect(items).toHaveCount(4)
  const pixels = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { useWorkspace, current } = await load('stores/workspace'),
      { rasterize } = await load('services/rasterize'),
      { render } = await load('engines/file/output')
    const tab = () => current(useWorkspace.getState())
    const sample = () => {
      const g = render(tab().doc)
      const a = g.getImageData(0, 0, g.canvas.width, g.canvas.height).data as Uint8ClampedArray
      g.canvas.width = 0
      return a
    }
    const a = sample()
    await rasterize(tab(), 'rasterizeLayer')
    const result = sample()
    if (tab().doc.layers.at(-1).filterStack) throw Error('double filter')
    useWorkspace.getState().history('undo')
    const restored = sample()
    return a.every((value, i) => value === result[i] && value === restored[i])
  })
  expect(pixels).toBe(true)
  expect((await state(p)).stack.filters).toHaveLength(4)
  expect(faults).toEqual([])
})
