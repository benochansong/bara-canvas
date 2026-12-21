import { test, expect, type Page } from '@playwright/test'
import { fixture } from './helpers'
async function start(p: Page) {
  await p.goto('/')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.stage canvas').first()).toBeVisible()
  await p.keyboard.press('w')
  await expect(p.locator('.cw-options')).toBeVisible()
  await zoom(p, 10)
}
const info = (p: Page) =>
  p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { current, useWorkspace } = await load('stores/workspace')
    const t = current(useWorkspace.getState()),
      m = t.doc.marquee?.active
    const v = (await load('stores/wand')).wand()
    return {
      progress: v.progress,
      sample: v.sample?.hex,
      preview: v.draft?.kind,
      mask: v.mask?.count,
      pan: t.view.pan,
      zoom: t.view.zoom,
      area: m?.sum / 255,
      count: m?.count ?? -1,
      box: m?.box,
      rev: t.past.length,
      id: m?.id,
      slots: t.doc.marquee?.saved.length ?? 0,
      quick: (await load('stores/selection')).prefs().quick,
    }
  })
async function point(p: Page, x: number, y: number) {
  return p.evaluate(
    async ({ x, y }) => {
      const load = (s: string) => import('/src/' + s + '.ts'),
        { current, useWorkspace } = await load('stores/workspace'),
        { documentToScreen } = await load('engines/render/coordinates')
      const s = useWorkspace.getState(),
        t = current(s)
      return documentToScreen(
        { x, y },
        document.querySelector('.stage')!.getBoundingClientRect(),
        t.doc,
        s.area,
        t.view,
      )
    },
    { x, y },
  )
}
async function drag(p: Page, x: number, y: number, u: number, v: number, modifier?: string) {
  const a = await point(p, x, y),
    b = await point(p, u, v)
  await p.mouse.move(a.x, a.y)
  if (modifier) await p.keyboard.down(modifier)
  await p.mouse.down()
  await p.mouse.move(b.x, b.y, { steps: 4 })
  await p.mouse.up()
  if (modifier) await p.keyboard.up(modifier)
}

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function zoom(p: Page, z: number) {
  await p.evaluate(async (z) => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState()
    w.zoom('actual')
    w.zoom(z)
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  }, z)
}
async function click(p: Page, x: number, y: number, dbl = false) {
  const a = await point(p, x, y)
  if (dbl) await p.mouse.dblclick(a.x, a.y)
  else await p.mouse.click(a.x, a.y)
}

const wait = async (p: Page, n: number) => expect.poll(async () => (await info(p)).rev).toBe(n)
test('Wand · alpha, live tolerance, superseded work, settings and history', async ({ page: p }) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await start(p)
  await click(p, 8, 10)
  await wait(p, 1)
  expect(await info(p)).toMatchObject({ count: 768, sample: '#FF0000' })
  await p.keyboard.press('Control+z')
  await wait(p, 0)
  await p.keyboard.press('Control+Shift+z')
  await wait(p, 1)
  await p.getByLabel('Live Preview', { exact: true }).check()
  await click(p, 36, 10)
  await expect.poll(async () => (await info(p)).sample).toBe('#000000')
  await p.keyboard.press('Escape')
  expect((await info(p)).box.x).toBe(0)
  await p.getByLabel('Live Preview', { exact: true }).uncheck()
  await p.getByLabel('Color Matching', { exact: true }).selectOption('cwAlpha')
  await drag(p, 32, 10, 38, 10)
  await wait(p, 2)
  expect((await info(p)).box.x).toBe(24)
  await expect(p.locator('.cw-options input[type=number]').first()).toHaveValue('92')
  await p.keyboard.down('Shift')
  await click(p, 10, 10)
  await p.keyboard.up('Shift')
  await wait(p, 3)
  expect((await info(p)).count).toBe(1536)
  await p.keyboard.down('Alt')
  await click(p, 10, 10)
  await p.keyboard.up('Alt')
  await wait(p, 4)
  expect((await info(p)).count).toBe(768)
  await button(p, 'Magic Wand Presets').click()
  await expect(p.locator('dialog option')).toHaveCount(20)
  await p.locator('dialog input').fill('Palette')
  await button(p, 'Save Current Settings').click()
  await expect(p.locator('dialog option')).toHaveCount(21)
  await button(p, 'Use Preset').click()
  await button(p, 'Magic Wand Settings').click()
  await p.locator('dialog select').first().selectOption('mgAll')
  await p.keyboard.press('Escape')
  await button(p, 'Background by Color').click()
  await p.getByLabel('Background by Color', { exact: true }).selectOption('cwClear')
  await p.keyboard.press('Escape')
  await p.locator('.cw-editor').getByText('Apply', { exact: true }).click()
  await expect.poll(async () => (await info(p)).preview).toBeUndefined()
  expect((await info(p)).count).toBe(768)
  await button(p, 'Quick Mask Preview').click()
  expect((await info(p)).quick).toBe(true)
  expect(errors).toEqual([])
})
test.describe('Wand · precision', () => {
  test.use({ deviceScaleFactor: 2 })
  test('four sizes by seven zooms and bilingual previews', async ({ page: p }) => {
    test.setTimeout(90000)
    await start(p)
    for (const [width, height] of [
      [1280, 720],
      [1366, 768],
      [1920, 1080],
      [2560, 1440],
    ] as const) {
      await p.setViewportSize({ width, height })
      await expect(p.locator('.cw-button')).toBeInViewport()
      await p.getByLabel('Color Matching', { exact: true }).selectOption('cw00')
      await p.getByLabel('Sample Size', { exact: true }).selectOption('5')
      for (const z of [0.25, 0.5, 1, 2, 4, 8, 16]) {
        await zoom(p, z)
        await click(p, 12, 16)
        await expect.poll(async () => (await info(p)).sample).toBe('#FF0000')
        await click(p, 36, 16)
        await expect.poll(async () => (await info(p)).sample).toBe('#000000')
        expect((await info(p)).box.x).toBe(24)
      }
    }
    await p.locator('.language select').selectOption('ko')
    await expect(p.locator('.cw-options')).toContainText('허용 오차')
    await p.locator('.language select').selectOption('en')
    await button(p, 'Similar').click()
    await expect.poll(async () => (await info(p)).preview).toBe('cwSimilar')
    await button(p, 'Cancel').click()
    await button(p, 'Grow').click()
    await expect.poll(async () => (await info(p)).preview).toBe('cwGrow')
    await p.keyboard.press('Escape')
  })
})

test('Wand · simultaneous changes, menu Similar, switching tools and saved preset', async ({
  page: p,
}) => {
  await start(p)
  await click(p, 12, 16)
  await wait(p, 1)
  await button(p, 'Select').click()
  await p
    .getByRole('menuitem')
    .filter({ hasText: /^Similar$/ })
    .first()
    .click()
  await expect.poll(async () => (await info(p)).preview).toBe('cwSimilar')
  await p.keyboard.press('Escape')
  await p.evaluate(async () => {
    const s = '/src/services/wand.ts',
      a = await import(s)
    const request = (x: number) => ({ kind: 'wand', mode: 'replace', point: { x, y: 6 } })
    for (let i = 0; i < 10; i++) a.schedule(request(i), false, 60)
    a.schedule(request(35), true)
    a.cancelWand()
    a.schedule(request(8), true)
    a.schedule(request(36), true)
  })
  await wait(p, 2)
  expect((await info(p)).box.x).toBe(24)
  await p.keyboard.press('l')
  await expect(p.locator('.lp-options')).toBeVisible()
  await p.keyboard.press('w')
  await expect(p.locator('.cw-options')).toBeVisible()
  await button(p, 'Magic Wand Presets').click()
  await p.locator('dialog input').fill('My palette')
  await button(p, 'Save Current Settings').click()
  await p.reload()
  await expect
    .poll(() => p.evaluate(() => JSON.parse(localStorage.getItem('bara.wand.1')!).custom[0].name))
    .toBe('My palette')
})
