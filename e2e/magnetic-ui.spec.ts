import { test, expect, type Page } from '@playwright/test'
import { fixture } from './helpers'
async function start(p: Page) {
  await p.goto('/')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.stage canvas').first()).toBeVisible()
  await p.keyboard.press('l')
  await expect(p.locator('.lp-overlay')).toBeVisible()
  await expect(p.locator('.lp-options')).toBeVisible()
  await zoom(p, 10)
  for (let i = 0; i < 3; i++) await p.keyboard.press('Shift+l')
  await expect(p.locator('.mg-options')).toBeVisible()
}
const info = (p: Page) =>
  p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { current, useWorkspace } = await load('stores/workspace')
    const t = current(useWorkspace.getState()),
      m = t.doc.marquee?.active
    const v = (await load('stores/lasso')).lp()
    return {
      points: v.path.points as { x: number; y: number; k: string }[],
      live: v.mode,
      closed: v.path.closed,
      busy: v.busy,
      preview: v.preview,
      paths: t.doc.marquee?.paths?.length ?? 0,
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

const anchors = (p: Page, n: number) =>
  expect(p.locator('.lp-overlay')).toHaveAttribute('data-anchors', String(n))
const idle = (p: Page) => expect(p.locator('.lp-note')).toHaveAttribute('data-working', 'false')
const move = async (p: Page, x: number, y: number) => {
  const a = await point(p, x, y)
  await p.mouse.move(a.x, a.y)
  await idle(p)
}
test('Magnetic · live edge, automatic pins, correction, local and document history', async ({
  page: p,
}) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await start(p)
  await p.keyboard.press(']')
  await expect(p.locator('.mg-options input[type=number]').first()).toHaveValue('21')
  await p.locator('.mg-options input[type=number]').nth(2).fill('100')
  await click(p, 22, 3)
  await anchors(p, 1)
  expect((await info(p)).points[0]!.x).toBeCloseTo(24, 1)
  await move(p, 22, 14)
  await move(p, 22, 21)
  await expect(p.locator('.lp-overlay')).toHaveAttribute('data-auto', '1')
  await click(p, 24, 28)
  await idle(p)
  await p.keyboard.down('Alt')
  await click(p, 6, 28)
  await p.keyboard.up('Alt')
  await drag(p, 6, 28, 6, 3, 'Alt')
  await idle(p)
  await button(p, 'Edit Selection Path').click()
  await expect(p.locator('.lp-overlay')).toHaveAttribute('data-closed', 'true')
  await click(p, 6, 3)
  await button(p, 'Lock Anchor').click()
  await drag(p, 6, 3, 8, 4)
  await expect(p.locator('.lp-note')).toContainText('Unlock')
  await button(p, 'Lock Anchor').click()
  await drag(p, 6, 3, 8, 4)
  await idle(p)
  const edited = await info(p)
  await p.keyboard.press('Control+z')
  expect((await info(p)).points).not.toEqual(edited.points)
  await p.keyboard.press('Control+Shift+z')
  expect((await info(p)).points).toEqual(edited.points)
  await p.keyboard.press('q')
  expect((await info(p)).quick).toBe(true)
  await p.keyboard.press('Enter')
  await expect.poll(async () => (await info(p)).rev).toBe(1)
  expect((await info(p)).count).toBeGreaterThan(300)
  await p.keyboard.press('Control+z')
  expect((await info(p)).count).toBe(-1)
  await p.keyboard.press('Control+Shift+z')
  expect((await info(p)).count).toBeGreaterThan(300)
  expect(errors).toEqual([])
})
test.describe('Magnetic precision', () => {
  test.use({ deviceScaleFactor: 2 })
  test('DPI, previews, presets, sampling and settings at four resolutions', async ({ page: p }) => {
    test.setTimeout(90000)
    const errors: string[] = []
    p.on('pageerror', (e) => errors.push(e.message))
    await start(p)
    for (const [width, height] of [
      [1280, 720],
      [1366, 768],
      [1920, 1080],
      [2560, 1440],
    ] as const) {
      await p.setViewportSize({ width, height })
      await button(p, 'Magnetic Lasso Settings').click()
      await expect(p.locator('dialog')).toBeInViewport()
      await p.locator('dialog select').first().selectOption('mgCanny')
      await p.keyboard.press('Escape')
      await button(p, 'Edge Preview').click()
      await expect
        .poll(() =>
          p.evaluate(async () => {
            const key = '/src/stores/magnetic.ts'
            return !!(await import(key)).mg().stats
          }),
        )
        .toBe(true)
      await button(p, 'Edge Preview').click()
      for (const z of [0.25, 0.5, 1, 2, 4, 8, 16]) {
        await zoom(p, z)
        await p.keyboard.down('Control')
        await click(p, 24, 16)
        await p.keyboard.up('Control')
        await anchors(p, 1)
        expect(Math.abs((await info(p)).points[0]!.x - 24) * z).toBeLessThan(1.1)
        await p.keyboard.press('Escape')
        await anchors(p, 0)
      }
    }
    await button(p, 'Magnetic Presets').click()
    await expect(p.locator('dialog option')).toHaveCount(20)
    await p.locator('dialog input').fill('Custom wire')
    await button(p, 'Save Current Settings').click()
    await expect(p.locator('dialog option')).toHaveCount(21)
    await button(p, 'Use Preset').click()
    await p.locator('.language select').selectOption('ko')
    await expect(p.locator('.mg-options')).toContainText('자석 올가미 도구')
    await p.locator('.language select').selectOption('en')
    await click(p, 23, 12)
    await p.keyboard.press('Escape')
    await idle(p)
    await anchors(p, 0)
    await p.keyboard.press('Shift+l')
    await expect(p.locator('.mg-options')).toHaveCount(0)
    expect(errors).toEqual([])
  })
})

test('Magnetic · 8192px at 400%, auto pin, Space, edit, close on start', async ({ page: p }) => {
  test.setTimeout(90000)
  await p.goto('/')
  await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { createDocument } = await load('core/document/model'),
      { resources } = await load('services/resources'),
      { useWorkspace: w } = await load('stores/workspace')
    const c = document.createElement('canvas')
    c.width = c.height = 320
    const g = c.getContext('2d')!
    g.fillStyle = '#313369'
    g.fillRect(120, 126, 80, 68)
    const doc = createDocument(
      { width: 320, height: 320, name: '8K', background: 'transparent' },
      resources.add(await createImageBitmap(c)),
    )
    w.getState().add({
      ...doc,
      width: 8192,
      height: 8192,
      layers: doc.layers.map((l: { x: number; y: number }) => ({ ...l, x: 3936, y: 3936 })),
    })
  })
  await p.keyboard.press('l')
  await expect(p.locator('.lp-options')).toBeVisible()
  await p.locator('.lp-options select').first().selectOption('lpMagnetic')
  await zoom(p, 4)
  await p.locator('.mg-options input[type=number]').nth(2).fill('100')
  const before = Date.now()
  await click(p, 4056, 4062)
  await anchors(p, 1)
  await move(p, 4076, 4062)
  await move(p, 4090, 4062)
  await expect(p.locator('.lp-overlay')).toHaveAttribute('data-auto', '1')
  const pins = (await info(p)).points
  const auto = pins.at(-1)!
  await drag(p, auto.x, auto.y, auto.x + 1, auto.y)
  await idle(p)
  await expect(p.locator('.lp-overlay')).toHaveAttribute('data-auto', '0')
  await drag(p, 4096, 4096, 4104, 4096, 'Space')
  expect((await info(p)).pan.x).toBeGreaterThan(0)
  await click(p, 4136, 4062)
  await idle(p)
  await click(p, 4136, 4130)
  await idle(p)
  await click(p, 4056, 4130)
  await idle(p)
  await click(p, 4056, 4062)
  await expect.poll(async () => (await info(p)).count).toBeGreaterThan(4400)
  console.log('INTERACTION23', Date.now() - before)
})
