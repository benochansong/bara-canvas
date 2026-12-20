import { test, expect, type Page } from '@playwright/test'
import { fixture, menu, button } from './helpers'
async function start(p: Page) {
  const issues: string[] = []
  p.on('pageerror', (e) => issues.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') issues.push(m.text())
  })
  p.setDefaultTimeout(5000)
  await p.addInitScript(() => {
    const box: ClipboardItem[] = []
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        read: async () => box,
        write: async (items: ClipboardItem[]) => box.splice(0, box.length, ...items),
      },
    })
  })
  await p.goto('/')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.layer')).toHaveCount(2)
  return issues
}
async function sub(p: Page, key: string, item: string) {
  await menu(p, 'Edit', key)
  await p.getByRole('menuitem').filter({ hasText: item }).first().click()
}
async function count(p: Page) {
  return p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { current, useWorkspace } = await load('/src/stores/workspace.ts')
    const v = current(useWorkspace.getState())
    return [v.doc.layers.length, v.past.length]
  })
}
test('Clipboard commands · keyboard, internal history, mask, cut, undo and new doc', async ({
  page: p,
}) => {
  test.setTimeout(55000)
  await p.setViewportSize({ width: 1280, height: 720 })
  const issues = await start(p)
  await p.keyboard.press('Control+c')
  await menu(p, 'Window', 'Clipboard History')
  await expect(p.locator('.clip-items button')).toHaveCount(1)
  await p.locator('.clip-items button').dblclick()
  await expect.poll(() => count(p)).toEqual([3, 1])
  await p.keyboard.press('Control+x')
  await expect.poll(() => count(p)).toEqual([2, 2])
  await p.keyboard.press('Control+z')
  await expect.poll(() => count(p)).toEqual([3, 1])
  await p.keyboard.press('Control+Shift+v')
  await expect.poll(() => count(p)).toEqual([4, 2])
  await menu(p, 'Select', 'Pixel Selection')
  await p.getByRole('dialog').getByText('Ellipse').click()
  await p.getByRole('dialog').getByText('Apply').click()
  // Pixel Selection now records a reversible selection-only command.
  await expect.poll(() => count(p)).toEqual([4, 3])
  await p.keyboard.press('Control+z')
  await expect.poll(() => count(p)).toEqual([4, 2])
  await p.keyboard.press('Control+Shift+z')
  await expect.poll(() => count(p)).toEqual([4, 3])
  await p.keyboard.press('Control+Shift+j')
  await expect.poll(() => count(p)).toEqual([5, 4])
  await sub(p, 'Paste Special', 'Paste Into')
  await expect.poll(() => count(p)).toEqual([7, 5])
  await p.keyboard.press('Control+d')
  await p.keyboard.press('Control+Shift+c')
  await menu(p, 'File', 'New from Clipboard')
  await p.getByRole('dialog').getByRole('button', { name: 'Paste as New Document' }).click()
  await expect(p.locator('.tabs>div')).toHaveCount(2)
  await p.setViewportSize({ width: 1366, height: 768 })
  await menu(p, 'Image', 'Duplicate Document')
  await p.getByRole('dialog').getByRole('button', { name: 'Duplicate Document' }).click()
  await expect(p.locator('.tabs>div')).toHaveCount(3)
  expect(issues).toEqual([])
})
test('Arrays · radial control, grid, grouped undo, presets and localization', async ({
  page: p,
}) => {
  test.setTimeout(60000)
  await p.setViewportSize({ width: 1920, height: 1080 })
  const issues = await start(p)
  await button(p, 'Fit to Screen').click()
  await sub(p, 'Duplicate Array', 'Grid Array')
  const d = p.locator('.array-editor')
  await d.getByLabel('Rows', { exact: true }).fill('5')
  await d.getByLabel('Columns', { exact: true }).fill('8')
  await d.getByLabel('Group Results').check()
  await expect.poll(() => count(p)).toEqual([2, 0])
  await d.getByText('Apply', { exact: true }).click()
  await expect.poll(() => count(p)).toEqual([42, 1])
  await p.keyboard.press('Control+z')
  await expect.poll(() => count(p)).toEqual([2, 0])
  await p.setViewportSize({ width: 2560, height: 1440 })
  await sub(p, 'Duplicate Array', 'Radial Array')
  await d.getByLabel('Center X').fill('20')
  await d.getByLabel('Radius', { exact: true }).fill('12')
  await p.screenshot({ path: '.tmp/radial17.png' })
  const handle = p.locator('[data-handle=radius]')
  const rect = (await handle.boundingBox())!
  await p.mouse.move(rect.x + 7, rect.y + 7)
  await p.mouse.down()
  await p.mouse.move(rect.x + 7, rect.y + 60)
  await p.mouse.up()
  await expect(d.getByLabel('Radius', { exact: true })).not.toHaveValue('12')
  await p.keyboard.press('Escape')
  await expect.poll(() => count(p)).toEqual([2, 0])
  await menu(p, 'Layer', 'Duplicate Layer…')
  await d.getByLabel('Additional Copies').fill('2')
  await p.keyboard.press('Enter')
  await expect.poll(() => count(p)).toEqual([4, 1])
  await sub(p, 'Duplicate Array', 'Linear Array')
  await d.getByLabel('Array Presets').selectOption({ label: 'Jewelry 24' })
  await p.evaluate(async () => {
    const load = (s: string) => import(s)
    ;(await load('/src/i18n/index.ts')).setLanguage('ko')
  })
  await expect(d).toContainText('원형 배열')
  await p.keyboard.press('Escape')
  expect(issues).toEqual([])
})

test('Clipboard event · external pixels win, focus protection and no duplicate paste', async ({
  page: p,
}) => {
  const issues = await start(p)
  await p.keyboard.press('Control+c')
  await menu(p, 'Window', 'Clipboard History')
  await expect(p.locator('.clip-items button')).toHaveCount(1)
  await p.keyboard.press('Escape')
  const original = await fixture(p)
  await p.evaluate(async (base64) => {
    const dt = new DataTransfer()
    dt.items.add('other program', 'text/plain')
    const file = new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], 'external.png', {
      type: 'image/png',
    })
    dt.items.add(file)
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, clipboardData: dt }))
    input.remove()
    window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt }))
  }, original.buffer.toString('base64'))
  await expect.poll(() => count(p)).toEqual([3, 1])
  await expect(p.locator('.layer.chosen')).toContainText('external')
  expect(issues).toEqual([])
})
