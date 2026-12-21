import { test, expect, type Page, type Locator } from '@playwright/test'
import { button, fixture } from './helpers'
import type { Tab } from '../src/stores/workspace'
async function open(p: Page) {
  await p.setViewportSize({ width: 1280, height: 720 })
  await p.goto('/')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await button(p, 'Layers').click()
  await expect(p.locator('.layer')).toHaveCount(2)
  await p.evaluate(async () => {
    const path = '/src/stores/workspace.ts'
    const w = (await import(path)).useWorkspace.getState()
    w.zoom(8)
  })
  await button(p, 'Add Layer Mask').click()
}
async function popup(p: Page, name: string) {
  await p.locator('.sm-thumb').first().click({ button: 'right' })
  await p.locator('.lm-popup').getByRole('menuitem', { name, exact: true }).click()
}
async function state(p: Page) {
  return p.evaluate(async () => {
    const path = '/src/services/selection.ts',
      t: Tab = (await import(path)).getTab()
    const l = t.doc.layers.find((a) => a.id === t.doc.activeLayerId)!
    return {
      n: t.past.length,
      id: t.stateId,
      d: l.pasteMask?.density,
      r: l.pasteMask?.feather,
      mask: l.pasteMask?.id,
      m: l.pasteMask?.transform,
      source: l.resourceId,
    }
  })
}
async function drag(p: Page, handle: Locator, x: number, y: number) {
  const b = (await handle.boundingBox())!,
    a = b.x + b.width / 2,
    c = b.y + b.height / 2
  await p.mouse.move(a, c)
  await p.mouse.down()
  await p.mouse.move(a + x, c + y, { steps: 5 })
  await p.mouse.up()
}
async function number(p: Page, name: string, v: string) {
  const field = p.locator('.lm-panel').getByRole('spinbutton', { name, exact: true })
  await field.fill(v)
  await field.press('Enter')
}
test('Mask studio · live slider transaction, escape, presets and transform tools', async ({
  page: p,
}, info) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await open(p)
  const before = await state(p)
  await popup(p, 'Layer Mask Properties')
  const range = p.getByRole('slider', { name: 'Density', exact: true })
  await drag(p, range, -10, 0)
  const next = await state(p)
  expect(next.n).toBe(before.n + 1)
  expect(next.d).toBeLessThan(0.5)
  const density = p.getByRole('spinbutton', { name: 'Density', exact: true })
  await density.fill('31')
  await density.press('Escape')
  expect(await state(p)).toEqual(next)
  await number(p, 'Density', '85')
  await number(p, 'Feather', '2.5')
  await expect.poll(async () => (await state(p)).r).toBe(2.5)
  const saved = await state(p)
  expect(saved).toMatchObject({ d: 0.85, n: before.n + 3 })
  await p.locator('summary').filter({ hasText: 'Mask Preset' }).click()
  await p.getByLabel('Preset name', { exact: true }).fill('Cove')
  await button(p, 'Save Preset').click()
  expect(await p.evaluate(() => JSON.parse(localStorage.getItem('bara.mask.presets.v1')!))).toEqual(
    [{ name: 'Cove', density: 0.85, feather: 2.5 }],
  )
  await p.locator('.mx-launch button').first().click()
  const svg = p.locator('.mx-handles')
  await expect(svg.locator('rect')).toHaveCount(8)
  await drag(p, svg.locator('[data-part="8"]'), -26, -16)
  await number(p, 'Rotation', '30')
  await number(p, 'X', '8')
  await p.getByLabel('Language', { exact: true }).first().selectOption('ko')
  await expect(p.locator('.mx-bar')).toContainText('마스크만 변형')
  await p.getByLabel('언어', { exact: true }).first().selectOption('en')
  await p.keyboard.press('Shift+ArrowRight')
  await p.screenshot({ path: info.outputPath('transform.png') })
  await p.locator('.mx-bar').getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(svg).toHaveCount(0)
  const transformed = await state(p)
  expect(transformed.n).toBe(saved.n + 1)
  expect(transformed.source).toBe(saved.source)
  expect(transformed.m![2]).toBeCloseTo(18, 4)
  expect(transformed.m![0]).toBeLessThan(0.86)
  await p.keyboard.press('Control+z')
  expect(await state(p)).toEqual(saved)
  await p.keyboard.press('Control+y')
  await expect.poll(async () => (await state(p)).id).toBe(transformed.id)
  expect(errors).toEqual([])
})
test('Mask studio · gradient handles, hold and split, raw, seven previews and edge controls', async ({
  page: p,
}, info) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await open(p)
  const old = await state(p)
  await popup(p, 'Gradient Mask')
  await drag(p, p.locator('[data-part=start]'), 20, -48)
  await drag(p, p.locator('[data-part=end]'), 10, 40)
  await drag(p, p.locator('[data-part=mid]'), -30, 0)
  await button(p, 'Reverse').click()
  const bar = p.locator('.mx-bar')
  await bar.getByLabel('Compare').selectOption('mxVertical')
  await drag(p, p.locator('[data-part=split]'), 64, 0)
  await expect(p.locator('.mx-screen canvas')).toHaveCount(2)
  for (const k of [
    'mxOnBlack',
    'mxOnWhite',
    'mxTransparent',
    'mxLayers',
    'lmOverlay',
    'mxNormal',
    'lmOnly',
  ]) {
    await bar.getByLabel('Preview').selectOption(k)
    await expect(p.locator('[data-side=after]')).toBeVisible()
  }
  const bytes = await p.locator('.mx-screen canvas').evaluateAll((list) =>
    list.map((n) => {
      const c = n as HTMLCanvasElement
      return c.getContext('2d')!.getImageData(c.width / 2, c.height / 2, 1, 1).data[0]
    }),
  )
  expect(bytes[0]).toBeLessThan(230)
  expect(bytes[1]).toBe(255)
  await bar.getByLabel('Compare').selectOption('mxHorizontal')
  await button(p, 'Effective Mask').click()
  const hold = button(p, 'Hold for Original')
  await hold.hover()
  await p.mouse.down()
  await expect(p.locator('[data-side=after]')).toHaveCount(0)
  await p.mouse.up()
  await expect(p.locator('[data-side=after]')).toBeVisible()
  await p.screenshot({ path: info.outputPath('compare.png') })
  expect(await state(p)).toEqual(old)
  await p.keyboard.press('Enter')
  await expect(bar).toHaveCount(0)
  expect((await state(p)).n).toBe(old.n + 1)
  await p
    .locator('.mx-main')
    .getByRole('button', { name: 'Refine Mask Edges', exact: true })
    .click()
  for (const [name, value] of [
    ['Expand', '2'],
    ['Contract', '1'],
    ['Contrast', '30'],
    ['Smooth', '8'],
    ['Shift Edge', '-5'],
    ['Density', '70'],
    ['Feather', '0.5'],
  ] as const)
    await number(p, name, value)
  await bar.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(bar).toHaveCount(0)
  expect(await state(p)).toMatchObject({ n: old.n + 2, d: 0.7, r: 0.5 })
  await p.locator('.mx-launch button').last().click()
  await p.keyboard.press('Escape')
  expect((await state(p)).n).toBe(old.n + 2)
  expect(errors).toEqual([])
})
test('Mask studio · real layer drops distinguish move, Alt copy, conflict cancel and undo', async ({
  page: p,
}) => {
  await open(p)
  await p.keyboard.press('Control+j')
  await expect(p.locator('.layer')).toHaveCount(3)
  await p.evaluate(async () => {
    const k = '/src/services/masks.ts',
      v = '/src/services/selection.ts'
    ;(await import(k)).changeMask((await import(v)).getTab(), 'delete')
  })
  const thumb = p.locator('.lm-target')
  await expect(thumb).toHaveCount(1)
  const rows = p.locator('.layer')
  const order = await rows.allTextContents()
  await thumb.dragTo(rows.first())
  await expect(rows.first().locator('.lm-target')).toHaveCount(1)
  await p.keyboard.down('Alt')
  await thumb.first().dragTo(rows.nth(1))
  await p.keyboard.up('Alt')
  await expect(thumb).toHaveCount(2)
  await thumb.first().dragTo(rows.nth(1))
  const dialog = p.getByRole('dialog')
  await expect(dialog).toContainText('already has a mask')
  await dialog.getByText('Cancel', { exact: true }).click()
  await expect(thumb).toHaveCount(2)
  await p.keyboard.press('Control+z')
  await expect(thumb).toHaveCount(1)
  expect(await rows.allTextContents()).toEqual(order)
})

test('Mask studio · presets persist across reload, rename, duplicate, reset, property copy and undo', async ({
  page: p,
}) => {
  test.setTimeout(70000)
  await open(p)
  await popup(p, 'Layer Mask Properties')
  const root = p.locator('.lm-panel'),
    presets = root.locator('details').filter({ has: p.getByLabel('Mask Preset', { exact: true }) })
  const field = root.getByLabel('Preset name', { exact: true }),
    list = root.getByLabel('Mask Preset', { exact: true })
  await number(p, 'Density', '72')
  await number(p, 'Feather', '0.7')
  await expect.poll(async () => (await state(p)).r).toBe(0.7)
  await root.locator('summary').filter({ hasText: 'Mask Preset' }).click()
  await expect(list.locator('option')).toHaveCount(12)
  await field.fill('Test A')
  await button(p, 'Save Preset').click()
  await field.fill('Test B')
  await button(p, 'Rename Preset').click()
  await button(p, 'Duplicate Preset').click()
  await expect(list.locator('option')).toHaveCount(14)
  await button(p, 'Delete Preset').click()
  await button(p, 'Restore Default Presets').click()
  await expect.poll(async () => (await state(p)).r).toBe(0)
  await p.reload()
  await open(p)
  await popup(p, 'Layer Mask Properties')
  await root.locator('summary').filter({ hasText: 'Mask Preset' }).click()
  await expect(list.locator('option').last()).toContainText('Test B')
  await list.selectOption('12')
  await presets.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect.poll(async () => (await state(p)).d).toBe(0.72)
  const saved = await state(p)
  await root.locator('summary').filter({ hasText: 'Actions' }).click()
  await root.getByText('Copy Mask Properties', { exact: true }).click()
  expect(await state(p)).toEqual(saved)
  await root.getByText('Reset Appearance', { exact: true }).click()
  expect(await state(p)).toMatchObject({ d: 1, r: 0 })
  await root.getByText('Paste Mask Properties', { exact: true }).click()
  await expect.poll(async () => (await state(p)).r).toBe(0.7)
  await root.getByText('Reset Properties', { exact: true }).click()
  expect(await state(p)).toMatchObject({ d: 1, r: 0, mask: saved.mask })
  await p.keyboard.press('Control+z')
  expect(await state(p)).toMatchObject({ d: 0.72, r: 0.7 })
})
