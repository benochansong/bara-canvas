import { test, expect, type Page, type Locator } from '@playwright/test'
import { fixture, button, menu } from './helpers'
async function drag(p: Page, from: Locator, x: number, y: number, cancel = false) {
  const r = (await from.boundingBox())!
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
  await p.mouse.down()
  await p.mouse.move(x, y, { steps: 8 })
  if (cancel) await p.keyboard.press('Escape')
  await p.mouse.up()
}

async function prepare(p: Page) {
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
  await p
    .locator('.select-layer')
    .nth(1)
    .click({ modifiers: ['Control'] })
  await menu(p, 'Layer', 'Link Layers')
  await expect(p.locator('.link-mark')).toHaveCount(2)
  await p.locator('.select-layer').first().click()
  await p.keyboard.press('v')
}
async function state(p: Page) {
  return p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { current, useWorkspace } = await load('/src/stores/workspace.ts')
    const t = current(useWorkspace.getState())
    return {
      links: t.doc.links,
      selected: t.selected,
      clips: t.doc.layers.map((l: { clip?: object }) => l.clip ?? null),
      x: t.doc.layers.slice(1).map((l: { x: number }) => l.x),
    }
  })
}
test('G · linked and independent clipped motion and alpha preview', async ({ page: p }) => {
  await prepare(p)
  await p.keyboard.press('Shift+ArrowRight')
  expect((await state(p)).x).toEqual([10, 10])
  await button(p, 'Temporarily disable link').click()
  await p.keyboard.press('ArrowRight')
  expect((await state(p)).x).toEqual([10, 11])
  await button(p, 'Resume linked editing').click()
  await p.keyboard.press('Shift+ArrowLeft')
  expect((await state(p)).x).toEqual([0, 1])
  await button(p, 'Layer').click()
  await p.getByRole('menuitem').filter({ hasText: 'Clipping preview' }).first().click()
  await p.getByRole('menuitem').filter({ hasText: 'Base alpha preview' }).first().click()
  await expect(p.locator('.clip-exit')).toBeVisible()
  await p.keyboard.press('Escape')
  await expect(p.locator('.clip-exit')).toHaveCount(0)
  await p.locator('.clip-mark').click()
  const st = await state(p)
  expect(st.selected).toEqual([st.clips[2].base])
})
test('H · recover grouped chains and cross-group links from IndexedDB', async ({ page }) => {
  await page.clock.install()
  await prepare(page)
  await page.evaluate(async () => {
    const load = (s: string) => import(s)
    const { current, useWorkspace } = await load('/src/stores/workspace.ts')
    const s = useWorkspace.getState(),
      tab = () => current(useWorkspace.getState())
    s.selectLayers(tab().doc.links[0].ids)
    s.perform({ kind: 'groupLayers' })
    s.perform({ kind: 'duplicateLayer' })
  })
  const before = await state(page)
  expect(before.links).toHaveLength(2)

  await page.clock.fastForward(61000)
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((r) => {
          const q = indexedDB.open('bara-canvas')
          q.onsuccess = () => r(q.result)
        })
        const count = db.transaction('recovery').objectStore('recovery').count()
        return new Promise<number>((r) => {
          count.onsuccess = () => {
            db.close()
            r(count.result)
          }
        })
      }),
    )
    .toBe(1)
  await expect(page.locator('.status')).toContainText('Unsaved changes')
  await page.reload()
  await expect(page.getByRole('dialog')).toContainText('Recovery Center')
  await button(page, 'Recover All').click()
  await expect(page.locator('.status')).toContainText('Recovered')

  const restored = await state(page)
  expect(restored.links).toEqual(before.links)
  expect(restored.clips).toEqual(before.clips)
})
test('I · narrow floating Layers in both locales keeps relationship buttons distinct', async ({
  page: p,
}) => {
  await prepare(p)
  await p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { current, useWorkspace } = await load('/src/stores/workspace.ts')

    const { effect } = await load('/src/services/advanced.ts')
    const s = useWorkspace.getState(),
      tab = () => current(useWorkspace.getState())
    effect(tab(), { op: 'addEffect', type: 'invert' })
    s.selectLayers(tab().doc.links[0].ids)
    s.perform({ kind: 'groupLayers' })
  })
  await drag(p, p.locator('[data-tab=layers]'), 450, 180)
  const box = (await p.locator('.float').boundingBox())!
  await drag(p, p.locator('.corner'), box.x + 222, box.y + 410)
  await p.locator('.fx-badge').click()
  await expect(p.locator('.fx-drawer')).toBeVisible()
  for (const lang of ['ko', 'en']) {
    await p.locator('.language select').selectOption(lang)
    await expect(p.locator('.float .clip-mark')).toBeVisible()
    await expect(p.locator('.float .link-mark')).toHaveCount(2)
    expect(
      await p.locator('.layer[data-clip=member]').evaluate((l) => {
        const { x, right } = l.getBoundingClientRect()
        const boxes = [...l.querySelectorAll('button')]
          .map((b) => b.getBoundingClientRect())
          .filter((b) => b.width > 0)
          .sort((a, b) => a.x - b.x)
        return boxes.every(
          (b, i) => b.x >= x - 1 && b.right <= right + 1 && (!i || b.x >= boxes[i - 1]!.right - 1),
        )
      }),
    ).toBe(true)
    await p.screenshot({ path: '.tmp/relations-' + lang + '.png' })
  }
})
