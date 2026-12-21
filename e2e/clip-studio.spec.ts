import { test, expect, type Page } from '@playwright/test'
import { fixture, button } from './helpers'
async function command(p: Page, name: string, section = 'Clipping Stack') {
  await button(p, 'Layer').click()
  await p.getByRole('menuitem').filter({ hasText: section }).first().click()
  await p.getByRole('menuitem').filter({ hasText: name }).last().click()
}
async function prepare(p: Page) {
  await p.setViewportSize({ width: 1280, height: 720 })
  await p.goto('/')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.layer')).toHaveCount(2)
  await p.keyboard.press('Control+j')
  await expect(p.locator('.layer')).toHaveCount(3)
  await p.keyboard.press('Control+Alt+g')
  await expect(p.locator('.layer[data-clip=member]')).toHaveCount(1)
}
const state = (p: Page) =>
  p.evaluate(async () => {
    const path = '/src/stores/workspace.ts'
    const { current, useWorkspace } = await import(path)
    const t = current(useWorkspace.getState())
    return {
      x: t.doc.layers.at(-1).x,
      base: t.doc.layers.at(-2).x,
      state: t.stateId,
      masks: t.doc.layers.filter((l: { pasteMask?: object }) => l.pasteMask).length,
      groups: t.doc.layers.filter((l: { type: string }) => l.type === 'group').length,
    }
  })
test('Edit Clipped Content · outside, cancel, apply, undo, duplicate, group and render a mask copy', async ({
  page: p,
}) => {
  test.setTimeout(90000)
  const faults: string[] = []
  p.on('pageerror', (e) => faults.push(e.message))
  await prepare(p)
  const original = await state(p)
  await command(p, 'Edit Clipped Content')
  await expect(p.locator('.cx-edit')).toBeVisible()
  await p.locator('.cx-edit input').check()
  await p.keyboard.press('Escape')
  await expect(p.locator('.cx-edit')).toHaveCount(0)
  expect(await state(p)).toEqual(original)
  await command(p, 'Edit Clipped Content')
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('Control+z')
  await expect(p.locator('.cx-edit')).toHaveCount(0)
  expect(await state(p)).toEqual(original)
  await command(p, 'Edit Clipped Content')
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('Enter')
  expect(await state(p)).toMatchObject({ x: original.x + 1, base: original.base })
  await p.keyboard.press('Control+z')
  expect(await state(p)).toEqual(original)
  await command(p, 'Duplicate Clipping Stack')
  await p.getByText('Layers', { exact: true }).first().click()
  await expect(p.locator('[data-clip=member]')).toHaveCount(2)
  await command(p, 'Convert Stack to Group')
  expect((await state(p)).groups).toBe(1)
  await button(p, 'Layer').click()
  await p.getByRole('menuitem').filter({ hasText: 'Pass Through' }).first().click()
  await expect(p.locator('.layer-mode select').first()).toBeDisabled()
  const opacity = p.locator('.layer-mode input[type=number]').first()
  await expect(opacity).toBeEnabled()
  await opacity.fill('75')
  await opacity.press('Enter')
  await expect(opacity).toHaveValue('75')
  await command(p, 'Add Raster Group Mask', 'Group Mask')
  expect((await state(p)).masks).toBe(1)
  await command(p, 'Invert Group Mask', 'Group Mask')
  await command(p, 'Render Group to Hidden Raster Copy', 'Group Mask')
  await expect.poll(async () => (await state(p)).groups).toBe(1)
  await expect(p.locator('.layer')).toHaveCount(7)
  await p.keyboard.press('Control+z')
  await expect(p.locator('.layer')).toHaveCount(6)
  expect(faults).toEqual([])
})
test('Alt boundary and row drag preserve independent stack copies', async ({ page: p }) => {
  await prepare(p)
  const item = p.locator('.layer').first()
  const box = (await item.boundingBox())!
  const toggle = () => item.click({ modifiers: ['Alt'], position: { x: 40, y: box.height - 3 } })
  await toggle()
  await expect(p.locator('[data-clip=member]')).toHaveCount(0)
  await toggle()
  await expect(p.locator('[data-clip=member]')).toHaveCount(1)
  const base = p.locator('.layer[data-clip=base]').first()
  await p.keyboard.down('Alt')
  await base.dragTo(item, { targetPosition: { x: 35, y: 3 } })
  await p.keyboard.up('Alt')
  await expect(p.locator('[data-clip=member]')).toHaveCount(2)
  await expect(p.locator('[data-clip=base]')).toHaveCount(2)
  await p.keyboard.press('Control+z')
  await expect(p.locator('[data-clip=base]')).toHaveCount(1)
})
