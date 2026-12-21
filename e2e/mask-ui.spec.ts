import { test, expect, type Page } from '@playwright/test'
import { fixture, button } from './helpers'
async function open(p: Page) {
  await p.goto('/')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.layer')).toHaveCount(2)
  await p.evaluate(async () => {
    const load = (k: string) => import('/src/' + k + '.ts')
    ;(await load('stores/workspace')).useWorkspace.getState().zoom(8)
    ;(await load('stores/brush')).choose('foreground', { hex: '#2477ab', alpha: 100 })
    ;(await load('stores/drawing')).modify({ size: 7, hardness: 100, flow: 100, opacity: 100 })
  })
}
async function state(p: Page) {
  return p.evaluate(async () => {
    const load = (k: string) => import('/src/' + k + '.ts'),
      t = (await load('services/selection')).getTab(),
      l = (await load('services/layerMask')).layer(t)
    const g = (await load('engines/file/output')).render(t.doc)
    return {
      n: t.past.length,
      id: t.stateId,
      source: l.resourceId,
      mask: l.pasteMask?.id,
      alpha: g.getImageData(12, 16, 1, 1).data[3],
      color: (await load('stores/brush')).ink().hex,
    }
  })
}
async function action(p: Page, key: string) {
  await button(p, 'Layer').click()
  await p
    .getByRole('menuitem')
    .filter({ hasText: /^Layer Mask/ })
    .click()
  await p.getByRole('menuitem', { name: key, exact: true }).click()
}
test('Layer Mask · thumbnail controls, brush, menu, views, cancel, delete, recover edit target', async ({
  page: p,
}, info) => {
  test.setTimeout(100000)
  const errors: string[] = []
  p.on('pageerror', (err) => errors.push(err.message))
  await p.setViewportSize({ width: 1280, height: 720 })
  await open(p)
  const before = await state(p)
  await button(p, 'Add Layer Mask').click()
  const thumb = p.locator('.sm-thumb')
  await expect(thumb).toHaveClass(/br-target/)
  await expect(button(p, 'Add Layer Mask')).toBeDisabled()
  const white = await state(p)
  expect(white).toMatchObject({ color: '#000000', source: before.source, alpha: 255 })
  await thumb.click({ modifiers: ['Alt'] })
  await expect(p.locator('.lm-screen')).toBeVisible()
  expect(await state(p)).toEqual(white)
  await p.keyboard.press('b')
  const b = (await p.locator('.stage > canvas').first().boundingBox())!
  const x = b.x + b.width / 2 - 92,
    y = b.y + b.height / 2 + 4
  await p.mouse.click(x, y)
  await expect.poll(async () => (await state(p)).alpha).toBe(0)
  const black = await state(p)
  expect(black.n).toBe(white.n + 1)
  await p.keyboard.press('x')
  await p.mouse.click(x, y)
  await expect.poll(async () => (await state(p)).alpha).toBe(255)
  await p.keyboard.press('d')
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + 30, y)
  await p.keyboard.press('Escape')
  await p.mouse.up()
  expect((await state(p)).alpha).toBe(255)
  await p.keyboard.press('Control+z')
  expect((await state(p)).alpha).toBe(0)
  await thumb.click({ modifiers: ['Alt'] })
  await expect(p.locator('.lm-screen')).toHaveCount(0)
  await thumb.click({ modifiers: ['Shift'] })
  await expect(p.locator('.lm-off')).toBeVisible()
  expect((await state(p)).alpha).toBe(255)
  await thumb.click({ modifiers: ['Shift'] })
  await p.keyboard.press('Control+i')
  expect((await state(p)).alpha).toBe(255)
  await p.keyboard.press('Control+i')
  expect((await state(p)).alpha).toBe(0)
  await thumb.click({ button: 'right' })
  const pop = p.locator('.lm-popup')
  await expect(pop).toBeVisible()
  await p.keyboard.press('ArrowDown')
  await p.keyboard.press('Escape')
  await expect(pop).toHaveCount(0)
  await thumb.click({ button: 'right' })
  await pop.getByRole('menuitem', { name: 'Mask Overlay' }).click()
  await expect(p.locator('.lm-screen')).toBeVisible()
  await expect(p.locator('.lm-panel')).toBeVisible()
  await p.screenshot({ path: info.outputPath('mask-overlay.png') })
  await p.locator('.lm-panel input[type=number]').fill('128')
  await p.locator('.lm-panel input[type=number]').press('Delete')
  expect((await state(p)).mask).toBe(white.mask)
  await p.locator('.lm-panel input[type=number]').fill('128')
  await p.mouse.click(x, y)
  await expect.poll(async () => (await state(p)).alpha).toBe(128)
  await p.getByText('Layers', { exact: true }).first().click()
  await expect(thumb).toHaveCount(1)
  await p.locator('.layer.chosen .thumbnail').click()
  expect((await state(p)).color).toBe('#2477ab')
  await thumb.click()
  await thumb.click({ modifiers: ['Control'] })
  await expect
    .poll(async () =>
      p.evaluate(async () => {
        const k = '/src/services/selection.ts'
        return (await import(k)).getTab().doc.marquee?.active?.peak
      }),
    )
    .toBe(255)
  await p.keyboard.press('Control+d')
  await action(p, 'Delete Layer Mask')
  await p.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  const gray = await state(p)
  await action(p, 'Delete Layer Mask')
  await p.getByRole('dialog').getByRole('button', { name: 'Delete Mask' }).click()
  await expect(thumb).toHaveCount(0)
  expect(await state(p)).toMatchObject({ color: '#2477ab', source: before.source, alpha: 255 })
  await p.keyboard.press('Control+z')
  await expect(thumb).toHaveClass(/br-target/)
  expect(await state(p)).toEqual(gray)
  await p.getByLabel('Language', { exact: true }).first().selectOption('ko')
  await expect(p.locator('.lm-status')).toContainText('레이어 마스크 편집 중')
  expect(errors).toEqual([])
})
test('Layer Mask · Alt add, unlinked keyboard and pointer move with cancellation, apply and undo', async ({
  page: p,
}) => {
  await open(p)
  await button(p, 'Add Layer Mask').click({ modifiers: ['Alt'] })
  expect((await state(p)).alpha).toBe(0)
  await p.locator('.lm-link').click()
  await p.keyboard.press('v')
  await expect(p.locator('.lm-drag')).toBeVisible()
  const n = (await state(p)).n
  await p.keyboard.press('ArrowRight')
  expect((await state(p)).n).toBe(n + 1)
  await p.mouse.move(420, 300)
  await p.mouse.down()
  await p.mouse.move(460, 340)
  await p.keyboard.press('Escape')
  await p.mouse.up()
  expect((await state(p)).n).toBe(n + 1)
  await p.mouse.move(420, 300)
  await p.mouse.down()
  await p.mouse.move(460, 340)
  await p.mouse.up()
  expect((await state(p)).n).toBe(n + 2)
  const prev = await state(p)
  await action(p, 'Apply Layer Mask')
  await p.getByRole('dialog').getByRole('button', { name: 'Apply Mask' }).click()
  await expect(p.locator('.sm-thumb')).toHaveCount(0)
  expect((await state(p)).alpha).toBe(0)
  await p.keyboard.press('Control+z')
  expect(await state(p)).toEqual(prev)
})
