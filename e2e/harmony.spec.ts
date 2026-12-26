import { expect, test, type Page } from '@playwright/test'
import { button, menu } from './helpers'
import { mkdir } from 'node:fs/promises'
const studio = (p: Page) => p.locator('dialog.hm')
const click = (p: Page, name: string) =>
  studio(p).getByRole('button', { name, exact: true }).first().click()
const field = (p: Page, label: string) => studio(p).getByLabel(label, { exact: true }).first()
async function set(p: Page, label: string, v: string) {
  const input = field(p, label)
  await input.fill(v)
  await input.press('Enter')
}
const row = (p: Page, i: number) => studio(p).locator('.hm-list button').nth(i).click()
const select = (p: Page, label: string, v: string) => field(p, label).selectOption(v)
async function preset(p: Page, n: string) {
  await click(p, 'Presets')
  await click(p, n)
}
async function shot(p: Page, key: string) {
  await mkdir('.tmp/chroma52', { recursive: true })
  await p.screenshot({ path: '.tmp/chroma52/' + key + '.png' })
}
async function open(p: Page) {
  await p.goto('/')
  await button(p, 'File').waitFor()
  await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState()
    w.add(
      (await load('core/document/model')).createDocument({
        width: 360,
        height: 200,
        name: 'Harmony',
        background: 'white',
        color: '',
      }),
    )
  })
  await menu(p, 'Window', 'Harmony Studio')
  await expect(studio(p)).toBeVisible()
}
test.beforeEach(async ({ page: p }) => {
  test.setTimeout(95000)
  p.setDefaultTimeout(9000)
  p.on('pageerror', (e) => {
    throw e
  })
  await open(p)
})
test('A · logo, wheel, local history, color picker, save and reload', async ({ page: p }) => {
  await set(p, 'Color value', '#2563EB')
  for (const [n, len] of [
    ['Complementary', 2],
    ['Analogous', 3],
    ['Triadic', 3],
  ] as const) {
    await click(p, n)
    await expect(p.locator('.hm-pin')).toHaveCount(len)
  }
  await field(p, 'Color Handle 1').press('Shift+ArrowRight')
  await expect(field(p, 'Color value')).not.toHaveValue('#2563EB')
  await click(p, 'Undo')
  await expect(field(p, 'Color value')).toHaveValue('#2563EB')
  await click(p, 'Redo')
  await click(p, 'Color Picker')
  await expect(p.locator('.bc-picker')).toBeVisible()
  await p.locator('.bc-picker').getByLabel('HEX', { exact: true }).fill('#7B42FF')
  await p.locator('.bc-picker .primary').click()
  await expect(field(p, 'Color value')).toHaveValue('#7B42FF')
  await expect(p.locator('.hm-scene')).toHaveAttribute('data-scene', 'logo')
  await click(p, 'Analogous')
  await set(p, 'Count #', '5')
  await expect(p.locator('.hm-pin')).toHaveCount(5)
  await set(p, 'Project harmony', 'Test Logo')
  await shot(p, 'logo')
  await click(p, 'Save Harmony')
  await p.reload()
  await menu(p, 'Window', 'Harmony Studio')
  await preset(p, 'Test Logo')
  await expect(p.locator('.hm-pin')).toHaveCount(5)
  await click(p, 'Export')
  await select(p, 'Format', 'bharmony')
  const json = await studio(p).locator('textarea').inputValue()
  await studio(p)
    .locator('input[type=file]')
    .setInputFiles({
      name: 'palette.bharmony',
      mimeType: 'application/json',
      buffer: Buffer.from(json),
    })
  await expect(studio(p).locator('.hm-card').filter({ hasText: 'Test Logo' })).toHaveCount(2)
})
test('B · game roles, contrast alternatives, CSS and JSON', async ({ page: p }) => {
  await select(p, 'Live Preview', 'hud')
  await preset(p, 'Cyberpunk Neon')
  for (const [i, r] of ['primary', 'energy', 'health', 'background', 'surface', 'text'].entries()) {
    await row(p, i)
    await select(p, 'Role', r)
  }
  await click(p, 'Analyze')
  await select(p, 'Foreground', 'c5')
  await select(p, 'Background', 'c3')
  await expect(studio(p).locator('.hm-ratio')).toContainText('Aa')
  await select(p, 'Foreground', 'c4')
  await click(p, 'Suggest alternatives')
  await studio(p).locator('.hm-choice').first().click()
  await shot(p, 'game')
  await click(p, 'Export')
  const css = await studio(p).locator('textarea').inputValue()
  await select(p, 'Format', 'JSON')
  const data = JSON.parse(await studio(p).locator('textarea').inputValue())
  expect(data.colors).toHaveLength(6)
  for (const c of data.colors) expect(css).toContain('--color-' + c.role + ': ' + c.hex)
})
test('C · architecture, lock, swatches and PNG export', async ({ page: p }) => {
  await select(p, 'Live Preview', 'exterior')
  await preset(p, 'Modern Concrete')
  await click(p, 'Full')
  for (const i of [1, 4, 2]) {
    await row(p, i)
    await set(p, 'Value #', String(45 + i * 7))
  }
  await click(p, '60·30·10')
  await click(p, 'Add to Swatches')
  await expect(studio(p).locator('[role=status]')).toContainText('Added')
  await expect(studio(p).locator('.hm-list button').first()).toContainText('#979A9A')
  await click(p, 'Export')
  await select(p, 'Format', 'PNG')
  const event = p.waitForEvent('download')
  await click(p, 'Download')
  expect((await event).suggestedFilename()).toBe('Modern Concrete.png')
  await shot(p, 'concrete')
})
test('D · interior, synchronization and independent edits', async ({ page: p }) => {
  await select(p, 'Live Preview', 'interior')
  await preset(p, 'Natural Wood')
  await click(p, 'Rules')
  await click(p, 'Analogous')
  await studio(p)
    .locator('.hm-side')
    .first()
    .getByRole('button', { name: 'Lightness', exact: true })
    .click()
  await set(p, 'Value #', '73')
  await row(p, 1)
  await click(p, 'Full')
  await row(p, 2)
  await select(p, 'Link', 'independent')
  await set(p, 'Hue ° #', '42')
  await click(p, 'Generate')
  for (const mood of ['warm', 'cool']) {
    await select(p, 'Mood', mood)
    await click(p, 'Generate Harmony')
    await expect(studio(p).locator('.hm-choice').first()).toBeVisible()
  }
  await studio(p).locator('.hm-choice').first().click()
  await click(p, 'Save Harmony')
})
test('E · equipment and skin lock', async ({ page: p }) => {
  await select(p, 'Live Preview', 'armor')
  await preset(p, 'Fantasy Kingdom')
  await row(p, 4)
  await click(p, 'Full')
  await row(p, 0)
  await set(p, 'Color value', '#FFAA00')
  await row(p, 1)
  await set(p, 'Color value', '#335588')
  await row(p, 2)
  await select(p, 'Role', 'accent')
  await click(p, 'Rules')
  await set(p, 'All ° #', '230')
  await expect(p.locator('.hm-list button').nth(4)).toContainText('#E2AF90')
  await click(p, 'Save Harmony')
  await shot(p, 'equipment')
})
test('F · jewelry, double complementary pairs, preview grounds', async ({ page: p }) => {
  await preset(p, 'Luxury Gold')
  await click(p, 'Full')
  await click(p, 'Emerald Jewelry')
  await click(p, 'Rules')
  await click(p, 'Double Complementary')
  await click(p, 'OKLCH')
  await row(p, 1)
  await set(p, 'Lightness #', '60.1')
  await set(p, 'Chroma #', '0.1123')
  await expect(p.locator('.hm-list button').first()).toContainText('#C8A044')
  await select(p, 'Live Preview', 'package')
  await row(p, 3)
  await select(p, 'Role', 'background')
  for (const color of ['#000000', '#FFFFFF']) await set(p, 'Color value', color)
  await click(p, 'Add to Swatches')
  await shot(p, 'gold')
})
test('G · simulated scenes, pairs and cancellation', async ({ page: p }) => {
  await click(p, 'Compound')
  await row(p, 0)
  await select(p, 'Role', 'text')
  await row(p, 1)
  await select(p, 'Role', 'background')
  await click(p, 'Analyze')
  for (const m of ['protan', 'deutan', 'tritan', 'gray', 'muted']) {
    await select(p, 'Color Vision Preview', m)
    await expect(p.locator('.hm-scene')).toHaveCount(2)
    await expect(studio(p).locator('.hm-pair')).toHaveCount(10)
  }
  await shot(p, 'simulation')
  await select(p, 'Adjust', 'both')
  await click(p, 'Suggest alternatives')
  await studio(p).locator('.hm-choice').first().click()
  await click(p, 'Cancel')
  await expect(studio(p)).toHaveCount(0)
  expect(
    await p.evaluate(async () => {
      const load = (s: string) => import('/src/' + s + '.ts')
      return (await load('services/selection')).getTab().doc.harmony
    }),
  ).toBeUndefined()
})
