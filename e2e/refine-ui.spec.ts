import { test, expect, type Page } from '@playwright/test'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).first()
async function launch(p: Page) {
  await p.goto('/')
  const encoded = await p.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 120
    c.height = 80
    const g = c.getContext('2d')!
    for (const [i, s] of ['#ff0000', '#0000ff', '#00ff00'].entries()) {
      g.fillStyle = s
      g.fillRect(i * 40, 0, 40, 80)
    }
    return c.toDataURL().split(',')[1]!
  })
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'Colors.png',
      mimeType: 'image/png',
      buffer: Buffer.from(encoded, 'base64'),
    })
  await expect(p.locator('.stage canvas').first()).toBeVisible()
}

const studio = (p: Page) => p.locator('.sm-studio')
const act = (p: Page, name: string) => studio(p).getByRole('button', { name, exact: true }).first()
async function open(p: Page, menu = false) {
  if (menu) {
    await button(p, 'Select').click()
    await p.getByRole('menuitem').filter({ hasText: 'Select and Mask' }).first().click()
  } else await p.keyboard.press('Control+Alt+r')
  await expect(studio(p)).toBeVisible()
  await ready(p)
}
async function ready(p: Page) {
  await expect(studio(p).getByRole('status')).toHaveText('Ready', { timeout: 20000 })
}
async function info(p: Page) {
  return p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { get } = await load('stores/refine'),
      { getTab } = await load('services/selection')
    const s = get(),
      t = getTab()
    return {
      past: t.past.length,
      dirty: t.doc.dirty,
      rev: t.stateId,
      tool: s?.tool,
      view: s?.view,
      count: s?.preview?.mask.count,
      area: s?.preview?.mask.sum,
      old: t.doc.marquee?.active?.count,
      undo: s?.undo?.length,
      fg: s?.frame.fg.count,
      bg: s?.frame.bg.count,
      strokes: s?.frame.working.count,
      split: s?.display.position,
      layer: t.doc.activeLayerId,
    }
  })
}
async function stroke(p: Page, from = 0.4, to = 0.6) {
  const canvas = studio(p).locator('canvas').first(),
    b = (await canvas.boundingBox())!
  await p.mouse.move(b.x + b.width * from, b.y + b.height * 0.5)
  await p.mouse.down()
  await p.mouse.move(b.x + b.width * to, b.y + b.height * 0.5, { steps: 8 })
  await p.mouse.up()
  await ready(p)
}

test('Refine · selection-free session, strokes, protections, local history, reset and cancel', async ({
  page: p,
}) => {
  const faults: string[] = []
  p.on('pageerror', (e) => faults.push(e.message))
  await launch(p)
  const before = await info(p)
  await open(p, true)
  await p.keyboard.press('b')
  await stroke(p)
  const v = await info(p)
  expect(v.count).toBeGreaterThan(100)
  expect(v.undo).toBe(1)
  await p.keyboard.press('Control+z')
  await ready(p)
  expect((await info(p)).count).toBe(0)
  await p.keyboard.press('Control+Shift+z')
  await ready(p)
  expect((await info(p)).count).toBe(v.count)
  const mode = studio(p).getByLabel('Mode', { exact: true })
  await mode.selectOption('smFG')
  await stroke(p)
  expect((await info(p)).fg).toBeGreaterThan(0)
  await mode.selectOption('smBG')
  await stroke(p)
  expect((await info(p)).fg).toBe(0)
  await act(p, 'Clear protection').click()
  await ready(p)
  expect((await info(p)).bg).toBe(0)
  await act(p, 'Reset').click()
  await ready(p)
  expect((await info(p)).count).toBe(0)
  await act(p, 'Cancel').click()
  expect(await info(p)).toEqual(before)
  await open(p)
  await p.keyboard.press('w')
  await stroke(p, 0.49, 0.51)
  expect((await info(p)).count).toBeGreaterThan(100)
  await p.keyboard.press('r')
  await stroke(p, 0.28, 0.36)
  await p.keyboard.press('Enter')
  await expect(studio(p)).toHaveCount(0)
  expect((await info(p)).past).toBe(before.past + 1)
  await p.keyboard.press('Control+z')
  expect((await info(p)).old).toBeUndefined()
  expect(faults).toEqual([])
})
test('Refine · views, split, precision controls and bilingual 720p–4K', async ({ page: p }) => {
  test.setTimeout(100000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await launch(p)
  await p.keyboard.press('Control+a')
  await open(p)
  const s = studio(p)
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1920, 1080],
    [2560, 1440],
    [3840, 2160],
  ] as const) {
    await p.setViewportSize({ width, height })
    for (const lang of ['한국어', 'English']) {
      await act(p, lang).click()
      const layout = await s.evaluate((el) => {
        const area = el.querySelector('.sm-stage')!.getBoundingClientRect()
        return {
          stage: area.width,
          overflow: [...el.querySelectorAll('header,aside,.sm-bar,footer')]
            .filter((x) => x.scrollWidth > x.clientWidth + 2)
            .map((x) => x.tagName),
        }
      })
      expect(layout.stage).toBeGreaterThan(width * 0.5)
      expect(layout.overflow).toEqual([])
    }
  }
  await p.setViewportSize({ width: 1280, height: 720 })
  for (const mode of [
    'smOnion',
    'moAnts',
    'smOverlay',
    'moBlackBg',
    'moWhiteBg',
    'moBW',
    'smLayers',
    'moTransparent',
    'smCustom',
    'smSplit',
  ]) {
    await s.getByLabel('View', { exact: true }).selectOption(mode)
    if (mode === 'smCustom') await s.getByLabel('HEX').fill('#88ccff')
  }
  const canvas = s.locator('canvas').first(),
    b = (await canvas.boundingBox())!
  for (const split of ['moPair', 'smBefore', 'smAfter', 'moSplitY', 'moSplitX']) {
    await s.getByLabel('Before and After').selectOption(split)
    await act(p, 'Swap').click()
  }
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await p.mouse.down()
  await p.mouse.move(b.x + b.width * 0.7, b.y + b.height / 2)
  await p.mouse.up()
  expect((await info(p)).split).toBeCloseTo(0.7, 2)
  const number = s.getByRole('spinbutton', { name: 'Feather', exact: true })
  await number.fill('1')
  await ready(p)
  await number.fill('2')
  await ready(p)
  expect((await info(p)).undo).toBe(1)
  await number.blur()
  await p.keyboard.press('Control+1')
  expect((await info(p)).view.zoom).toBe(1)
  await p.keyboard.down('Space')
  await stroke(p)
  await p.keyboard.up('Space')
  expect((await info(p)).view.pan.x).toBeGreaterThan(5)
  await p.keyboard.press('Control+0')
  expect((await info(p)).view.autoFit).toBeTruthy()
  await act(p, 'Polygonal Lasso').click()
  await canvas.click({ position: { x: 150, y: 150 } })
  await p.keyboard.press('Escape')
  await expect(s).toBeVisible()
  await p.keyboard.press('Escape')
  await expect(s).toHaveCount(0)
  expect(errors).toEqual([])
})

test('Refine · trimmed scaled PNG download, no source history, repeated exit', async ({
  page: p,
}) => {
  await launch(p)
  const prev = await info(p)
  await open(p)
  await p.keyboard.press('b')
  await stroke(p)
  const s = studio(p)
  await s.getByLabel('View', { exact: true }).selectOption('smOverlay')
  await s.getByLabel('Output To').selectOption('smPNG')
  await s.getByLabel('Trim transparent pixels').check()
  await s.getByRole('spinbutton', { name: 'Padding' }).fill('3')
  await s.getByRole('spinbutton', { name: 'Scale (%)' }).fill('200')
  await s.getByLabel('File name').fill('Test')
  const dim = await p.evaluate(async () => {
    const path = '/src/stores/refine.ts'
    return (await import(path)).get().preview.mask.box
  })
  const dl = p.waitForEvent('download')
  await act(p, 'Apply').click()
  const file = await dl
  expect(file.suggestedFilename()).toBe('Test.png')
  const data = await (await import('node:fs/promises')).readFile(await file.path())
  const image = await p.evaluate(async (base) => {
    const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + base)).blob())
    const c = document.createElement('canvas')
    c.width = img.width
    c.height = img.height
    const g = c.getContext('2d')!
    g.drawImage(img, 0, 0)
    img.close()
    return {
      w: c.width,
      h: c.height,
      edge: g.getImageData(0, 0, 1, 1).data[3],
      center: [...g.getImageData(c.width / 2, c.height / 2, 1, 1).data],
    }
  }, data.toString('base64'))
  expect(image).toEqual({
    w: (dim.width + 6) * 2,
    h: (dim.height + 6) * 2,
    edge: 0,
    center: [0, 0, 255, 255],
  })
  expect(await info(p)).toEqual(prev)
  for (let i = 0; i < 3; i++) {
    await open(p)
    await act(p, 'Cancel').click()
  }
  expect(await info(p)).toEqual(prev)
})

test('Refine · selection options, context, properties and layer panel reach the same session', async ({
  page: p,
}) => {
  await launch(p)
  await p.keyboard.press('Control+a')
  await p.keyboard.press('m')
  const check = async () => {
    await ready(p)
    expect((await info(p)).count).toBe(120 * 80)
    await act(p, 'Cancel').click()
    await expect(studio(p)).toHaveCount(0)
  }
  await p.locator('.sel-options .sm-entry').click()
  await check()
  await p.locator('.stage').click({ button: 'right' })
  await p.locator('.dropdown .sm-entry').click()
  await check()
  await button(p, 'Select').click()
  await p.getByRole('menuitem').filter({ hasText: 'Selection Overlay' }).first().click()
  await p.locator('.sel-dialog .sm-entry').click()
  await check()
  await p.locator('.layer.chosen').first().click({ button: 'right' })
  await p.locator('.layer-popup button').filter({ hasText: 'Select and Mask' }).first().click()
  await check()
})
