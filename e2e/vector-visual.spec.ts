import { test, expect } from '@playwright/test'
import { button, fixture } from './helpers'
for (const dpr of [1, 1.25, 1.5, 2])
  test.describe('Vector view ' + dpr, () => {
    test.use({ deviceScaleFactor: dpr, viewport: { width: 1280, height: 720 } })
    test('Anchor and control centers at 12.5% to 3200%', async ({ page: p }, info) => {
      await p.goto('/')
      await p
        .locator('input[type=file]')
        .first()
        .setInputFiles(await fixture(p))
      await expect(p.locator('.layer')).toHaveCount(2)
      const id = await p.evaluate(async () => {
        const load = (k: string) => import('/src/' + k + '.ts'),
          { getTab } = await load('services/selection')
        const { path, component, anchor } = await load('engines/vector/model'),
          { work, create, setVector, documentPath } = await load('services/vectorEditor')
        const a = {
          ...anchor({ x: 22.5, y: 15.25 }),
          out: { x: 27.5, y: 13.25 },
          in: { x: 17.5, y: 17.25 },
          kind: 'symmetric',
        }
        work(
          getTab(),
          path('Lens', [component([a, anchor({ x: 33, y: 22 }), anchor({ x: 12, y: 23 })], true)]),
        )
        create(getTab(), 'work', 'lens')
        const id = documentPath(getTab()).parts[0].anchors[0].id
        setVector({ points: [id] })
        return id as string
      })
      const stage = p.locator('.vx-stage'),
        a = stage.locator('[data-anchor="' + id + '"]'),
        h = stage.locator('[data-handle=out]')
      await expect(h).toBeVisible()
      const b = (await stage.boundingBox())!
      for (const z of [0.125, 0.25, 0.5, 1, 2, 4, 8, 16, 32]) {
        await p.evaluate(async (z) => {
          const k = '/src/stores/workspace.ts'
          ;(await import(k)).useWorkspace.getState().zoom(z)
          await new Promise<void>((r) =>
            requestAnimationFrame(() => requestAnimationFrame(() => r())),
          )
        }, z)
        for (const [node, x, y, width] of [
          [a, -1.5, -0.75, 7],
          [h, 3.5, -2.75, 8],
        ] as const) {
          // Browser SVG geometry excludes the 1.5px painted stroke included in Playwright's box.
          const r = (await node.evaluate((el) => el.getBoundingClientRect().toJSON())) as {
            x: number
            y: number
            width: number
            height: number
          }
          expect(Math.abs(r.x + r.width / 2 - (b.x + b.width / 2 + x * z))).toBeLessThan(0.55)
          expect(Math.abs(r.y + r.height / 2 - (b.y + b.height / 2 + y * z))).toBeLessThan(0.55)
          expect(Math.abs(r.width - width)).toBeLessThan(0.05)
        }
        if (z === 8 && dpr === 1) await p.screenshot({ path: info.outputPath('800.png') })
      }
      const mini = p.locator('.vx-panel .vx-mini').first()
      expect((await mini.boundingBox())!.height).toBeLessThan(110)
      await button(p, 'Layers').click()
      const thumb = p.locator('.vx-thumb canvas')
      expect((await thumb.boundingBox())!.width).toBeLessThan(36)
    })
  })
test('Vector layer · drag, Alt-copy, replace cancellation and history', async ({ page: p }) => {
  await p.goto('/')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  const rows = p.locator('.layer')
  await expect(rows).toHaveCount(2)
  await p.keyboard.press('Control+j')
  await expect(rows).toHaveCount(3)
  await p.keyboard.press('p')
  await p.locator('.vx-panel').getByText('Ellipse Path', { exact: true }).first().click()
  await p.locator('.vx-bar').getByText('Add Vector Mask', { exact: true }).click()
  await button(p, 'Layers').click()
  const thumb = p.locator('.vx-thumb')
  await expect(rows.first().locator('.vx-thumb')).toHaveCount(1)
  await thumb.dragTo(rows.nth(1))
  await expect(rows.nth(1).locator('.vx-thumb')).toHaveCount(1)
  await p.keyboard.down('Alt')
  await thumb.dragTo(rows.first())
  await p.keyboard.up('Alt')
  await expect(thumb).toHaveCount(2)
  await thumb.first().dragTo(rows.nth(1))
  const dialog = p.getByRole('dialog')
  await expect(dialog).toContainText('already has a vector mask')
  await dialog.getByText('Cancel', { exact: true }).click()
  await expect(thumb).toHaveCount(2)
  await p.keyboard.press('Control+z')
  await expect(thumb).toHaveCount(1)
  await p.keyboard.press('Control+y')
  await expect(thumb).toHaveCount(2)
})
