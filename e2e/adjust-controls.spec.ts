import { test, expect, type Page } from '@playwright/test'
import { fixture, button, menu } from './helpers'
async function open(p: Page) {
  await p.setViewportSize({ width: 1280, height: 720 })
  await p.goto('/')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.layer')).toHaveCount(2)
}
async function add(p: Page, name: string) {
  await menu(p, 'Layer', 'New Adjustment Layer')
  await p.getByRole('menuitem').filter({ hasText: name }).first().click()
  await expect(p.locator('.aj header')).toContainText(name, { timeout: 4500 })
}
const state = (p: Page) =>
  p.evaluate(async () => {
    const path = '/src/stores/workspace.ts'
    const { current, useWorkspace } = await import(path)
    const t = current(useWorkspace.getState())
    return { id: t.stateId, value: t.doc.layers.at(-1).adjustment, count: t.doc.layers.length }
  })

test('Adjustment targeting · curves, hue range, Levels and localization', async ({ page: p }) => {
  test.setTimeout(90000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await open(p)
  await add(p, 'Curves')
  await button(p, 'Drag on image').click()
  const overlay = p.locator('.aj-overlay')
  const b = (await overlay.boundingBox())!
  const x = b.x + b.width / 2 - 8,
    y = b.y + b.height / 2
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x, y - 37, { steps: 4 })
  await p.mouse.up()
  const points = (await state(p)).value.channels[0]
  expect(points).toHaveLength(3)
  expect(points[1].y - points[1].x).toBe(37)
  await p.keyboard.press('Escape')
  await add(p, 'Levels')
  await button(p, 'Set black point').click()
  await p.mouse.click(x, y)
  const before = await state(p)
  expect(before.value.channels[1].black).toBe(254)
  for (const language of ['ko', 'en']) {
    await p.evaluate(async (lang) => {
      const k = '/src/i18n/index.ts'
      ;(await import(k)).setLanguage(lang)
    }, language)
    await expect(p.locator('.aj header')).toContainText(language === 'ko' ? '레벨' : 'Levels')
    expect(await state(p)).toEqual(before)
  }
  await add(p, 'Hue and Saturation')
  await p.locator('.aj select[aria-label=Channel]:visible').selectOption('ajGreen')
  await button(p, 'Sample on image').click()
  await p.mouse.click(x, y)
  expect((await state(p)).value.bands[3].center).toBe(0)
  expect(errors).toEqual([])
})
test('15 editor forms · 1280 x 720, reset and delete', async ({ page: p }) => {
  test.setTimeout(120000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await open(p)
  for (const [kind, name] of [
    ['brightnessContrast', 'Brightness and Contrast'],
    ['levels', 'Levels'],
    ['curves', 'Curves'],
    ['exposure', 'Exposure'],
    ['vibrance', 'Vibrance'],
    ['hueSaturation', 'Hue and Saturation'],
    ['colorBalance', 'Color Balance'],
    ['blackWhite', 'Black and White'],
    ['photoFilter', 'Photo Filter'],
    ['channelMixer', 'Channel Mixer'],
    ['gradientMap', 'Gradient Map'],
    ['selectiveColor', 'Selective Color'],
    ['invert', 'Invert'],
    ['posterize', 'Posterize'],
    ['threshold', 'Threshold'],
  ] as const) {
    await add(p, name)
    const initial = await state(p)
    expect(initial.value.kind).toBe(kind)
    const props = p.locator('.aj')
    expect(await props.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1)
    if (kind !== 'invert') {
      const field = props.locator('section').last().locator('input[type=number]').last()
      await field.scrollIntoViewIfNeeded()
      await field.focus()
      await field.press(
        +(await field.inputValue()) === +((await field.getAttribute('max')) ?? '')
          ? 'ArrowDown'
          : 'ArrowUp',
      )
      await field.press('Enter')
      expect((await state(p)).id).not.toBe(initial.id)
      await button(p, 'Reset Adjustment').click()
      expect((await state(p)).value).toEqual(initial.value)
    }
    await p.locator('.aj header').click()
    await p.keyboard.press('Delete')
    await expect.poll(async () => (await state(p)).count, { timeout: 2500 }).toBe(2)
  }
  expect(errors).toEqual([])
})
