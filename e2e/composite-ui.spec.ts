import { expect, test } from '@playwright/test'
import { png, decode } from '../src/engines/channels/png'
import { chart } from './composite-fixture'
import { menu } from './helpers'
import { readFileSync } from 'node:fs'
test('Composite Studio · five photographs, projection, brush, output and editing', async ({
  page: p,
}) => {
  test.setTimeout(180000)
  p.setDefaultTimeout(18000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/')
  const file = (n: number) => ({
    name: 'vista' + n + '.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png(chart(244, 182, n * 58))),
  })
  await p.locator('input[type=file]').first().setInputFiles(file(0))
  await expect(p.locator('.layer')).toHaveCount(2)
  await menu(p, 'Edit', 'Auto-Align Layers')
  const a = p.locator('dialog.cp'),
    b = (name: string) => a.getByRole('button', { name, exact: true }),
    select = (s: string) => a.getByLabel(s, { exact: true })
  await expect(a).toBeVisible()
  await a.locator('input[multiple]').setInputFiles([1, 2, 3, 4].map(file))
  await expect(a.locator('.ch-name')).toHaveCount(5)
  await select('Composite mode').selectOption('panorama')
  await a.locator('summary').filter({ hasText: 'Projection & canvas' }).click()
  await select('Projection').selectOption('cylindrical')
  await select('Auto crop opaque area').check()
  await b('Auto-Align Layers').click()
  await expect(a.locator('.lu-status')).toContainText('Ready', { timeout: 30000 })
  await expect(a.locator('.lu-paper canvas')).toBeVisible()
  await p.screenshot({ path: '.tmp/panorama49.png' })
  for (const n of [12.5, 25, 50, 100, 200, 400, 800, 1600]) {
    await b(n + '%').click()
    await expect(b(n + '%')).toHaveAttribute('aria-pressed', 'true')
  }
  await b('Fit').click()
  await select('Tool').selectOption('prefer')
  await expect(a.locator('.lu-status')).toContainText('Ready')
  await a.locator('.lu-paper').click()
  await select('Tool').selectOption('pan')
  await select('Preview').selectOption('composite')
  const event = p.waitForEvent('download')
  await b('PNG').click()
  const result = decode(readFileSync(await (await event).path()))
  expect(result.width).toBeGreaterThan(265)
  expect(result.data.every((c, i) => i % 4 !== 3 || c >= 254)).toBe(true)
  await a.locator('footer .ch-primary').click()
  await expect(a).toHaveCount(0)
  await menu(p, 'Image', 'Composite Studio')
  await expect(a.locator('.ch-name')).toHaveCount(5)
  await expect(select('Output')).toHaveValue('update')
  await expect(select('Composite mode')).toHaveValue('panorama')
  await p.keyboard.press('Escape')
  await expect(a).toHaveCount(0)
  await menu(p, 'Edit', 'Auto-Blend Layers')
  await select('Composite mode').selectOption('focusStack')
  await select('Preview').selectOption('focus')
  await expect(a.locator('.lu-status')).toContainText('Ready')
  await p.evaluate(async () => {
    const u = '/src/i18n/index.ts'
    ;(await import(u)).setLanguage('ko')
  })
  await expect(a).toContainText('합성 스튜디오')
  await expect(select('합성 방식')).toHaveValue('focusStack')
  await b('취소').click()
  expect(errors).toEqual([])
})
