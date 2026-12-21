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
  await p.keyboard.press('Shift+w')
  await expect(p.locator('.qs-options')).toBeVisible()
  await p.locator('.qs-options input[type=number]').first().fill('5')
  await p.keyboard.press('Tab')
  await zoom(p, 10)
}
const info = (p: Page) =>
  p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { current, useWorkspace } = await load('stores/workspace')
    const t = current(useWorkspace.getState()),
      m = t.doc.marquee?.active
    const v = (await load('stores/quick')).quick()
    return {
      progress: v.progress,
      points: t.doc.marquee?.recipe?.strokes?.at(-1)?.points?.length,
      preview: v.ready,
      mask: v.result?.mask.count,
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

const wait = (p: Page, n: number) => expect.poll(async () => (await info(p)).rev).toBe(n)
test('Quick · capture, 500 samples per history entry, undo, redo, add and subtract', async ({
  page: p,
}) => {
  await start(p)
  const a = await point(p, 10, 14)
  await p.mouse.move(a.x, a.y)
  await p.mouse.down()
  await expect(p.locator('.qs-layer')).toHaveAttribute('data-drawing', 'true')
  const timing = await p
    .locator('.stage canvas')
    .first()
    .evaluate((el, a) => {
      const ms = []
      for (let i = 1; i <= 500; i++) {
        const time = performance.now()
        el.dispatchEvent(
          new PointerEvent('pointermove', {
            isPrimary: true,
            pointerId: 1,
            buttons: 1,
            clientX: a.x + (i % 2) * 20,
            clientY: a.y,
            bubbles: true,
          }),
        )
        ms.push(performance.now() - time)
      }
      return [ms[0], ms.sort((x, y) => x - y)[474]]
    }, a)
  console.log('INPUT25', timing)
  await p.mouse.up()
  await wait(p, 1)
  const first = await info(p)
  expect(first.points).toBeGreaterThanOrEqual(500)
  expect(first.count).toBe(24 * 32)
  await drag(p, 34, 15, 36, 16, 'Shift')
  await wait(p, 2)
  expect((await info(p)).count).toBe(48 * 32)
  await drag(p, 34, 15, 36, 16, 'Alt')
  await wait(p, 3)
  expect((await info(p)).count).toBe(24 * 32)
  await p.keyboard.press('Control+z')
  await wait(p, 2)
  expect((await info(p)).count).toBe(48 * 32)
  await p.keyboard.press('Control+Shift+z')
  await wait(p, 3)
  expect((await info(p)).count).toBe(24 * 32)
  await p.keyboard.press('q')
  expect((await info(p)).quick).toBeTruthy()
})
test('Quick · pending cancel, preview, settings, presets and tool cycle', async ({ page: p }) => {
  await start(p)
  await click(p, 9, 14)
  await wait(p, 1)
  const id = (await info(p)).id
  await p.keyboard.press('BracketRight')
  await p.keyboard.press('Shift+BracketLeft')
  const num = p.locator('.qs-options input[type=number]')
  await expect(num.first()).toHaveValue('6')
  await expect(num.nth(1)).toHaveValue('75')
  await p.getByLabel('Preview before applying').check()
  await click(p, 34, 12)
  await expect.poll(async () => (await info(p)).preview).toBe(true)
  expect((await info(p)).mask).toBe(48 * 32)
  await p.keyboard.press('Escape')
  expect((await info(p)).id).toEqual(id)
  await p.evaluate(async () => {
    const path = '/src/services/quick.ts',
      s = await import(path)
    s.refine()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  })
  await p.waitForTimeout(250)
  expect((await info(p)).id).toEqual(id)
  await wait(p, 1)
  await click(p, 34, 12)
  await expect.poll(async () => (await info(p)).preview).toBe(true)
  await p.keyboard.press('Enter')
  await wait(p, 2)
  await button(p, 'Refine Selection').click()
  await expect.poll(async () => (await info(p)).preview).toBe(true)
  await p.keyboard.press('Escape')
  await p.locator('.stage canvas').first().click({ button: 'right' })
  await expect(p.locator('dialog')).toContainText('Preserve Holes')
  await p.keyboard.press('Escape')
  await button(p, 'Quick Selection Presets').click()
  await expect(p.locator('dialog option')).toHaveCount(20)
  await p.keyboard.press('Escape')
  await p.keyboard.press('Shift+w')
  await expect(p.locator('.cw-options')).toBeVisible()
  await p.locator('.cw-button').click({ button: 'right' })
  await p.locator('.qs-flyout button').first().click()
  await expect(p.locator('.qs-options')).toBeVisible()
  await p.keyboard.press('v')
  await p.keyboard.press('w')
  await expect(p.locator('.qs-options')).toBeVisible()
})
test.describe('Quick · precision', () => {
  test.use({ deviceScaleFactor: 2 })
  test('four sizes by seven zooms, quality controls, cursor, Korean', async ({ page: p }) => {
    test.setTimeout(90000)
    const errors: string[] = []
    p.on('pageerror', (e) => errors.push(e.message))
    await start(p)
    let rev = 0
    for (const [width, height] of [
      [1280, 720],
      [1366, 768],
      [1920, 1080],
      [2560, 1440],
    ] as const) {
      await p.setViewportSize({ width, height })
      await expect(p.locator('.cw-button')).toBeInViewport()
      await p
        .getByLabel('Quality Mode', { exact: true })
        .selectOption(width === 1280 ? 'mgQuality' : width === 1366 ? 'mgFast' : 'mgBalanced')
      for (const z of [0.25, 0.5, 1, 2, 4, 8, 16]) {
        await zoom(p, z)
        await p.locator('.qs-options button').first().click()
        await click(p, 12, 16)
        await wait(p, ++rev)
        expect((await info(p)).count).toBe(768)
        expect((await info(p)).box.x).toBe(0)
      }
    }
    await p.locator('.language select').selectOption('ko')
    await expect(p.locator('.qs-options')).toContainText('브러시 크기')
    await p.locator('.language select').selectOption('en')
    expect(errors).toEqual([])
  })
})
