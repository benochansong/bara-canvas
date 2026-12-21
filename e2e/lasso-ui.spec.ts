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
async function poly(p: Page, coords: number[][]) {
  for (const [x, y] of coords) await click(p, x!, y!)
}
const square = [
  [6, 5],
  [30, 5],
  [30, 25],
  [6, 25],
]
test('Lasso · close, angles, modifiers, Escape and document history', async ({ page: p }) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await start(p)
  await p.locator('.lp-button').click({ button: 'right' })
  await expect(p.locator('.lp-flyout button')).toHaveCount(4)
  await expect(p.locator('.lp-flyout button').last()).toContainText('Magnetic Lasso Tool')
  await p.locator('.lp-flyout button').nth(1).click()
  await click(p, 6, 5)
  await p.keyboard.down('Shift')
  await click(p, 30, 5.7)
  await p.keyboard.up('Shift')
  expect((await info(p)).points[1]!.y).toBeCloseTo(5, 4)
  await p.keyboard.press('Backspace')
  expect((await info(p)).points).toHaveLength(1)
  await p.keyboard.press('Control+Shift+z')
  expect((await info(p)).points).toHaveLength(2)
  await p.keyboard.press('Control+z')
  await poly(p, square.slice(1))
  await click(p, 6, 5)
  expect(await info(p)).toMatchObject({ count: 480, rev: 1 })
  const original = await info(p)
  await click(p, 14, 11)
  await click(p, 15, 18)
  await p.keyboard.press('Escape')
  expect(await info(p)).toEqual(original)
  await p.keyboard.down('Alt')
  await click(p, 10, 10)
  await p.keyboard.up('Alt')
  await poly(p, [
    [20, 10],
    [20, 20],
  ])
  await click(p, 10, 20, true)
  expect(await info(p)).toMatchObject({ count: 380, rev: 2 })
  await p.keyboard.press('Control+z')
  expect((await info(p)).id).toBe(original.id)
  await p.keyboard.press('Control+Shift+z')
  expect((await info(p)).count).toBe(380)
  await p.keyboard.down('Shift')
  await click(p, 10, 10)
  await p.keyboard.up('Shift')
  await poly(p, [
    [20, 10],
    [20, 20],
    [10, 20],
  ])
  await p.keyboard.press('Enter')
  expect(await info(p)).toMatchObject({ count: 480, rev: 3 })
  await p.keyboard.down('Shift')
  await p.keyboard.down('Alt')
  await click(p, 10, 10)
  await p.keyboard.up('Alt')
  await p.keyboard.up('Shift')
  await poly(p, [
    [20, 10],
    [20, 20],
    [10, 20],
  ])
  await p.keyboard.press('Enter')
  expect(await info(p)).toMatchObject({ count: 100, rev: 4 })
  expect(errors).toEqual([])
})
test('Lasso · hybrid, local edits, path library, feather preview, presets, zoom and pan', async ({
  page: p,
}) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await start(p)
  await p.keyboard.press('Shift+l')
  await p.getByLabel('Edit Before Apply').check()
  await click(p, 6, 5)
  await p.keyboard.down('Alt')
  await drag(p, 7, 5, 16, 9)
  await p.keyboard.up('Alt')
  expect((await info(p)).points.some((a) => a.k === 'free')).toBeTruthy()
  await p.keyboard.press('Shift+l')
  await drag(p, 16, 9, 30, 5)
  await poly(p, [
    [30, 25],
    [6, 25],
  ])
  const before = await info(p)
  expect(before.rev).toBe(0)
  await drag(p, 17, 16, 19, 18, 'Space')
  expect((await info(p)).pan).not.toEqual(before.pan)
  await p.mouse.wheel(0, 80)
  await expect.poll(async () => (await info(p)).zoom).toBeLessThan(before.zoom)
  expect((await info(p)).points).toEqual(before.points)
  await p.keyboard.press('Enter')
  await expect(p.locator('.lp-editor')).toBeVisible()
  await click(p, 18, 25, true)
  expect((await info(p)).points.length).toBe(before.points.length + 1)
  await p.keyboard.press('ArrowUp')
  expect((await info(p)).points.at(-2)!.y).toBeCloseTo(24, 3)
  await p.keyboard.press('Delete')
  expect((await info(p)).points).toEqual(before.points)
  await p.keyboard.press('Control+z')
  await drag(p, 18, 24, 18, 22)
  expect((await info(p)).points.at(-2)!.y).toBeCloseTo(22, 3)
  await p.locator('.lp-options input[type=number]').first().fill('1')
  await button(p, 'Preview Selection').click()
  await expect
    .poll(async () =>
      p.evaluate(async () => {
        const load = (s: string) => import('/src/' + s + '.ts')
        return !!(await load('stores/selection')).prefs().draft?.mask
      }),
    )
    .toBeTruthy()
  await button(p, 'Save Selection Path').click()
  await p.locator('dialog input').fill('Gem')
  await p.locator('dialog').getByRole('button', { name: 'Save Selection Path' }).click()
  await expect(p.locator('dialog')).toHaveCount(0)
  expect((await info(p)).paths).toBe(1)
  await button(p, 'Confirm Selection').click()
  expect((await info(p)).count).toBeGreaterThan(0)
  await button(p, 'Selection Paths').click()
  await p.locator('.sel-list button').first().click()
  await button(p, 'Duplicate Path').click()
  expect((await info(p)).paths).toBe(2)
  await button(p, 'Delete Saved Path').click()
  expect((await info(p)).paths).toBe(1)
  await p.locator('.sel-list button').first().click()
  await button(p, 'Load Selection Path').click()
  expect((await info(p)).closed).toBeTruthy()
  await p.keyboard.press('Escape')
  await button(p, 'Lasso Presets').click()
  await expect(p.locator('dialog option')).toHaveCount(15)
  await p.locator('dialog select').selectOption('7')
  await button(p, 'Duplicate').last().click()
  await expect(p.locator('dialog option')).toHaveCount(16)
  await button(p, 'Use Preset').click()
  await button(p, 'Lasso Settings').click()
  await expect(p.locator('dialog input[aria-label="Auto Close px"]')).toHaveValue('4')
  expect(errors).toEqual([])
})

test.describe('High DPI', () => {
  test.use({ deviceScaleFactor: 2 })
  test('Lasso · freehand, pen cancellation, capture, freehand Alt, input focus and overlays', async ({
    page: p,
  }) => {
    await start(p)
    const errors: string[] = []
    p.on('pageerror', (e) => errors.push(e.message))
    const a = await point(p, 5, 5)
    await p.mouse.move(a.x, a.y)
    await p.mouse.down()
    const captured = await p.locator('.stage canvas').evaluate((c) => c.hasPointerCapture(1))
    expect(captured).toBeTruthy()
    const b = await point(p, 18, 5),
      c = await point(p, 18, 25),
      d = await point(p, 5, 25)
    await p.mouse.move(b.x, b.y, { steps: 10 })
    await p.keyboard.down('Alt')
    await p.mouse.move(c.x, c.y, { steps: 10 })
    await p.keyboard.up('Alt')
    await p.mouse.move(d.x, d.y, { steps: 10 })
    await p.mouse.up()
    const done = await info(p)
    expect(done.area).toBeCloseTo(260, -1)
    await p.mouse.down()
    await p.mouse.move(2, 2)
    await expect.poll(async () => (await info(p)).pan.x).toBeGreaterThan(0)
    await p.evaluate(() => window.dispatchEvent(new Event('blur')))
    await p.mouse.up()
    const stopped = (await info(p)).pan
    await p.waitForTimeout(70)
    expect((await info(p)).pan).toEqual(stopped)
    await zoom(p, 10)
    expect(await info(p)).toEqual(done)
    await p.mouse.move(a.x, a.y)
    await p.mouse.down()
    await p
      .locator('.stage canvas')
      .dispatchEvent('pointercancel', { pointerId: 1, pointerType: 'mouse' })
    await p.mouse.up()
    expect(await info(p)).toEqual(done)
    await p.mouse.down()
    await p.mouse.move(b.x, b.y)
    await p.keyboard.press('Escape')
    await p.mouse.up()
    expect(await info(p)).toEqual(done)
    const input = p.locator('.lp-options input[type=number]').first()
    await input.focus()
    await p.keyboard.press('Backspace')
    expect((await info(p)).id).toBe(done.id)
    await input.fill('0')
    await p.locator('.stage canvas').evaluate(
      (el, ps) => {
        const c = el as HTMLCanvasElement
        // Synthetic PointerEvents are not registered in the browser's native capture table.
        Object.defineProperty(c, 'setPointerCapture', { value: () => {}, configurable: true })
        const pen = (type: string, i: number) =>
          c.dispatchEvent(
            new PointerEvent(type, {
              pointerId: 88,
              pointerType: 'pen',
              buttons: type === 'pointerup' ? 0 : 1,
              clientX: ps[i]!.x,
              clientY: ps[i]!.y,
              pressure: 0.2 + i * 0.1,
              tiltX: 12,
              isPrimary: true,
              bubbles: true,
            }),
          )
        pen('pointerdown', 0)
        pen('pointermove', 1)
        pen('pointercancel', 1)
        pen('pointerdown', 0)
        pen('pointermove', 1)
        pen('pointermove', 2)
        pen('pointerup', 3)
        Reflect.deleteProperty(c, 'setPointerCapture')
      },
      [a, b, c, d],
    )
    expect((await info(p)).count).toBeGreaterThan(200)
    const region = await point(p, 38, 15)
    const grab = () => p.screenshot({ clip: { ...region, width: 4, height: 4 } })
    const before = await grab()
    await p.keyboard.press('q')
    await expect.poll(async () => before.equals(await grab())).toBe(false)
    const out = await p.evaluate(async () => {
      const load = (s: string) => import('/src/' + s + '.ts')
      const { output } = await load('engines/file/output'),
        { defaults } = await load('engines/file/registry')
      const { blob } = await output(
        (await load('services/selection')).getTab().doc,
        defaults('png'),
        new AbortController().signal,
      )
      const g = document.createElement('canvas').getContext('2d')!,
        im = await createImageBitmap(blob)
      g.drawImage(im, 0, 0)
      im.close()
      return [[...g.getImageData(38, 15, 1, 1).data], devicePixelRatio]
    })
    expect(out).toEqual([[0, 0, 0, 0], 2])
    expect(errors).toEqual([])
  })
})
test('Lasso · bilingual toolbar and document points at four viewports and seven zooms', async ({
  page: p,
}) => {
  test.setTimeout(90000)
  await start(p)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.keyboard.press('Shift+l')
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1920, 1080],
    [2560, 1440],
  ] as const) {
    await p.setViewportSize({ width, height })
    for (const z of [0.25, 0.5, 1, 2, 4, 8, 16]) {
      await zoom(p, z)
      await poly(p, [
        [16, 8],
        [32, 8],
        [16, 24],
      ])
      await p.keyboard.press('Enter')
      expect((await info(p)).area).toBeCloseTo(120 + (16 * 128) / 255, 5)
      await p.keyboard.press('Control+d')
    }
  }
  await p.setViewportSize({ width: 1280, height: 720 })
  await p.locator('.language select').selectOption('ko')
  await expect(p.locator('.lp-button')).toHaveAttribute('title', /다각형 올가미/)
  await button(p, '올가미 설정').click()
  await expect(p.locator('dialog')).toContainText('채우기 규칙')
  await p.keyboard.press('Escape')
  expect(errors).toEqual([])
})

test('Lasso · multiselect, convert, reset and redraw an edge, pinch without sampling', async ({
  page: p,
}) => {
  await start(p)
  await p.keyboard.press('Shift+l')
  await p.getByLabel('Edit Before Apply').check()
  await poly(p, square)
  await p.keyboard.press('Enter')
  await expect(p.locator('.lp-editor')).toBeVisible()
  await click(p, 6, 5)
  await p.keyboard.down('Shift')
  await click(p, 30, 5)
  await p.keyboard.up('Shift')
  await p.keyboard.press('ArrowDown')
  expect((await info(p)).points.slice(0, 2).map((a) => a.y)).toEqual([6, 6])
  await click(p, 17, 6)
  await button(p, 'Convert to Freehand').click()
  expect((await info(p)).points).toHaveLength(11)
  await button(p, 'Reset Segment').click()
  expect((await info(p)).points).toHaveLength(4)
  await click(p, 17, 6)
  await button(p, 'Redraw Segment').click()
  await drag(p, 7, 7, 29, 11)
  expect((await info(p)).points.length).toBeGreaterThan(6)
  await p.keyboard.press('Control+z')
  const before = await info(p)
  await p.locator('.stage canvas').evaluate((el) => {
    const c = el as HTMLCanvasElement
    Object.defineProperty(c, 'setPointerCapture', { value: () => {}, configurable: true })
    const send = (type: string, pointerId: number, x: number) =>
      c.dispatchEvent(
        new PointerEvent(type, {
          pointerType: 'touch',
          pointerId,
          buttons: type === 'pointerup' ? 0 : 1,
          clientX: x,
          clientY: 340,
          isPrimary: pointerId === 51,
          bubbles: true,
        }),
      )
    send('pointerdown', 51, 420)
    send('pointerdown', 52, 510)
    send('pointermove', 52, 560)
    send('pointerup', 52, 560)
    send('pointerup', 51, 420)
    Reflect.deleteProperty(c, 'setPointerCapture')
  })
  expect((await info(p)).points).toEqual(before.points)
  expect((await info(p)).zoom).toBeGreaterThan(before.zoom)
})
test('Lasso · 8K high zoom freehand with auto scroll, Space and feather', async ({ page: p }) => {
  test.setTimeout(90000)
  await p.goto('/')
  await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { createDocument } = await load('core/document/model'),
      { useWorkspace: w } = await load('stores/workspace')
    w.getState().add(
      createDocument({ name: 'Large', width: 8192, height: 8192, background: 'transparent' }),
    )
  })
  await expect(p.locator('.stage canvas')).toBeVisible()
  await p.keyboard.press('l')
  await expect(p.locator('.lp-overlay')).toBeVisible()
  await zoom(p, 4)
  await p.locator('.lp-options input[type=number]').first().fill('2')
  const b = (await p.locator('.stage canvas').boundingBox())!
  const x = b.x + b.width * 0.5,
    y = b.y + b.height * 0.5
  await p.mouse.move(x - 180, y - 94)
  await p.mouse.down()
  await p.mouse.move(b.x + b.width - 5, y - 100, { steps: 40 })
  await expect.poll(async () => (await info(p)).pan.x).toBeLessThan(-5)
  await p.mouse.move(x + 140, y + 130, { steps: 12 })
  await p.keyboard.down('Space')
  // Edge dwell time depends on the compositor. Pan back in document coordinates
  // before drawing the lower edge, so its closing line cannot cross the tested seam.
  const offset = (await info(p)).pan.x
  await p.mouse.move(x + 140 - offset, y + 135)
  await p.keyboard.up('Space')
  expect(Math.abs((await info(p)).pan.x)).toBeLessThan(1)
  await p.mouse.move(x + 70, y + 120)
  await p.mouse.move(x - 180, y + 100, { steps: 35 })
  await p.mouse.up()
  await expect.poll(async () => (await info(p)).count, { timeout: 30000 }).toBeGreaterThan(1000)
  expect((await info(p)).rev).toBe(1)
  const pair = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { getTab } = await load('services/selection'),
      { at } = await load('engines/selection/mask')
    return [4095, 4096].map((x) => at(getTab().doc.marquee.active, x, 4096))
  })
  expect(pair).toEqual([255, 255])
})
