import { test, expect, type Page } from '@playwright/test'
import { button } from './helpers'
async function setup(page: Page) {
  await page.goto('/')
  await button(page, 'File').waitFor()
  await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState()
    w.add(
      (await load('core/document/model')).createDocument({
        width: 640,
        height: 400,
        name: 'Paint',
        background: 'transparent',
      }),
    )
    w.perform({ kind: 'newLayer' })
    w.zoom(1)
  })
  await page.keyboard.press('b')
  await expect(page.locator('.br-options')).toBeVisible()
  const box = (await page.locator('.stage').boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}
async function read(page: Page, x = 320, y = 200) {
  return page.evaluate(
    async ({ x, y }) => {
      const load = (s: string) => import('/src/' + s + '.ts')
      const t = (await load('services/selection')).getTab()
      const g = (await load('engines/file/output')).render(t.doc)
      const rgba = Array.from(g.getImageData(x, y, 1, 1).data)
      return { rgba, n: t.past.length }
    },
    { x, y },
  )
}
test('Brush B · paint, live preview, cancel, Shift line, shortcuts and sampling', async ({
  page,
}) => {
  const issues: string[] = []
  page.on('pageerror', (e) => issues.push(e.message))
  const { x, y } = await setup(page)
  const base = await read(page)
  expect(base.rgba).toEqual([0, 0, 0, 0])
  await page.mouse.move(x, y)
  await expect(page.locator('.br-cursor')).toHaveCSS('width', '30px')
  await page.mouse.down()
  await page.mouse.move(x + 50, y + 15)
  await page.waitForFunction(async () => {
    const name = 'brush'
    return !!(await import('/src/services/' + name + '.ts')).usePaintPreview.getState().frame
  })
  expect(await read(page)).toEqual(base)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  expect(await read(page)).toEqual(base)
  await page.mouse.click(x - 100, y)
  await page.keyboard.down('Shift')
  await page.mouse.click(x + 100, y)
  await page.keyboard.up('Shift')
  expect(await read(page)).toEqual({ rgba: [0, 0, 0, 255], n: base.n + 2 })
  await page.keyboard.press('Control+z')
  expect((await read(page)).rgba[3]).toBe(0)
  await page.keyboard.press('Control+y')
  expect((await read(page)).rgba[3]).toBe(255)
  await page.keyboard.press('x')
  await page.keyboard.down('Alt')
  await page.mouse.click(x, y)
  await page.keyboard.up('Alt')
  await expect(page.locator('.br-swatches button').first()).toHaveCSS(
    'background-color',
    'rgb(0, 0, 0)',
  )
  await page.keyboard.press('5')
  await page.keyboard.press('Shift+2')
  await page.keyboard.press('BracketRight')
  await page.keyboard.press('Shift+BracketLeft')
  const numbers = page.locator('.br-options input')
  for (const [i, v] of [33, 95, 50, 20].entries())
    await expect(numbers.nth(i)).toHaveValue(String(v))
  await page.keyboard.down('Alt')
  await page.mouse.move(x, y)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(x + 10, y + 10)
  await page.mouse.up({ button: 'right' })
  await page.keyboard.up('Alt')
  await expect(numbers.first()).toHaveValue('43')
  expect((await read(page)).n).toBe(base.n + 2)
  await page.keyboard.press('d')
  await page.keyboard.press('CapsLock')
  await expect(page.locator('.br-cursor')).toHaveClass(/precise/)
  await page.keyboard.press('h')
  await page.mouse.click(x, y - 100)
  expect((await read(page)).n).toBe(base.n + 2)
  expect(issues).toEqual([])
})
test('Brush options, colors, presets, persistence, language and five screen sizes', async ({
  page,
}) => {
  const { x, y } = await setup(page)
  await page.locator('.br-swatches button').first().click()
  const hex = page.getByLabel('HEX', { exact: true })
  await hex.fill('#12')
  await expect(button(page, 'OK')).toBeDisabled()
  await hex.fill('#32C5FF')
  await button(page, 'OK').click()
  await page.mouse.click(x, y)
  expect((await read(page)).rgba).toEqual([50, 197, 255, 255])
  await button(page, 'Brush Settings').click()
  const panel = page.locator('.br-panel')
  await expect(panel).toBeVisible()
  await panel.getByRole('button', { name: 'Soft Shading' }).click()
  await expect(page.locator('.br-options input').first()).toHaveValue('150')
  await panel.getByRole('button', { name: 'Save Preset' }).click()
  await page.locator('.br-options select').first().selectOption('brFine')
  await page.locator('.br-options select').first().selectOption('brCustom')
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1920, 1080],
    [2560, 1440],
    [3840, 2160],
  ] as const) {
    await page.setViewportSize({ width, height })
    for (const lang of ['en', 'ko']) {
      await page.evaluate(async (lang) => {
        const s = 'i18n'
        ;(await import('/src/' + s + '/index.ts')).setLanguage(lang)
      }, lang)
      await expect(panel.locator('strong').first()).toHaveText(
        lang === 'ko' ? '브러시 설정' : 'Brush Settings',
      )
      await expect(page.locator('.br-options input').first()).toHaveValue('150')
      expect(await panel.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(2)
      if (process.env.BARA_SAMPLES && width === 1280)
        await page.screenshot({ path: '.tmp/31' + lang + '.png' })
    }
  }
  await page.reload()
  await expect(page.locator('.br-swatches button').first()).toHaveCSS(
    'background-color',
    'rgb(50, 197, 255)',
  )
  await page.keyboard.press('b')
  await expect(page.locator('.br-options input').first()).toHaveValue('150')
})
test('Pen pressure, second pointer, cancel, unexpected capture loss, blur, outside and tab change', async ({
  page,
}) => {
  const { x, y } = await setup(page)
  const stage = page.locator('.stage canvas').first()
  await page.evaluate(async () => {
    const s = 'brush'
    ;(await import('/src/stores/' + s + '.ts')).adjust({ pressure: true, size: 60 })
  })
  const event = (name: string, pressure: number, id = 4, dx = 0) =>
    stage.dispatchEvent(name, {
      pointerId: id,
      clientX: x + dx,
      clientY: y,
      pointerType: 'pen',
      bubbles: true,
      button: 0,
      pressure,
      tiltX: 30,
      twist: 90,
    })
  const before = await read(page)
  for (const end of ['pointercancel', 'lostpointercapture', 'blur']) {
    await event('pointerdown', 0.5)
    await event('pointermove', 1, 7, 100)
    if (end === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    else await event(end, 0.5)
    await event('pointerup', 0)
    expect(await read(page)).toEqual(before)
  }
  await event('pointerdown', 0.1)
  await event('pointerup', 0)
  expect((await read(page)).rgba[3]).toBe(255)
  expect((await read(page, 335)).rgba[3]).toBe(0)
  await event('pointerdown', 1)
  await event('pointerup', 0)
  expect((await read(page, 335)).rgba[3]).toBe(255)
  await page.mouse.move(x, y + 80)
  await page.mouse.down()
  await page.mouse.move(0, 0)
  await page.mouse.up()
  const done = await read(page)
  expect(done.n).toBe(before.n + 3)
  await event('pointerdown', 1, 4, -100)
  await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState()
    const id = w.activeId
    w.add(
      (await load('core/document/model')).createDocument({
        width: 60,
        height: 40,
        name: 'Second',
        background: 'transparent',
      }),
    )
    w.activate(id)
  })
  await event('pointerup', 1, 4, -100)
  expect(await read(page)).toEqual(done)
})

test('Architectural window frame at 400 percent, a separate ink layer and snapped screen diameter', async ({
  page,
}) => {
  const { x, y } = await setup(page)
  await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState()
    const c = document.createElement('canvas')
    c.width = 640
    c.height = 400
    const g = c.getContext('2d')!
    g.fillStyle = '#888888'
    g.fillRect(0, 0, 640, 400)
    g.fillStyle = '#bcd9ff'
    g.fillRect(291, 171, 58, 58)
    const id = (await load('services/resources')).resources.add(await createImageBitmap(c))
    w.add(
      (await load('core/document/model')).createDocument(
        { name: 'Facade', width: 640, height: 400, background: 'transparent' },
        id,
      ),
    )
    w.perform({ kind: 'newLayer' })
    w.zoom(4)
  })
  await page.locator('.br-options select').first().selectOption('brFine')
  await expect(page.locator('.stage > canvas.paint-canvas')).toHaveCount(1)
  await page.mouse.move(x - 120, y - 120)
  await expect(page.locator('.br-cursor')).toHaveCSS('width', '12px')
  await page.mouse.click(x - 120, y - 120)
  await page.keyboard.down('Shift')
  for (const [a, b] of [
    [120, -120],
    [120, 120],
    [-120, 120],
    [-120, -120],
  ] as const)
    await page.mouse.click(x + a, y + b)
  await page.keyboard.up('Shift')
  expect((await read(page, 320, 170)).rgba).toEqual([0, 0, 0, 255])
  expect((await read(page)).rgba).toEqual([188, 217, 255, 255])
  expect((await read(page, 320, 165)).rgba).toEqual([136, 136, 136, 255])
})
