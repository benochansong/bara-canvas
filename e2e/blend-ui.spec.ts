import { test, expect, type Page } from '@playwright/test'
import { fixture, button, menu } from './helpers'
async function open(p: Page) {
  await p.goto('/')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.layer')).toHaveCount(2)
  await p.keyboard.press('Control+j')
  await expect(p.locator('.layer')).toHaveCount(3)
}
async function status(p: Page) {
  return p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { current, useWorkspace } = await load('/src/stores/workspace.ts')
    const t = current(useWorkspace.getState())
    return {
      id: t.stateId,
      past: t.past.length,
      mode: t.doc.layers.at(-1).blendMode,
      data: t.doc.layers.at(-1).blending,
      draft: t.blendDraft,
      dirty: t.doc.dirty,
    }
  })
}
test('G H · split, keyboard, coverages, one commit, cancel, browse, favorites and local presets', async ({
  page: p,
}) => {
  test.setTimeout(90000)
  await open(p)
  const initial = await status(p)
  const mode = p.locator('.layer-mode select').first()
  await mode.click()
  const picker = p.locator('.blend-picker')
  await picker.getByRole('button', { name: 'Favorite · Multiply' }).click()
  await picker.getByRole('button', { name: 'Multiply', exact: true }).hover()
  await expect.poll(async () => (await status(p)).draft?.patch.blendMode).toBe('multiply')
  await p.keyboard.press('Escape')
  await expect.poll(() => status(p)).toEqual(initial)
  await mode.click()
  await picker.locator('input[type=search]').fill('hard')
  await p.keyboard.press('ArrowDown')
  await p.keyboard.press('Enter')
  await expect(mode).toHaveValue('hardMix')
  await p.keyboard.press('Control+z')
  await expect(mode).toHaveValue('normal')
  await menu(p, 'Layer', 'Blending Options')
  const d = p.locator('.blend-sheet'),
    r = d.locator('[data-side=thisLayer]')
  const handle = r.getByRole('slider').nth(1)
  const track = (await r.locator('.blend-track').boundingBox())!
  async function drag(alt: boolean, n: number) {
    const box = (await handle.boundingBox())!
    if (alt) await p.keyboard.down('Alt')
    await p.mouse.move(box.x + 4, box.y + 8)
    await p.mouse.down()
    await p.mouse.move(box.x + 4 + (track.width * n) / 255, box.y + 8, { steps: 6 })
    await p.mouse.up()
    if (alt) await p.keyboard.up('Alt')
  }
  const start = Date.now()
  await drag(false, 36)
  await drag(true, 50)
  console.log('SLIDER two drags ms', Date.now() - start)
  await expect(r.getByRole('slider').first()).toHaveAttribute('aria-valuenow', '36')
  await expect(handle).toHaveAttribute('aria-valuenow', '86')
  await handle.press('Shift+ArrowRight')
  await expect(handle).toHaveAttribute('aria-valuenow', '96')
  await r.getByRole('button', { name: 'White · Split slider' }).click()
  await d.getByLabel('Coverage preview').selectOption('combinedCoverage')
  await expect.poll(async () => (await status(p)).draft?.view).toBe('combinedCoverage')
  await d.getByLabel('Green', { exact: true }).uncheck()
  await d.getByLabel('Blend If channel').selectOption('red')
  await r.locator('input[type=number]').nth(1).fill('85')
  await d.getByLabel('Blend If channel').selectOption('gray')
  await expect(handle).toHaveAttribute('aria-valuenow', '96')
  await p.screenshot({ path: '.tmp/blend-dialog.png' })
  await d.getByRole('button', { name: 'Apply', exact: true }).click()
  const applied = await status(p)
  expect(applied.data.rgb).toEqual([true, false, true])
  expect(applied.data.thisLayer.red.blackInner).toBe(85)
  expect(applied.past).toBe(initial.past + 1)
  await p.keyboard.press('Control+z')
  expect((await status(p)).data).toBeUndefined()
  await p.keyboard.press('Control+Shift+z')
  await expect.poll(() => status(p)).toEqual(applied)
  await menu(p, 'Layer', 'Blending Options')
  for (const id of ['linearDodge', 'vividLight', 'darken'])
    await d.locator('.blend-main select').selectOption(id)
  await d.getByLabel('Red', { exact: true }).uncheck()
  await d.getByRole('button', { name: 'Reset Blend If' }).click()
  await d.getByRole('button', { name: 'Cancel' }).click()
  await expect.poll(() => status(p)).toEqual(applied)
  await menu(p, 'Layer', 'Blending Options')
  await d.getByRole('button', { name: /Blend presets/ }).click()
  await d.getByLabel('Blend presets', { exact: true }).selectOption('presetMetal')
  await d.getByRole('button', { name: 'Load preset' }).click()
  await d.getByLabel('Preset name', { exact: true }).fill('Metal A')
  await d.getByRole('button', { name: 'Save Preset', exact: true }).click()
  await d.getByRole('button', { name: 'Duplicate preset' }).click()
  await d.getByRole('button', { name: 'Delete preset' }).click()
  await d.getByRole('button', { name: 'Cancel' }).click()
  await p.reload()
  const data = await p.evaluate(() => JSON.parse(localStorage.getItem('bara.blending.v1')!))
  expect(data.presets.map((v: { name: string }) => v.name)).toEqual(['Metal A'])
  expect(data.favorites).toEqual(['multiply'])
})
test('J · 24 combinations of locale, scaling and viewport with floating properties', async ({
  page: p,
}) => {
  test.setTimeout(120000)
  await open(p)
  await p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { updateLayout } = await load('/src/workspace/layout/store.ts'),
      { relocate } = await load('/src/workspace/layout/docking.ts')
    updateLayout((l: unknown) =>
      relocate(l, 'properties', {
        kind: 'float',
        frame: { x: 115, y: 154, width: 340, height: 480 },
      }),
    )
  })
  await expect(p.locator('.float .selected-props')).toBeVisible()
  for (const lang of ['en', 'ko']) {
    await p.locator('.language select').selectOption(lang)
    for (const scale of [100, 125, 150]) {
      await p.evaluate(async (value) => {
        const load = (s: string) => import(s)
        const { updateLayout } = await load('/src/workspace/layout/store.ts')
        updateLayout((l: { appearance: { scale: number } }) => {
          l.appearance.scale = value
        })
      }, scale)
      await p
        .locator('.float .selected-props button')
        .filter({ hasText: lang === 'ko' ? '고급 혼합' : 'Advanced Blending' })
        .click()
      const d = p.locator('.blend-sheet')
      await expect(d).toBeVisible()
      for (const [width, height] of [
        [1280, 720],
        [1366, 768],
        [1920, 1080],
        [2560, 1440],
      ] as const) {
        await p.setViewportSize({ width, height })
        await p.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
        )
        expect(
          await d.evaluate((el) => {
            const b = el.getBoundingClientRect(),
              f = el.querySelector('footer')!.getBoundingClientRect()
            const boxes = [...el.querySelectorAll('input,select,button')].map((n) =>
              n.getBoundingClientRect(),
            )
            const valid = boxes.every(
              (r, i) =>
                r.left >= b.left - 1 &&
                r.right <= b.right + 1 &&
                boxes
                  .slice(0, i)
                  .every(
                    (v) =>
                      Math.min(r.right, v.right) - Math.max(r.left, v.left) <= 1 ||
                      Math.min(r.bottom, v.bottom) - Math.max(r.top, v.top) <= 1 ||
                      v.top >= f.top ||
                      r.top >= f.top,
                  ),
            )
            return [
              valid,
              b.top >= 0 && b.bottom <= innerHeight + 1,
              f.bottom <= innerHeight && f.top > b.top,
              el.querySelector('.blend-body')!.scrollWidth <=
                el.querySelector('.blend-body')!.clientWidth + 1,
            ]
          }),
        ).toEqual([true, true, true, true])
        if (width === 1280 && scale === 150)
          await p.screenshot({ path: '.tmp/blend-' + lang + '.png' })
      }
      await p.keyboard.press('Escape')
    }
  }
})
test('I · project download, restart, real open and recovery of channel and clip flags', async ({
  page: p,
}) => {
  await p.addInitScript(() =>
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true }),
  )
  await open(p)
  await p.keyboard.press('Control+Alt+g')
  await menu(p, 'Layer', 'Blending Options')
  const d = p.locator('.blend-sheet')
  await d.locator('.blend-main select').selectOption('linearDodge')
  await d.getByLabel('Blue', { exact: true }).uncheck()
  await d.locator('[data-side=underlying] input[type=number]').nth(2).fill('180')
  await d.locator('.primary').click()
  const before = await status(p)
  const pending = p.waitForEvent('download')
  await p.keyboard.press('Control+s')
  await button(p, 'Download').click()
  const download = await pending,
    path = (await download.path())!
  await button(p, 'File saved').click()
  await p.reload()
  const { readFile } = await import('node:fs/promises')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'blend.bcanvas',
      mimeType: 'application/octet-stream',
      buffer: await readFile(path),
    })
  await expect(p.locator('.clip-mark')).toHaveCount(1)
  expect((await status(p)).data).toEqual(before.data)
  expect((await status(p)).mode).toBe(before.mode)
})

test('Repeated dialogs, command changes, undo and recovery', async ({ page }) => {
  await page.clock.install()
  await open(page)
  const prior = await status(page)
  for (let i = 0; i < 6; i++) {
    await menu(page, 'Layer', 'Blending Options')
    await page.locator('.blend-sheet .primary').click()
  }
  expect(await status(page)).toEqual(prior)
  const elapsed = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { setBlending } = await load('services/advanced'),
      { useWorkspace, current } = await load('stores/workspace'),
      { split } = await load('engines/blend/settings')
    const get = () => current(useWorkspace.getState())
    const t = get().past.length
    for (let i = 0; i < 100; i++) {
      setBlending(get(), 'blendMode', (a: ReturnType<typeof get>) => {
        a.blendMode = i % 2 ? 'softLight' : 'overlay'
        a.opacity = 0.5
        a.blending.enabled = true
        a.blending.thisLayer.gray = split(a.blending.thisLayer.gray, false)
        return a
      })
      useWorkspace.getState().history('undo')
      useWorkspace.getState().history('redo')
    }
    return get().past.length - t
  })
  console.log('net history depth', elapsed)
  const before = await status(page)
  expect(before.mode).toBe('softLight')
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

  expect((await status(page)).data).toEqual(before.data)
  expect((await status(page)).mode).toBe(before.mode)
})
