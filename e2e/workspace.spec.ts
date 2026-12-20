import { test, expect, type Page, type Locator } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { button, fixture, menu } from './helpers'
const picker = (p: Page) => p.locator('.titlebar .workspace-picker')
const tab = (p: Page, key: string) => p.locator('[data-tab="' + key + '"]')
async function drag(p: Page, from: Locator, x: number, y: number, cancel = false) {
  const r = (await from.boundingBox())!
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
  await p.mouse.down()
  await p.mouse.move(x, y, { steps: 8 })
  if (cancel) await p.keyboard.press('Escape')
  await p.mouse.up()
}
async function open(p: Page) {
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.layer')).toHaveCount(2)
}
async function layout(p: Page) {
  return p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { studio } = await load('/src/workspace/layout/store.ts')
    return studio().data.active
  })
}
test.beforeEach(async ({ page }) => {
  await page.goto('/')
})
test('A B H I K · drag, cancel, float, resize, save, bilingual round trip and invalid file', async ({
  page: p,
}) => {
  test.setTimeout(65000)
  await open(p)
  const before = await layout(p)
  await drag(p, tab(p, 'layers'), 550, 300, true)
  expect(await layout(p)).toEqual(before)
  await drag(p, tab(p, 'layers'), 520, 210)
  await expect(p.locator('.float')).toHaveCount(1)
  const c = (await p.locator('.corner').boundingBox())!
  await drag(p, p.locator('.corner'), c.x + 45, c.y - 36)
  await button(p, 'Duplicate Layer').click()
  await expect(p.locator('.layer')).toHaveCount(3)
  await menu(p, 'Window', 'Manage Workspaces')
  await p.getByLabel('Workspace name').fill('나의 작업')
  await button(p, 'Save New Workspace').click()
  await expect(p.getByRole('dialog')).toContainText('Saved')
  const saved = await layout(p)
  const event = p.waitForEvent('download')
  await button(p, 'Export Workspace').click()
  const file = await event,
    bytes = await readFile(await file.path())
  expect(file.suggestedFilename()).toMatch(/bworkspace$/)
  expect(JSON.parse(bytes.toString()).shortcuts).toBeUndefined()
  await p.keyboard.press('Escape')
  await p.locator('.language select').selectOption('ko')
  await expect(picker(p).locator('option:checked')).toHaveText('나의 작업')
  await p.locator('.language select').selectOption('en')
  await p.reload()
  await expect(p.locator('.float')).toHaveCount(1)
  expect((await layout(p)).floats).toEqual(saved.floats)
  const dest = (await tab(p, 'history').boundingBox())!
  await drag(p, tab(p, 'layers'), dest.x + 5, dest.y + 8)
  await expect(p.locator('.float')).toHaveCount(0)
  await drag(p, tab(p, 'navigator'), 60, 330)
  await expect(p.locator('[data-resize=left]')).toHaveCount(1)
  await menu(p, 'Window', 'Manage Workspaces')
  const input = p.getByRole('dialog').locator('input[type=file]')
  await input.setInputFiles({
    name: 'space.bworkspace',
    mimeType: 'application/json',
    buffer: bytes,
  })
  await expect(p.locator('.float')).toHaveCount(1)
  expect((await layout(p)).root).toEqual(saved.root)
  const intact = await layout(p)
  await input.setInputFiles({
    name: 'bad.bworkspace',
    mimeType: 'application/json',
    buffer: Buffer.from('{"script":"bad"}'),
  })
  await expect(p.getByRole('alert')).toContainText('invalid')
  expect(await layout(p)).toEqual(intact)
  p.once('dialog', (d) => d.accept())
  await menu(p, 'Window', 'Restore Default Layout')
  await expect(picker(p)).toHaveValue('essentials')
})
test('C D F · layout never changes layer identity, redo or dirty state', async ({ page: p }) => {
  await open(p)
  for (let i = 0; i < 3; i++) await p.keyboard.press('Control+j')
  await p.keyboard.press('F2')
  await p.getByRole('dialog').getByRole('textbox').fill('Rename')
  await p.keyboard.press('Enter')
  const sash = p.locator('[data-resize=right]')
  await drag(p, sash, 885, 450)
  await drag(p, tab(p, 'navigator'), 60, 220)
  const info = () =>
    p.evaluate(async () => {
      const load = (s: string) => import(s)
      const { current, useWorkspace } = await load('/src/stores/workspace.ts')
      const a = current(useWorkspace.getState())
      return [a.stateId, a.doc.dirty, a.doc.layers.length, a.past.length]
    })
  const before = await info()
  for (const key of ['photography', 'gameArt', 'design', 'painting', 'minimal', 'essentials']) {
    await picker(p).selectOption(key)
    if (key === 'minimal') {
      await p.locator('.rail').getByLabel('Layers').click()
      await expect(p.locator('.peek')).toBeVisible()
      await p.locator('.stage').click()
      await expect(p.locator('.peek')).toHaveCount(0)
    }
    expect(await info()).toEqual(before)
  }
  await picker(p).blur()
  await p.keyboard.press('Control+z')
  await expect(p.locator('.layer').first()).not.toContainText('Rename')
  await p.locator('[data-active=navigator]').getByLabel('Close Panel').click()
  await p.locator('.stage').click()
  await p.keyboard.press('Tab')
  await expect(p.locator('.pane')).toHaveCount(0)
  await p.keyboard.press('Tab')
  await expect(tab(p, 'layers')).toBeVisible()
  await expect(tab(p, 'navigator')).toHaveCount(0)
  await menu(p, 'View', 'Focus Mode')
  await expect(p.locator('.titlebar')).toHaveCount(0)
  await p.keyboard.press('Escape')
  await expect(p.locator('.titlebar')).toBeVisible()
  await menu(p, 'View', 'Full Screen with Interface')
  await expect
    .poll(() =>
      p.evaluate(() => !!document.fullscreenElement || !!document.querySelector('.exit-focus')),
    )
    .toBe(true)
  console.log('FULLSCREEN', await p.evaluate(() => !!document.fullscreenElement))
  await p.keyboard.press('Escape')
  await expect(p.locator('.titlebar')).toBeVisible()
})
test('J · shortcut conflict, reassignment, persistence and text input guard', async ({
  page: p,
}) => {
  await open(p)
  await menu(p, 'Edit', 'Keyboard Shortcuts')
  await p.getByLabel('Search commands').fill('Duplicate Layer')
  await p.locator('.key-list button').first().click()
  const input = p.getByRole('dialog').getByLabel('Current', { exact: true })
  await input.press('Control+z')
  await expect(p.getByRole('alert')).toContainText('Already assigned')
  await input.press('Control+Shift+k')
  await button(p, 'Apply Settings').click()
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await p.keyboard.press('Control+Shift+k')
  await expect(p.locator('.layer')).toHaveCount(3)
  await p.reload()
  await open(p)
  const search = p.getByRole('searchbox')
  await search.press('Control+Shift+k')
  await expect(p.locator('.layer')).toHaveCount(2)
  await search.blur()
  await p.keyboard.press('Control+Shift+k')
  await expect(p.locator('.layer')).toHaveCount(3)
})
test('E G · seven resolutions, 4K center point, appearance and scaling', async ({ page: p }) => {
  test.setTimeout(60000)
  await p.setViewportSize({ width: 1920, height: 1080 })
  await p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { createDocument } = await load('/src/core/document/model.ts')
    const { useWorkspace } = await load('/src/stores/workspace.ts')
    const { resources } = await load('/src/services/resources.ts')
    const img = document.createElement('canvas')
    img.width = 3840
    img.height = 2160
    img.getContext('2d')!.fillRect(0, 0, 1200, 400)
    useWorkspace
      .getState()
      .add(
        createDocument(
          { width: 3840, height: 2160, name: '4K', background: 'transparent' },
          resources.add(await createImageBitmap(img)),
        ),
      )
  })
  await expect(p.locator('.stage canvas')).toBeVisible()
  await p.locator('.percent').fill('200')
  await p.locator('.percent').press('Enter')
  await drag(p, p.locator('.stage'), 840, 450)
  const center = () =>
    p.evaluate(async () => {
      const load = (s: string) => import(s)
      const { current, useWorkspace } = await load('/src/stores/workspace.ts')
      const { documentPoint } = await load('/src/engines/render/coordinates.ts')
      const s = useWorkspace.getState(),
        t = current(s)
      return [
        t.view.zoom,
        t.doc.width,
        t.doc.height,
        t.doc.dirty,
        documentPoint({ x: s.area.width / 2, y: s.area.height / 2 }, t.doc, s.area, t.view),
      ]
    })
  const original = await center()
  await drag(p, p.locator('[data-resize=right]'), 1510, 370)
  await drag(p, tab(p, 'navigator'), 60, 540)
  await drag(p, tab(p, 'history'), 1300, 380)
  await menu(p, 'Window', 'Interface Settings')
  await p.getByLabel('UI Scale').selectOption('150')
  await p.getByLabel('Brightness').selectOption('light')
  await button(p, 'Apply Settings').click()
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'light')
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1440, 900],
    [1600, 900],
    [1920, 1080],
    [2560, 1440],
    [3840, 2160],
    [1920, 1080],
  ] as const) {
    await p.setViewportSize({ width, height })
    await p.evaluate(
      () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    )
    expect(await center()).toEqual(original)
    const results = await p.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
      const valid = [
        '.titlebar',
        '.toolbar',
        '.status',
        '.settings',
        '.workspace-picker',
        '.float .pane-head',
      ].every((k) => {
        const b = box(k)
        return b.x >= -1 && b.y >= -1 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1
      })
      const stage = box('.stage')
      return { valid, width: stage.width, height: stage.height }
    })
    console.log('SCREEN', width, height, JSON.stringify(results))
    expect(results.valid).toBe(true)
    expect(results.width).toBeGreaterThan(350)
    expect(results.height).toBeGreaterThan(200)
    if (width === 1280) await p.screenshot({ path: '.tmp/layout-light.png' })
  }
})

test('L · fifty dock, float, move, resize, switch, close and restore cycles', async ({
  page: p,
}) => {
  test.setTimeout(150000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await open(p)
  await p.keyboard.press('Control+j')
  const start = Date.now()
  await drag(p, tab(p, 'history'), 480, 190)
  const first = Date.now()
  await drag(p, p.locator('[data-resize=right]'), 930, 330)
  const second = Date.now()
  await drag(p, tab(p, 'history'), 1040, 448)
  const metrics = await p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { stats, studio, updateLayout, showPanel, chooseLayout, dockAt } = await load(
      '/src/workspace/layout/store.ts',
    )
    const { relocate } = await load('/src/workspace/layout/docking.ts')
    const { locations } = await load('/src/workspace/layout/model.ts')
    const { diagnostics } = await load('/src/engines/render/diagnostics.ts')
    const { current, useWorkspace } = await load('/src/stores/workspace.ts')
    const { resources } = await load('/src/services/resources.ts')
    const state = () => current(useWorkspace.getState())
    const next = () => new Promise<void>((r) => requestAnimationFrame(() => r()))
    const initial = state()
    const sample = () => ({
      ...stats,
      draws: diagnostics.get(initial.session)?.count,
      images: resources.count,
      cache: diagnostics.get(initial.session)?.bytes,
    })
    chooseLayout('essentials', true)
    await next()
    await next()
    const before = sample(),
      time = performance.now()
    let actions = 0,
      ms = 0,
      max = 0
    for (let i = 0; i < 50; i++) {
      for (const op of [
        () => dockAt('history', 'left'),
        () =>
          updateLayout((l: unknown) =>
            relocate(l, 'history', {
              kind: 'float',
              frame: { x: 200, y: 200, width: 320, height: 285 },
            }),
          ),
        () => dockAt('history', 'right'),
        () =>
          updateLayout((l: { root: { docks: { right: { size: number } } } }) => {
            l.root.docks.right.size = 300 + i
          }),
        () => chooseLayout('photography'),
        () => chooseLayout('essentials'),
        () => updateLayout((l: unknown) => relocate(l, 'history', { kind: 'close' })),
        () => showPanel('history'),
      ]) {
        const t = performance.now()
        op()
        const dt = performance.now() - t
        ms += dt
        max = Math.max(dt, max)
        actions++
        await next()
        const ids = locations(studio().data.active).flatMap(
          (item: { group: { tabs: string[] } }) => item.group.tabs,
        )
        if (
          new Set(ids).size !== ids.length ||
          ids.length < 5 ||
          studio().warning ||
          !document.querySelector('.stage canvas') ||
          document.querySelector('.pane-body:empty') ||
          state().doc !== initial.doc ||
          state().past !== initial.past ||
          resources.count !== before.images
        )
          throw Error('cycle ' + i + ' action ' + actions)
      }
    }
    await next()
    await next()
    return {
      before,
      after: sample(),
      time: performance.now() - time,
      actions,
      mean: ms / actions,
      max,
    }
  })
  console.log('CYCLES', JSON.stringify({ ...metrics, drag: first - start, resize: second - first }))
  expect(metrics.after.listeners).toBe(0)
  expect(metrics.after.writes - metrics.before.writes).toBe(metrics.actions)
  expect(errors).toEqual([])
})
