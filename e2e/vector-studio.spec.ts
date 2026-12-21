import { test, expect, type Page } from '@playwright/test'
import { button, fixture } from './helpers'
import type { Tab } from '../src/stores/workspace'
async function open(p: Page) {
  await p.setViewportSize({ width: 1280, height: 720 })
  await p.goto('/')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.layer')).toHaveCount(2)
  await p.evaluate(async () => {
    const k = '/src/stores/workspace.ts'
    ;(await import(k)).useWorkspace.getState().zoom(12)
  })
  await p.keyboard.press('p')
  const stage = p.locator('.vx-stage')
  await expect(stage).toBeVisible()
  const b = (await stage.boundingBox())!
  return async (x: number, y: number, dx = 0, dy = 0) => {
    const u = b.x + b.width / 2 + (x - 24) * 12,
      v = b.y + b.height / 2 + (y - 16) * 12
    await p.mouse.move(u, v)
    await p.mouse.down()
    if (dx || dy) await p.mouse.move(u + dx * 12, v + dy * 12, { steps: 5 })
    await p.mouse.up()
  }
}
async function status(p: Page) {
  return p.evaluate(async () => {
    const k = '/src/services/selection.ts',
      t: Tab = (await import(k)).getTab()
    const l = t.doc.layers.find((l) => l.id === t.doc.activeLayerId)!
    const v = l.vectorMask,
      p = v?.path ?? t.doc.vectors?.work
    const out = '/src/engines/file/output.ts',
      ctx = (await import(out)).render(t.doc)
    return {
      closed: p?.parts[0]?.closed,
      count: p?.parts[0]?.anchors.length,
      id: v?.id,
      source: l.resourceId,
      n: t.past.length,
      density: v?.density,
      feather: v?.feather,
      alpha: [1, 12, 22].map((x) => ctx.getImageData(x, 16, 1, 1).data[3]),
    }
  })
}
test('Vector studio · Pen, rubber band, curve handles, split, mask, properties and history', async ({
  page: p,
}, info) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  const draw = await open(p),
    stage = p.locator('.vx-stage'),
    before = await status(p)
  await draw(5, 5)
  await p.mouse.move(364, 290)
  await expect(stage.locator('[data-rubber]')).toHaveCount(1)
  expect((await status(p)).n).toBe(before.n + 1)
  await draw(13, 4, 4, 0)
  await expect(stage.locator('[data-handle]')).toHaveCount(2)
  await p.keyboard.press('Control+z')
  expect((await status(p)).count).toBe(1)
  await p.keyboard.press('Control+y')
  await expect(stage.locator('[data-handle]')).toHaveCount(2)
  await draw(20, 11)
  await draw(20, 26)
  await draw(5, 26)
  await draw(5, 5)
  await expect.poll(async () => (await status(p)).closed).toBe(true)
  expect((await status(p)).alpha).toEqual([255, 255, 255])
  const tool = p.locator('.vx-bar select').first()
  await tool.selectOption('vxPoint')
  await draw(12, 26)
  expect((await status(p)).count).toBe(6)
  await p.keyboard.press('a')
  await draw(12, 16)
  await expect(stage.locator('[data-path-bounds]')).toHaveCount(1)
  await p.keyboard.press('Shift+a')
  await expect(tool).toHaveValue('vxDirect')
  await draw(13, 4)
  const handle = stage.locator('[data-handle=out]').first(),
    b = (await handle.boundingBox())!
  const base = await status(p)
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await p.mouse.down()
  await p.mouse.move(b.x + 30, b.y + 42)
  await p.keyboard.press('Escape')
  await p.mouse.up()
  expect(await status(p)).toEqual(base)
  await p.locator('.vx-bar').getByText('Add Vector Mask', { exact: true }).click()
  const masked = await status(p)
  expect(masked.alpha).toEqual([0, 255, 0])
  expect(masked.source).toBe(before.source)
  await p.screenshot({ path: info.outputPath('mask.png') })
  const panel = p.locator('.vx-panel')
  const density = panel.getByRole('spinbutton', { name: 'Density %' })
  await density.fill('50')
  await density.press('Enter')
  expect((await status(p)).alpha).toEqual([128, 255, 128])
  await p.keyboard.press('Control+z')
  expect(await status(p)).toEqual(masked)
  await p.keyboard.press('Control+y')
  expect((await status(p)).density).toBe(0.5)
  await p.locator('.vx-bar').getByText('Transform Path', { exact: true }).click()
  await p.keyboard.press('Shift+ArrowRight')
  await p.keyboard.press('Escape')
  expect((await status(p)).alpha).toEqual([128, 255, 128])
  await p.getByLabel('Language', { exact: true }).first().selectOption('ko')
  await expect(p.locator('.vx-bar')).toContainText('벡터 마스크')
  await p.getByLabel('언어', { exact: true }).first().selectOption('en')
  await button(p, 'Layers').click()
  await expect(p.locator('.vx-thumb')).toHaveCount(1)
  await p.locator('.vx-thumb').click({ modifiers: ['Shift'] })
  expect((await status(p)).alpha).toEqual([255, 255, 255])
  await p.keyboard.press('Control+z')
  expect((await status(p)).alpha).toEqual([128, 255, 128])
  expect(errors).toEqual([])
})
test('Vector studio · Curvature Pen, open work, saved paths, close copy, selection and tracing', async ({
  page: p,
}) => {
  const draw = await open(p),
    panel = p.locator('.vx-panel')
  await p.keyboard.press('Shift+p')
  await expect(p.locator('.vx-bar select').first()).toHaveValue('vxCurve')
  await draw(4, 12)
  await draw(12, 4)
  await draw(20, 12)
  await draw(12, 22)
  await p.keyboard.press('Enter')
  await panel.getByLabel('Path name').fill('Jewelry')
  await panel.getByText('Save Work Path', { exact: true }).click()
  await expect(panel.locator('.vx-row')).toContainText('Jewelry')
  await p.locator('.vx-bar').getByText('Add Vector Mask', { exact: true }).click()
  await p.getByRole('dialog').getByText('Cancel', { exact: true }).click()
  expect((await status(p)).id).toBeUndefined()
  await p.locator('.vx-bar').getByText('Add Vector Mask', { exact: true }).click()
  await p.getByRole('dialog').getByText('Close Path', { exact: true }).click()
  expect((await status(p)).closed).toBe(true)
  await p.keyboard.press('Control+Enter')
  await expect
    .poll(() =>
      p.evaluate(async () => {
        const k = '/src/services/selection.ts'
        return (await import(k)).getTab().doc.marquee?.active?.count
      }),
    )
    .toBeGreaterThan(20)
  await panel.locator('summary').filter({ hasText: 'Make Work Path' }).click()
  await panel.getByRole('button', { name: 'Make Work Path', exact: true }).click()
  await expect(panel).toContainText('Contour error')
})
