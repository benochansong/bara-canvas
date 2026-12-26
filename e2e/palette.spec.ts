import { test, expect, type Page } from '@playwright/test'
import { menu, button } from './helpers'
import { mkdir } from 'node:fs/promises'
const d = (p: Page) => p.locator('dialog.pl')
const click = (p: Page, name: string) =>
  d(p).getByRole('button', { name, exact: true }).first().click()
const field = (p: Page, name: string) => d(p).getByLabel(name, { exact: true }).first()
const grid = (p: Page) => d(p).locator('.pl-grid [role=option]')
const open = (p: Page) => menu(p, 'Window', 'Color Library')
async function shot(p: Page, key: string) {
  await mkdir('.tmp/chroma53', { recursive: true })
  await p.screenshot({ path: '.tmp/chroma53/' + key + '.png' })
}
async function create(p: Page, name: string) {
  await click(p, 'New Palette')
  await field(p, 'Palette name').last().fill(name)
  await click(p, 'Create')
  await expect(d(p).locator('.pl-heading')).toContainText(name)
}
test.beforeEach(async ({ page: p }) => {
  test.setTimeout(100000)
  p.setDefaultTimeout(12000)
  p.on('pageerror', (e) => {
    throw e
  })
  await p.goto('/')
  await button(p, 'File').waitFor()
  await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    ;(await load('stores/workspace')).useWorkspace
      .getState()
      .add(
        (await load('core/document/model')).createDocument({
          name: 'Palette',
          width: 320,
          height: 240,
          background: 'white',
          color: '',
        }),
      )
  })
  await open(p)
  await expect(grid(p).first()).toBeVisible()
})
test('A · user palette, picker, groups, drag, undo, trash, restart', async ({ page: p }) => {
  await create(p, 'Workshop')
  await click(p, 'Add Swatch')
  const picker = p.locator('.bc-picker')
  await picker.getByLabel('HEX', { exact: true }).fill('#f53065')
  await picker.locator('.primary').click()
  await expect(grid(p)).toHaveCount(1)
  await click(p, '+ Background')
  await expect(grid(p)).toHaveCount(2)
  await click(p, '+ Foreground')
  await expect(grid(p)).toHaveCount(3)
  await grid(p).nth(2).dragTo(grid(p).first())
  await expect(grid(p).first()).toContainText('#000000')
  await click(p, 'Undo')
  await expect(grid(p).first()).toContainText('#F53065')
  await grid(p).first().click()
  await grid(p)
    .nth(1)
    .click({ modifiers: ['Control'] })
  await click(p, 'Groups')
  await field(p, 'New group name').fill('Paint')
  await d(p).locator('.pl-inspector').getByText('New Group', { exact: true }).click()
  await field(p, 'Destination group').selectOption({ label: 'Paint' })
  await click(p, 'Move swatches')
  await click(p, 'Paint')
  await expect(grid(p)).toHaveCount(2)
  await shot(p, 'groups')
  await click(p, 'Root')
  await click(p, 'Inspector')
  await grid(p).first().click()
  await click(p, 'Delete')
  await expect(grid(p)).toHaveCount(2)
  await click(p, 'Trash')
  await click(p, 'Restore')
  await click(p, 'My Palettes')
  await expect(grid(p)).toHaveCount(3)
  await p.reload()
  await open(p)
  await expect(grid(p)).toHaveCount(3)
  await expect(d(p).locator('.pl-heading')).toContainText('Workshop')
})
test('B · collections, search, comparison, simulation and exports', async ({ page: p }) => {
  await click(p, 'All Colors')
  await field(p, 'Search').fill('Gold')
  await expect(grid(p).first()).toBeVisible()
  await click(p, 'Similar Colors')
  await expect(d(p).locator('.pl-data').first()).toContainText('Δ', { timeout: 15000 })
  await click(p, 'Reset filters')
  await click(p, 'Filters')
  await click(p, 'Built-in Collections')
  await d(p).locator('[data-palette="Cyber Neon"]').click()
  await click(p, 'Preview')
  await field(p, 'Scene').selectOption('hud')
  await field(p, 'Vision').selectOption('protan')
  await expect(d(p).locator('.hm-scene')).toHaveAttribute('data-scene', 'hud')
  await shot(p, 'preview')
  await click(p, 'Export')
  for (const f of ['PNG', 'SVG', 'CSS', 'ASE', 'GPL', 'bpalette']) {
    await field(p, 'Format').selectOption(f)
    const event = p.waitForEvent('download')
    await click(p, 'Download')
    const file = await event
    expect(file.suggestedFilename().toLowerCase()).toContain('.' + f.toLowerCase())
    if (f === 'PNG') {
      const data = await (await import('node:fs/promises')).readFile((await file.path())!)
      expect([data.readUInt32BE(16), data.readUInt32BE(20)]).toEqual([1920, 1080])
    }
    if (f === 'ASE' || f === 'GPL') {
      const buffer = await (await import('node:fs/promises')).readFile((await file.path())!)
      await d(p)
        .locator('input[type=file]')
        .setInputFiles({
          name: file.suggestedFilename(),
          mimeType: 'application/octet-stream',
          buffer,
        })
      await expect(d(p).locator('.pl-popup')).toContainText('10')
      await click(p, 'Confirm import')
      await expect(d(p).locator('.pl-heading')).toContainText('Cyber Neon')
      await expect(grid(p)).toHaveCount(10)
      await expect(d(p).locator('[role=status]')).toHaveText('Saved')
    }
  }
})
test('C · project undo, native round trip and separate storage', async ({ page: p }) => {
  await click(p, 'Built-in Collections')
  await click(p, 'Palette')
  await click(p, 'Copy to project')
  await expect(d(p).locator('.pl-nav button[aria-pressed=true]').first()).toContainText(
    'Project Colors',
  )
  const read = () =>
    p.evaluate(async () => {
      const load = (s: string) => import('/src/' + s + '.ts')
      const t = (await load('services/selection')).getTab()
      return [t.doc.palettes?.length ?? 0, t.past.length]
    })
  expect(await read()).toEqual([1, 1])
  await click(p, 'Undo')
  expect(await read()).toEqual([0, 0])
  await click(p, 'Redo')
  expect(await read()).toEqual([1, 1])
  const result = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts'),
      io = await load('engines/file/project/io')
    const t = (await load('services/selection')).getTab(),
      signal = new AbortController().signal
    const { doc } = await io.deserialize((await io.serialize(t.doc, t.view, signal)).file, signal)
    return doc.palettes[0].swatches.length
  })
  expect(result).toBe(6)
  await click(p, 'My Palettes')
  await click(p, 'Inspector')
  await click(p, '+ Foreground')
  expect(await read()).toEqual([1, 1])
})
test('D · picker cancellation and harmony metadata', async ({ page: p }) => {
  await click(p, 'Done')
  await menu(p, 'Window', 'Color Studio')
  const picker = p.locator('.bc-picker'),
    hex = picker.getByLabel('HEX', { exact: true })
  const initial = await hex.inputValue()
  await picker.getByText('Color Library', { exact: true }).click()
  await grid(p).nth(1).click()
  await click(p, 'Use color')
  await expect(hex).not.toHaveValue(initial)
  await picker.getByText('Cancel', { exact: true }).click()
  await menu(p, 'Window', 'Color Studio')
  await expect(hex).toHaveValue(initial)
  await picker.getByText('Cancel', { exact: true }).click()
  await menu(p, 'Window', 'Harmony Studio')
  await p.locator('.hm').getByText('Color Library', { exact: true }).click()
  await click(p, 'Save Harmony Palette')
  await expect(grid(p)).toHaveCount(3)
  await expect(d(p).locator('.pl-inspector')).toContainText('triadic')
})
test.describe('high DPI', () => {
  test.use({ deviceScaleFactor: 1.25 })
  test('E · window sizes and indexed search time', async ({ page: p }) => {
    await click(p, 'All Colors')
    for (const [width, height] of [
      [1280, 720],
      [1366, 768],
      [1920, 1080],
      [2560, 1440],
    ] as const) {
      await p.setViewportSize({ width, height })
      if (width === 1366) await click(p, '한국어')
      if (width === 1920) await click(p, 'EN')
      await expect(grid(p).first()).toBeVisible()
      expect(
        await d(p).evaluate(
          (el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1,
        ),
      ).toBe(true)
      await shot(p, 'library-' + width)
    }
    const perf = await p.evaluate(async () => {
      const load = (s: string) => import('/src/core/chroma/palette/' + s + '.ts')
      const { palette, swatch } = await load('model'),
        { index, filter, basic, compare } = await load('search')
      const data = []
      for (const n of [100, 1000, 10000, 50000]) {
        const colors = Array.from({ length: n }, (_, i) =>
          swatch({ v: [(i % 211) / 210, (i % 191) / 190, (i % 173) / 172], a: 1 }, 'Sky ' + i),
        )
        const t = performance.now(),
          rows = index([palette('Test', 'user', colors)]),
          idx = performance.now()
        filter(rows, basic)
        const cold = performance.now()
        let matches = 0
        for (let i = 0; i < 5; i++) matches += filter(rows, { ...basic, q: 'sky ' + i }).length
        const warm = performance.now()
        const distances = compare(
          colors.map((c) => c.color),
          colors[0].color,
          '00',
          '',
        )
        data.push({
          n,
          index: idx - t,
          cold: cold - idx,
          warm: (warm - cold) / 5,
          distance: performance.now() - warm,
          matches,
          count: distances.length,
        })
      }
      return data
    })
    console.log('PALETTE', JSON.stringify(perf))
    expect(perf.map((x) => x.count)).toEqual([100, 1000, 10000, 50000])
    await field(p, 'View').selectOption('Cards')
    await shot(p, 'cards')
  })
})
