const version = JSON.parse(readFileSync('package.json', 'utf8')).version
import { test, expect, type Page } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { unzipSync, strFromU8 } from 'fflate'
import { fixture, button, menu } from './helpers'
const open = async (p: Page) => {
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.layer')).toHaveCount(2)
}
test.beforeEach(async ({ page }) => {
  mkdirSync('.tmp', { recursive: true })
  await page.addInitScript(() =>
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true }),
  )
  await page.goto('/')
})
test('localized help, keyboard navigation, focus return and actual shortcut registry', async ({
  page: p,
}) => {
  const help = button(p, 'Help')
  await help.focus()
  await p.keyboard.press('ArrowDown')
  await expect(p.getByRole('menuitem').first()).toBeFocused()
  await p.keyboard.press('ArrowDown')
  await p.keyboard.press('Enter')
  await expect(p.locator('dialog')).toContainText(version)
  await p.keyboard.press('Escape')
  await expect(help).toBeFocused()
  await menu(p, 'Help', 'Keyboard Shortcuts')
  await expect(p.locator('.key-list')).toBeVisible()
  const keys = await p
    .locator('.key-list button')
    .evaluateAll((rows) =>
      rows
        .map((r) => [r.querySelector('span')!.textContent, r.querySelector('kbd')!.textContent])
        .filter((pair) => pair[1]),
    )
  writeFileSync('.tmp/bindings.json', JSON.stringify(keys))
  expect(new Set(keys.map((x) => x[1])).size).toBe(keys.length)
  await p.keyboard.press('Escape')
  for (const name of [
    'Getting Started',
    'Supported File Formats',
    'Known Limitations',
    'System Information',
    'Diagnostics',
    'Third Party Licenses',
  ]) {
    await menu(p, 'Help', name)
    await expect(p.locator('.help-content')).toBeVisible()
    await p.keyboard.press('Escape')
  }
  await p.locator('.titlebar .language select').selectOption('ko')
  await menu(p, '도움말', '시작하기')
  await expect(p.locator('dialog li')).toHaveCount(12)
})
test('scale grid, menu reachability and large export dialog on a short display', async ({
  page: p,
}) => {
  test.setTimeout(90000)
  await open(p)
  let min = Infinity
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1440, 900],
    [1600, 900],
    [1920, 1080],
    [2560, 1440],
    [3840, 2160],
  ] as const) {
    await p.setViewportSize({ width, height })
    const failure = await p.evaluate(async () => {
      const load = (s: string) => import(s)
      const { updateLayout } = await load('/src/workspace/layout/store.ts')
      const { scales } = await load('/src/workspace/layout/model.ts')
      const failures = []
      let min = Infinity
      for (const scale of scales) {
        updateLayout((l: { appearance: { scale: number } }) => {
          l.appearance.scale = scale
        })
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        const stage = document.querySelector('.stage')!.getBoundingClientRect()
        min = Math.min(min, stage.width)
        for (const el of document.querySelectorAll(
          '.titlebar .menu>button,.titlebar .settings,.stage,.status',
        )) {
          const b = el.getBoundingClientRect()
          if (
            b.x < -1 ||
            b.right > innerWidth + 1 ||
            b.bottom > innerHeight + 1 ||
            b.width < 2 ||
            b.height < 2
          )
            failures.push([scale, el.className, el.tagName, b.toJSON()])
        }
      }
      return { failures, min }
    })
    expect(failure.failures).toEqual([])
    min = Math.min(min, failure.min)
  }
  console.log('ALPHA_SCALE', min)
  await p.setViewportSize({ width: 1280, height: 720 })
  await p.locator('.titlebar .language select').selectOption('ko')
  await p.locator('.titlebar .language select').blur()
  await p.keyboard.press('Control+Alt+Shift+s')
  await expect(p.locator('.compare-images')).toBeVisible()
  await p.screenshot({ path: '.tmp/high-scale.png' })
  const dialog = (await p.locator('dialog').boundingBox())!
  expect(dialog.height + dialog.y).toBeLessThanOrEqual(720)
  expect((await p.locator('.file-footer .primary').boundingBox())!.y).toBeLessThan(680)
  expect(await p.locator('dialog').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(
    2,
  )
})
test('isolates unavailable storage, retries quota failures and keeps a second recovery copy intact', async ({
  page: p,
}) => {
  await open(p)
  await p.keyboard.press('Control+j')
  await menu(p, 'File', 'New Document')
  await button(p, 'Create').click()
  const result = await p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { storage } = await load('/src/services/storage/database.ts')
    const { useLibrary } = await load('/src/services/storage/library.ts')
    const { autosave } = await load('/src/services/autosave.ts')
    const { useWorkspace } = await load('/src/stores/workspace.ts')
    const original = storage.put
    storage.put = async () => {
      throw new DOMException('full', 'QuotaExceededError')
    }
    await autosave()
    const errors = useLibrary.getState().errors
    storage.put = original
    await autosave()
    const rows = await storage.list('recovery')
    const bad = rows.find((x: { width: number }) => x.width !== 48)
    await storage.put('recovery', { ...bad, file: new Blob(['invalid']) })
    return {
      errors,
      n: rows.length,
      dirty: useWorkspace.getState().tabs.every((t: { doc: { dirty: boolean } }) => t.doc.dirty),
    }
  })
  expect(result).toEqual({ errors: ['quotaError'], n: 2, dirty: true })
  await p.reload()
  await button(p, 'Recover All').click()
  await expect(p.locator('.layer')).toHaveCount(3)
  await expect(p.locator('.status')).toContainText('Recovered')
  expect(
    await p.evaluate(async () => {
      const load = (s: string) => import(s)
      const { useWorkspace, current } = await load('/src/stores/workspace.ts')
      const tab = current(useWorkspace.getState())
      return [tab.doc.dirty, !!tab.handle, tab.doc.width]
    }),
  ).toEqual([true, false, 48])
  await expect(p.locator('.tabs span')).toHaveCount(1)
})
test('a denied first IndexedDB connection does not disable later reads', async ({ page: p }) => {
  const result = await p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { storage } = await load('/src/services/storage/database.ts?retry')
    const open = indexedDB.open
    indexedDB.open = () => {
      throw new DOMException('denied', 'SecurityError')
    }
    const denied = await storage.list('recovery').then(
      () => false,
      () => true,
    )
    indexedDB.open = open
    return [denied, (await storage.list('recovery')).length]
  })
  expect(result).toEqual([true, 0])
})
test('five tabs keep separate image buffers, zoom and saved dimensions after undo and redo', async ({
  page: p,
}) => {
  test.setTimeout(65000)
  const expected = await p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { useWorkspace, current } = await load('/src/stores/workspace.ts')
    const { createDocument } = await load('/src/core/document/model.ts')
    const { resources } = await load('/src/services/resources.ts')
    const s = useWorkspace.getState()
    const ids = []
    for (let i = 0; i < 5; i++) {
      const c = document.createElement('canvas')
      c.width = 200 + i * 17
      c.height = 100 + i * 13
      const g = c.getContext('2d')!
      g.fillStyle = 'rgb(' + i * 50 + ',35,80)'
      g.fillRect(0, 0, c.width, c.height)
      const doc = createDocument(
        { width: c.width, height: c.height, name: 'Tab' + i, background: 'transparent' },
        resources.add(await createImageBitmap(c)),
      )
      s.add(doc)
      s.zoom(1 + i / 4)
      s.perform({ kind: 'duplicateLayer' })
      s.history('undo')
      s.history('redo')
      ids.push(doc.id)
    }
    for (let i = 0; i < 25; i++) s.activate(ids[(i * 3) % 5])
    return ids.map((id) => {
      s.activate(id)
      const t = current(useWorkspace.getState())
      return [t.doc.width, t.doc.height, t.view.zoom]
    })
  })
  expect(new Set(expected.map((r) => r[2])).size).toBe(5)
  await menu(p, 'File', 'Save All')
  const assets = new Set<string>()
  for (const [w, h, z] of expected) {
    const event = p.waitForEvent('download')
    await button(p, 'Download').click()
    const file = unzipSync(readFileSync(await (await event).path()))
    await button(p, 'File saved').click()
    const doc = JSON.parse(strFromU8(file['document.json']!))
    expect([doc.width, doc.height]).toEqual([w, h])
    expect(JSON.parse(strFromU8(file['workspace.json']!)).zoom).toBe(z)
    const img = Object.keys(file).find((k) => k.startsWith('assets/'))!
    assets.add(Buffer.from(file[img]!).toString('base64'))
  }
  expect(assets.size).toBe(5)
  await expect(p.locator('.tabs i')).toHaveCount(0)
})

test('all creation presets, custom dimensions and four backgrounds are independent', async ({
  page: p,
}) => {
  test.setTimeout(65000)
  const cases = [
    ['fullHD', 1920, 1080],
    ['uhd', 3840, 2160],
    ['square', 1080, 1080],
    ['portrait', 1080, 1920],
    ['a4', 2480, 3508],
    ['texture', 1024, 1024],
    ['textureHD', 2048, 2048],
    ['custom', 321, 123],
  ] as const
  for (const [i, [key, w, h]] of cases.entries()) {
    await menu(p, 'File', 'New Document')
    const d = p.locator('dialog')
    await d.locator('select').first().selectOption(key)
    if (key === 'custom') {
      await d.getByLabel('Width').fill(String(w))
      await d.getByLabel('Height').fill(String(h))
    }
    await d
      .locator('select')
      .last()
      .selectOption(['transparent', 'white', 'black', 'customColor'][i % 4]!)
    await button(p, 'Create').click()
    await expect(p.locator('.status')).toContainText(w + ' × ' + h)
    const result = await p.evaluate(async () => {
      const load = (s: string) => import(s)
      const { current, useWorkspace } = await load('/src/stores/workspace.ts')
      const { composite } = await load('/src/engines/render/canvas.ts')
      const s = useWorkspace.getState(),
        doc = current(s).doc
      const c = document.createElement('canvas')
      c.width = c.height = 1
      const ctx = c.getContext('2d')!
      composite(ctx, doc)
      return {
        tabs: s.tabs.length,
        rgba: [...ctx.getImageData(0, 0, 1, 1).data],
        ppi: doc.resolution,
      }
    })
    expect(result).toEqual({
      tabs: i + 1,
      rgba: [
        [0, 0, 0, 0],
        [255, 255, 255, 255],
        [0, 0, 0, 255],
        [35, 100, 255, 255],
      ][i % 4],
      ppi: key === 'a4' ? 300 : 72,
    })
  }
})
test('damaged import can be followed by project save and another edit', async ({ page: p }) => {
  await open(p)
  await p.keyboard.press('Control+j')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'damage.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('bad') })
  await expect(p.getByRole('alert').first()).toBeVisible()
  await expect(p.locator('.layer')).toHaveCount(3)
  await p.keyboard.press('Control+s')
  const event = p.waitForEvent('download')
  await button(p, 'Download').click()
  expect(unzipSync(readFileSync(await (await event).path()))['manifest.json']).toBeTruthy()
  await button(p, 'File saved').click()
  await expect(p.locator('.status')).toContainText('Saved')
  await p.keyboard.press('Control+j')
  await expect(p.locator('.layer')).toHaveCount(4)
})
