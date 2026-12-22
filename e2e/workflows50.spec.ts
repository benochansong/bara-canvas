import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { menu, button, fixture } from './helpers'

const ready = async (p: Page) => {
  await p.evaluate(async () => {
    await document.fonts.ready
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  })
}
const capture = async (p: Page, name: string) => {
  await p.mouse.move(0, 0)
  await ready(p)
  await p.screenshot({
    path: '.tmp/screens50/' + name + '.png',
    animations: 'disabled',
    caret: 'hide',
  })
}
async function twilight(p: Page) {
  const data = await p.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 960
    c.height = 540
    const g = c.getContext('2d')
    if (!g) throw Error('Missing test canvas')
    const b = g.createLinearGradient(0, 0, 870, 340)
    b.addColorStop(0, '#122344')
    b.addColorStop(1, '#6870fb')
    g.fillStyle = b
    g.fillRect(0, 0, 960, 540)
    for (let i = 0; i < 4; i++) {
      g.beginPath()
      g.arc(620, 335, 265 - i * 62, 0, Math.PI * 2)
      g.fillStyle = ['#ff9053', '#ffb575', '#fcdf9e', '#ffefcc'][i]!
      g.fill()
    }
    for (let i = 0; i < 3; i++) {
      g.beginPath()
      g.moveTo(0, 215 + i * 75)
      for (let x = 0; x < 1000; x += 4) g.lineTo(x, 308 + Math.sin(x / 166 + i * 2) * 42 + i * 67)
      g.lineTo(960, 540)
      g.lineTo(0, 540)
      g.closePath()
      g.fillStyle = ['#45449c', '#2f3778', '#132046'][i]!
      g.fill()
    }
    return c.toDataURL().split(',')[1]!
  })
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'Twilight.png',
      mimeType: 'image/png',
      buffer: Buffer.from(data, 'base64'),
    })
  await expect(p.locator('.layer')).toHaveCount(2)
}
const panel = (p: Page, name: string) =>
  p
    .locator('[data-tab="' + name + '"]')
    .first()
    .click()
test('workspace tour · artwork, panels and export', async ({ page: p }) => {
  test.setTimeout(150000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/')
  p.setDefaultTimeout(12000)
  const shot = (n: string) => capture(p, n),
    key = (k: string) => p.keyboard.press(k)
  await p.locator('.start .primary').first().waitFor()
  await shot('01-welcome')
  await p
    .locator('.presets')
    .getByRole('button', { name: /Recovery Center/ })
    .click()
  await expect(p.getByRole('dialog')).toContainText('Recovery Center')
  await key('Escape')
  await p.locator('.start .primary').first().click()
  await shot('02-document')
  await key('Escape')
  await twilight(p)
  await shot('03-editor')
  await p.setViewportSize({ width: 1536, height: 864 })
  await shot('04-dark')
  await key('v')
  await shot('05-toolbar')
  await key('m')
  await shot('06-options')
  await key('h')
  await key('Control+j')
  await expect(p.locator('.layer')).toHaveCount(3)
  await shot('07-layers')
  for (const [id, name] of [
    ['channels', '08-channels'],
    ['vxPaths', '09-paths'],
    ['properties', '10-properties'],
  ] as const) {
    await panel(p, id)
    await shot(name)
  }
  await panel(p, 'layers')
  await key('b')
  await button(p, 'Brush Settings').click()
  await expect(p.locator('.br-panel')).toBeVisible()
  await shot('11-brush')
  await button(p, 'Brush Settings').click()
  await key('h')
  await key('Control+Alt+r')
  await expect(p.locator('.sm-studio').getByRole('status')).toHaveText('Ready', { timeout: 30000 })
  await shot('12-selection')
  await key('Escape')
  await expect(p.locator('.sm-studio')).toHaveCount(0)
  await panel(p, 'layers')
  await button(p, 'Add Layer Mask').click()
  await expect(p.locator('.sm-thumb').first()).toBeVisible()
  await key('b')
  await shot('13-raster')
  await key('Control+z')
  await key('h')
  await panel(p, 'layers')
  await key('Control+Alt+g')
  await expect(p.locator('.layer[data-clip=member]')).toHaveCount(1)
  await shot('15-clip')
  await menu(p, 'Filter', 'Filter Gallery')
  await button(p, 'Gaussian Blur').click()
  await expect(p.locator('.sf-gallery')).toBeVisible()
  await p.waitForTimeout(500)
  await shot('18-gallery')
  await p.locator('.sf-gallery').getByRole('button', { name: 'Cancel', exact: true }).click()
  await menu(p, 'Layer', 'New Adjustment Layer')
  await p.getByRole('menuitem').filter({ hasText: 'Curves' }).first().click()
  await expect(p.locator('.aj header')).toContainText('Curves')
  const plot = p.locator('.aj-graph')
  await plot.scrollIntoViewIfNeeded()
  const b = (await plot.boundingBox())!
  await p.mouse.click(b.x + b.width / 2, b.y + b.height * 0.27)
  await shot('17-curves')
  await panel(p, 'layers')
  await shot('16-adjustment')
  await key('Control+Alt+Shift+s')
  await expect(p.locator('.compare-images')).toBeVisible()
  await p.waitForTimeout(450)
  await shot('23-export')
  await key('Escape')
  await button(p, 'Preferences').click()
  await shot('24-settings')
  await key('Escape')
  await p.locator('.language select').selectOption('ko')
  await shot('25-korean')
  await p.locator('.language select').selectOption('en')
  await shot('26-english')
  await p.setViewportSize({ width: 1920, height: 1080 })
  await button(p, 'Fit to Screen').click()
  await shot('28-hd')
  await p.locator('.toolbar').getByRole('button', { name: 'Type Tool' }).click()
  await p.locator('.artwork input[type=text]').fill('T W I L I G H T')
  await p.locator('.artwork [type=color]').evaluate((el: HTMLInputElement) => {
    el.value = '#ffffff'
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await p.locator('.artwork .primary').click()
  await expect(p.locator('.artwork')).toHaveCount(0)
  await shot('30-final')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'orbit.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="48" cy="48" r="44" fill="#714fff"/><path d="M8 66 L48 24 L88 66Z" fill="#fff"/></svg>',
      ),
    })
  await expect(p.locator('dialog .file-form')).toBeVisible()
  await shot('22-import')
  expect(errors).toEqual([])
})
test('menus and panels · eight screen sizes and five device pixel ratios', async ({ browser }) => {
  test.setTimeout(240000)
  const record = []
  for (const [width, height, deviceScaleFactor] of [
    [1280, 720, 1],
    [1366, 768, 1.25],
    [1440, 900, 1.5],
    [1536, 864, 1.75],
    [1920, 1080, 1],
    [2560, 1440, 1],
    [3440, 1440, 1],
    [3840, 2160, 1],
    [1280, 720, 2],
  ] as const) {
    const p = await browser.newPage({ viewport: { width, height }, deviceScaleFactor })
    try {
      await p.goto('/')
      await twilight(p)
      const tabs = p.locator('[data-tab=layers]')
      await tabs.focus()
      await p.keyboard.press('ArrowRight')
      await expect(p.locator('[data-tab=history]')).toBeFocused()
      await p.keyboard.press('ArrowRight')
      await expect(p.locator('[data-tab=properties]')).toBeFocused()
      await tabs.click()
      for (const lang of ['ko', 'en']) {
        await p.locator('.language select').selectOption(lang)
        await ready(p)
        const report = await p.evaluate(() => {
          const rect = (s: string) => document.querySelector(s)!.getBoundingClientRect()
          const a = rect('.stage'),
            c = rect('.titlebar .menu:last-child>button'),
            right = rect('[data-active=layers]'),
            tool = rect('.toolbar')
          return {
            visible:
              a.width > 100 &&
              a.height > 100 &&
              a.right <= right.left + 1 &&
              tool.right <= a.left + 1 &&
              c.right <= innerWidth,
            overflow: document.documentElement.scrollWidth - innerWidth,
            dpr: devicePixelRatio,
          }
        })
        expect(report).toEqual({ visible: true, overflow: 0, dpr: deviceScaleFactor })
        if (width === 1280 && deviceScaleFactor === 1) {
          const count = { commands: 0, disabled: 0, sections: 0 }
          const top = p.locator('.titlebar .menu>button')
          const inspect = async () => {
            const list = await p.getByRole('menuitem').evaluateAll((rows) =>
              rows.map((b) => ({
                label: b.textContent,
                disabled: b.matches(':disabled'),
                title: b.getAttribute('title'),
                section: b.getAttribute('data-section'),
              })),
            )
            expect(list.length).toBeGreaterThan(0)
            for (const item of list) {
              expect(item.label?.trim()).toBeTruthy()
              if (item.disabled) {
                expect(item.title).toBeTruthy()
                count.disabled++
              }
            }
            count.commands += list.length
            return list.filter((i) => i.section).length
          }
          for (let i = 0; i < (await top.count()); i++) {
            await top.nth(i).click()
            const n = await inspect()
            for (let j = 0; j < n; j++) {
              await p.locator('[role=menuitem][data-section]').nth(j).click()
              await inspect()
              count.sections++
              await p.getByRole('menuitem').first().click()
            }
            await p.keyboard.press('Escape')
          }
          console.log('MENUS50', lang, count)
          if (lang === 'ko') await capture(p, '27-compact')
        }
        if (deviceScaleFactor === 2 && lang === 'en') await capture(p, '29-hidpi')
      }
      record.push([width, height, deviceScaleFactor])
    } finally {
      await p.close()
    }
  }
  console.log('LAYOUT50', JSON.stringify(record))
})
test('J · close a dirty editor without unload, recover two projects, edit and save a fresh copy', async ({
  page: p,
  context,
}) => {
  test.setTimeout(120000)
  await context.addInitScript(() =>
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true }),
  )
  await p.goto('/')
  for (const name of ['Signal', 'Amber']) {
    await p
      .locator('input[type=file]')
      .first()
      .setInputFiles({ ...(await fixture(p)), name: name + '.png' })
    await expect(p.locator('.layer')).toHaveCount(2)
    await p.keyboard.press('Control+j')
    await expect(p.locator('.layer')).toHaveCount(3)
  }
  const n = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { autosave } = await load('services/autosave'),
      { storage } = await load('services/storage/database')
    await autosave()
    return (await storage.list('recovery')).length
  })
  expect(n).toBe(2)
  await p.close({ runBeforeUnload: false })
  const q = await context.newPage()
  await q.goto('/')
  await button(q, 'Recover All').click()
  await expect(q.locator('.tabs')).toContainText('Signal')
  await expect(q.locator('.tabs')).toContainText('Amber')
  await expect(q.locator('.layer')).toHaveCount(3)
  await q.keyboard.press('Control+j')
  await expect(q.locator('.layer')).toHaveCount(4)
  await q.keyboard.press('Control+Shift+s')
  const download = q.waitForEvent('download')
  await button(q, 'Download').click()
  const saved = await download,
    bytes = await readFile(await saved.path())
  await button(q, 'File saved').click()
  await q.locator('input[type=file]').first().setInputFiles({
    name: 'new-copy.bcanvas',
    buffer: bytes,
    mimeType: 'application/octet-stream',
  })
  await expect(q.locator('.layer')).toHaveCount(4)
  await q.close()
})
