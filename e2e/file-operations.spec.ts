import { test, expect } from '@playwright/test'
import { button, fixture, menu } from './helpers'
import { readFile } from 'node:fs/promises'
import { detect } from '../src/engines/file/detection'
test('multiple image placement, undo / redo, clipboard paste, quick PNG and preserved history', async ({
  page: p,
}) => {
  await p.goto('/')
  const f = await fixture(p)
  const choose = p.waitForEvent('filechooser')
  await menu(p, 'File', 'Open as Layers')
  await (await choose).setFiles([f, f])
  await expect(p.locator('.layer')).toHaveCount(3)
  await p.locator('input[type=file]').last().setInputFiles([f, f])
  await expect(p.locator('.layer')).toHaveCount(5)
  await p.keyboard.press('Control+z')
  await expect(p.locator('.layer')).toHaveCount(3)
  await p.keyboard.press('Control+Shift+z')
  await expect(p.locator('.layer')).toHaveCount(5)
  await button(p, 'Actual Size').click()
  await p.evaluate(
    async (bytes) => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([new Uint8Array(bytes)], 'clip.png', { type: 'image/png' }))
      window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer }))
    },
    [...f.buffer],
  )
  await expect(p.locator('.layer')).toHaveCount(6)
  const event = p.waitForEvent('download')
  await button(p, 'File').click()
  await p.getByRole('menuitem', { name: 'Export ›' }).click()
  await p.getByRole('menuitem', { name: 'Quick Export' }).click()
  expect(detect(new Uint8Array(await readFile(await (await event).path()))).format).toBe('png')
  await expect(p.locator('.file-progress')).toHaveCount(0)
  await p.keyboard.press('Control+z')
  await expect(p.locator('.layer')).toHaveCount(5)
})
test('mismatched JPEG name, cancel, oversized header and corrupt files leave no resources', async ({
  page: p,
}) => {
  await p.goto('/')
  const f = await fixture(p, 'jpeg'),
    input = p.locator('input[type=file]').first()
  await input.setInputFiles({ ...f, name: 'wrong.png', mimeType: 'image/png' })
  await expect(p.getByRole('dialog')).toContainText('JPEG')
  await button(p, 'Cancel').click()
  const png = await fixture(p)
  const bad = Buffer.from(png.buffer)
  bad.writeUInt32BE(100000, 16)
  await input.setInputFiles([
    { ...png, name: 'big.png', buffer: bad },
    { ...png, name: 'short.png', buffer: png.buffer.subarray(0, 75) },
  ])
  await expect(p.getByRole('alert')).toContainText('short.png')
  expect(
    await p.evaluate(async () => {
      const load = (s: string) => import(s)
      const { resources } = await load('/src/services/resources.ts')
      return resources.count
    }),
  ).toBe(0)
  await expect(p.locator('.tabs span')).toHaveCount(0)
})
