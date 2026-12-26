import { test, expect, type Page } from '@playwright/test'
import { button, menu } from './helpers'
import { mkdir } from 'node:fs/promises'
const modal = (p: Page) => p.locator('dialog.ts')
const click = (p: Page, name: string) =>
  modal(p).getByRole('button', { name, exact: true }).first().click()
const field = (p: Page, name: string) => modal(p).getByLabel(name, { exact: true }).first()
async function shot(p: Page, key: string) {
  await mkdir('.tmp/chroma56', { recursive: true })
  await p.screenshot({ path: '.tmp/chroma56/' + key + '.png' })
}
test.beforeEach(async ({ page: p }) => {
  test.setTimeout(130000)
  p.setDefaultTimeout(17000)
  p.on('pageerror', (e) => {
    throw e
  })
  await p.goto('/')
  await button(p, 'File').waitFor()
  await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const canvas = document.createElement('canvas')
    canvas.width = 480
    canvas.height = 320
    const g = canvas.getContext('2d')!
    for (const [i, color] of ['#ed574e', '#183657', '#40bba7', '#fecc7a'].entries()) {
      g.fillStyle = color
      g.fillRect([0, 192, 336, 432][i]!, 24, 452, 268)
    }
    const id = (await load('services/resources')).resources.add(await createImageBitmap(canvas))
    const doc = (await load('core/document/model')).createDocument(
      { name: 'Field notes', background: 'transparent', color: '', width: 480, height: 320 },
      id,
    )
    ;(await load('stores/workspace')).useWorkspace.getState().add(doc)
  })

  await menu(p, 'Window', 'Theme Studio')
  await modal(p).waitFor()
})
async function info(p: Page, action = '') {
  return p.evaluate(async (action) => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = await load('stores/workspace')
    if (action) w.useWorkspace.getState().history(action)
    const tab = w.current(w.useWorkspace.getState()),
      d = tab.doc,
      b = d.themeBook
    return {
      tokens: b?.tokens.length,
      refs: b?.refs.length,
      first: b?.tokens[0].name,
      dirty: d.dirty,
      layers: d.layers.length,
      state: tab.stateId,
      kind: d.layers.at(-1).adjustment?.kind,
    }
  }, action)
}
test('Global link, rename, compact panel and atomic undo', async ({ page: p }) => {
  const old = await info(p)
  await field(p, 'Name').fill('Ocean')
  await click(p, 'Linked Colors')
  await click(p, '＋ Linked color overlay on selected layers')
  await expect(modal(p).getByRole('status').last()).toContainText('1 links')
  await click(p, 'Apply theme')
  await expect(modal(p)).toHaveCount(0)
  expect(await info(p)).toMatchObject({ refs: 1, first: 'Ocean', dirty: true })
  expect((await info(p, 'undo')).state).toEqual(old.state)
  expect((await info(p, 'redo')).first).toEqual('Ocean')
})
test('Raster color replacement is a reversible adjustment', async ({ page: p }) => {
  const initial = await info(p)
  await click(p, 'Replace Colors')
  await field(p, 'Link first target · color.primary').check()
  await click(p, 'Apply theme')
  await expect(modal(p)).toHaveCount(0)
  expect(await info(p)).toMatchObject({ refs: 1, kind: 'colorReplace', layers: initial.layers + 1 })
  expect((await info(p, 'undo')).state).toEqual(initial.state)
})
for (const [width, height, dpr] of [
  [1280, 720, 1],
  [1366, 768, 1],
  [1920, 1080, 1],
  [2560, 1440, 2],
] as const) {
  test.describe('Display ' + width, () => {
    test.use({ viewport: { width, height }, deviceScaleFactor: dpr })
    test('Theme comparison and cancel', async ({ page: p }) => {
      const before = await info(p)
      await click(p, 'Theme Manager')
      await field(p, 'Source').selectOption('Website')
      await field(p, 'View').selectOption('Light + Dark')
      await expect(modal(p).locator('.ts-scene')).toHaveCount(2)
      await shot(p, 'themes-' + width)
      await click(p, '한국어')
      await expect(modal(p).getByText('테마 관리자').first()).toBeVisible()
      await click(p, 'English')
      for (const item of [
        'Global Colors',
        'Color Variables',
        'Design Tokens',
        'Linked Colors',
        'Global Gradients',
        'Brand Themes',
        'Live Recolor',
        'Replace Colors',
        'Theme Preview',
        'Theme Export',
        'Color Usage',
      ]) {
        await click(p, item)
        await expect(modal(p).locator('aside').last().locator('strong').first()).toHaveText(item)
      }
      expect(
        await modal(p).evaluate(
          (d) =>
            d.scrollWidth <= d.clientWidth + 1 &&
            d.scrollHeight <= d.clientHeight + 1 &&
            Array.from(d.querySelectorAll('aside')).every(
              (a) => a.scrollWidth <= a.clientWidth + 2,
            ),
        ),
      ).toBe(true)
      await p.keyboard.press('Escape')
      await expect(modal(p)).toHaveCount(0)
      expect(await info(p)).toEqual(before)
    })
  })
}
test('Roundtrip · 100 linked layers and source pixels after adjustment', async ({ page: p }) => {
  await click(p, 'Cancel')
  const result = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace
    const { getTab } = await load('services/selection')
    const { insert, commit, preview } = await load('services/themes')
    const { createDocument } = await load('core/document/model')
    const { layerDefaults } = await load('core/layer/model')
    const { makeStyle, makeFx } = await load('engines/styles/model')
    const io = await load('engines/file/project/io')
    const { inspect, project, bind } = await load('core/chroma/theme/properties')
    const { starter } = await load('core/chroma/theme/catalog')
    const { fromHex } = await load('core/chroma/text')
    const { start } = await load('core/chroma/theme/replace')
    const signal = new AbortController().signal
    const tab = getTab(),
      before = await preview(tab, tab.doc, signal)
    const o = start(fromHex('#ed574e'), fromHex('#0000ff'))
    const adjusted = insert(tab.doc, o)
    const after = await preview(tab, adjusted, signal)
    adjusted.layers.at(-1).visible = false
    const hidden = await preview(tab, adjusted, signal)
    const at = (d: ImageData) => Array.from(d.data.slice(480 * 100 * 4, 480 * 100 * 4 + 4))
    const fixture = createDocument({
      name: '100',
      width: 48,
      height: 48,
      background: 'white',
      color: '',
    })
    for (let i = 0; i < 101; i++)
      fixture.layers.push({
        ...layerDefaults('Layer ' + i, 20, 20),
        type: 'raster',
        resourceId: null,
        style: { ...makeStyle(), effects: [makeFx('colorOverlay', { color: '#aaaaaa' })] },
      })
    w.getState().add(fixture)
    const t = getTab(),
      b = starter(),
      v = b.tokens[0]
    const linked = bind(t.doc, b, inspect(t.doc).slice(1, 101), v)
    await commit(t, project(t.doc, linked).doc, t.selected, signal)
    const a = getTab()
    const next = structuredClone(a.doc.themeBook)
    next.tokens[0].color = fromHex('#ff0000')
    next.tokens[0].brand = { palette: 'gone', swatch: 'missing', snapshot: next.tokens[0].color }
    const edit = project(a.doc, next)
    await commit(a, edit.doc, a.selected, signal)
    const saved = getTab()
    const test = await io.serialize(saved.doc, saved.view, signal)
    const reopened = (await io.deserialize(test.file, signal)).doc
    w.getState().history('undo')
    const reverted = getTab()
    return {
      n: edit.changed.length,
      untouched: edit.doc.layers.at(-1) === a.doc.layers.at(-1),
      same: JSON.stringify(inspect(reverted.doc)) === JSON.stringify(inspect(a.doc)),
      reopened: JSON.stringify(inspect(reopened)) === JSON.stringify(inspect(saved.doc)),
      links: reopened.themeBook.refs.length,
      source: tab.doc.layers[1].resourceId === adjusted.layers[1].resourceId,
      before: at(before),
      after: at(after),
      hidden: at(hidden),
    }
  })
  expect(result).toEqual({
    n: 100,
    untouched: true,
    same: true,
    reopened: true,
    links: 100,
    source: true,
    before: [237, 87, 78, 255],
    after: [0, 0, 255, 255],
    hidden: [237, 87, 78, 255],
  })
})
test('Signature themes · role previews, accessibility and render rate', async ({ page: p }) => {
  await click(p, 'Theme Manager')
  await field(p, 'Source').selectOption('Dashboard')
  const names = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { presets } = await load('core/chroma/theme/catalog')
    return presets.filter(
      (v: { name: string }) => v.name.startsWith('BARA ') && !v.name.includes('Sample'),
    ) as { name: string; category: string }[]
  })
  expect(names).toHaveLength(22)
  await mkdir('.tmp/chroma56', { recursive: true })
  for (const [i, v] of names.entries()) {
    await field(p, 'BARA · 75').selectOption(v.category)
    await modal(p).locator('.ts-line').filter({ hasText: v.name }).last().click()
    await expect(modal(p).locator('header em')).toHaveText(v.name)
    await modal(p)
      .locator('.ts-scene')
      .screenshot({ path: '.tmp/chroma56/signature-' + i + '.png' })
  }
  await click(p, 'Global Colors')
  const timing = await modal(p)
    .getByLabel('Alpha', { exact: true })
    .evaluate(async (el) => {
      const input = el as HTMLInputElement
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      const start = performance.now()
      for (let i = 0; i < 40; i++) {
        set.call(input, String(1 - i / 50))
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await new Promise(requestAnimationFrame)
      }
      return 40000 / (performance.now() - start)
    })
  console.log('THEME', JSON.stringify({ signatures: names.length, sliderFPS: timing }))
})
test('Synthetic graph and actual preview timing', async ({ page: p }) => {
  const stats = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { token, empty, theme } = await load('core/chroma/theme/model')
    const { Resolver, Index, validate } = await load('core/chroma/theme/graph')
    const { preview } = await load('services/themes')
    const { getTab } = await load('services/selection')
    const heap = () =>
      (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize
    const t = getTab(),
      startHeap = heap(),
      result = []
    const signal = new AbortController().signal
    for (const n of [100, 1000, 10000]) {
      const b = empty(),
        color = { v: [0.21, 0.55, 0.8], a: 1 }
      for (let i = 0; i < n; i++) b.tokens.push(token('color.' + i, color))
      for (let i = 0; i < 100; i++) {
        const next = theme('theme' + i)
        next.parent = b.themes.at(-1)?.id
        b.themes.push(next)
      }
      b.active = b.themes.at(-1).id
      for (let i = 0; i < n * 5; i++)
        b.refs.push({
          id: 'r' + i,
          sourceDocumentId: 'd',
          layer: 'layer' + (i % n),
          path: 'path' + i,
          type: 'color',
          enabled: true,
          token: b.tokens[i % n].id,
          fallback: color,
          opacity: 1,
        })
      const a = performance.now()
      validate(b)
      const z = performance.now(),
        idx = new Index(b),
        r = new Resolver(b)
      const m = performance.now()
      for (const ref of b.refs.slice(0, 10000)) r.reference(ref)
      const e = performance.now()
      for (const ref of b.refs) r.reference(ref)
      result.push({
        n,
        refs: b.refs.length,
        validation: z - a,
        index: m - z,
        resolve: e - m,
        warmAll: performance.now() - e,
        affected: idx.affected([b.tokens[0].id]).refs.size,
      })
    }
    const start = performance.now()
    for (let i = 0; i < 24; i++) {
      await preview(t, t.doc, signal)
      await new Promise(requestAnimationFrame)
    }
    return {
      ua: navigator.userAgent,
      startHeap,
      stats: result,
      endHeap: heap(),
      previewFPS: 24000 / (performance.now() - start),
    }
  })
  console.log('THEME', JSON.stringify(stats))
  expect(stats.stats.every((v) => v.affected === 5)).toBe(true)
})
