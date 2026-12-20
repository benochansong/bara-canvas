import type { Page } from '@playwright/test'
export const button = (p: Page, name: string) =>
  p.getByRole('button', { name, exact: true }).first()
export async function menu(p: Page, name: string, action: string) {
  await button(p, name).click()
  await p.getByRole('menuitem').filter({ hasText: action }).first().click()
}
export async function fixture(p: Page, format = 'png') {
  const encoded = await p.evaluate((format) => {
    const c = document.createElement('canvas')
    c.width = 48
    c.height = 32
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#ff0000'
    ctx.fillRect(0, 0, 24, 32)
    return c.toDataURL('image/' + format).split(',')[1]!
  }, format)
  return {
    name: 'spot.' + format,
    mimeType: 'image/' + format,
    buffer: Buffer.from(encoded, 'base64'),
  }
}
