import { test, expect, type Page } from '@playwright/test'
import { fixture, menu } from './helpers'

async function open(p: Page, name = 'Texture Lab') {
  p.setDefaultTimeout(15000)
  await p.goto('/')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.layer')).toHaveCount(2)
  await menu(p, 'Image', name)
  return p.locator('.ch-dialog')
}
test('Material Preview · model, lighting, roughness and metallic alter rendered pixels', async ({
  page: p,
}) => {
  test.setTimeout(110000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  const s = await open(p)
  await s.getByRole('button', { name: /3D/ }).click()
  const canvas = s.locator('.ch-3d')
  await expect(canvas).toBeVisible()
  async function capture() {
    return canvas.evaluate(async (c) => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const g = (c as HTMLCanvasElement).getContext('webgl2')!
      const bytes = new Uint8Array(512 * 512 * 4)
      g.readPixels(0, 0, 512, 512, g.RGBA, g.UNSIGNED_BYTE, bytes)
      let total = 0,
        high = 0,
        peak = 0
      for (let i = 0; i < bytes.length; i += 4) {
        const x = bytes[i]!
        total += x
        peak = Math.max(peak, x)
        if (x > 180) high++
      }
      if (g.getError() !== g.NO_ERROR) throw Error('WebGL error')
      return { total, peak, high }
    })
  }
  const sphere = await capture()
  expect(sphere.peak).toBeGreaterThan(128)
  async function map(i: number, n: number) {
    await s.locator('.ch-slots button').nth(i).click()
    await s.getByRole('spinbutton', { name: 'Constant' }).fill(String(n))
    await p.waitForTimeout(200)
    await expect(s.locator('[role=status]')).toContainText('48 × 32')
    return capture()
  }
  const polished = await map(1, 0.16),
    rough = await map(1, 0.92),
    metal = await map(2, 1)
  expect(polished.peak).toBeGreaterThan(rough.peak)
  expect(rough.total).not.toBe(metal.total)
  await s.getByRole('spinbutton', { name: 'Direction' }).fill('180')
  const side = await capture()
  expect(side.total).not.toBe(metal.total)
  const totals = [side.total]
  for (const model of ['plane', 'roundedCube', 'cylinder', 'cube']) {
    await s.getByLabel('Model', { exact: true }).selectOption(model)
    totals.push((await capture()).total)
  }
  expect(new Set(totals).size).toBe(5)
  const lamps = []
  for (const light of ['warmStudio', 'coolStudio', 'neutralStudio', 'outdoorDay', 'darkStudio']) {
    await s.getByLabel('Light', { exact: true }).selectOption(light)
    lamps.push((await capture()).total)
  }
  expect(new Set(lamps).size).toBe(5)
  console.log('Material samples', JSON.stringify({ polished, rough, metal, side, totals, lamps }))
  expect(errors).toEqual([])
})
test('WebGL unavailable · return to 2D and preserve data export', async ({ page: p }) => {
  await p.addInitScript(() => {
    const proto = HTMLCanvasElement.prototype
    proto.getContext = new Proxy(proto.getContext, {
      apply(target, ctx, args) {
        return args[0] === 'webgl2' && ctx.classList.contains('ch-3d')
          ? null
          : Reflect.apply(target, ctx, args)
      },
    })
  })
  const s = await open(p)
  await s.getByRole('button', { name: /3D/ }).click()
  await expect(s).toContainText('WebGL 2 unavailable')
  await expect(s.locator('.ch-backdrop canvas')).toBeVisible()
  await expect(s.locator('footer .ch-primary')).toBeEnabled()
})
test('Channel painting · mouse, cursor, and pixels at eight zoom levels', async ({ page: p }) => {
  test.setTimeout(110000)
  const s = await open(p, 'Channels')
  const panel = p.locator('.ch-panel')
  await panel.locator('.ch-name').nth(2).click()
  await panel.getByTitle('Duplicate Channel').click()
  await panel.getByRole('button', { name: 'Paint channel', exact: true }).click()
  await s.getByRole('spinbutton', { name: 'Size', exact: true }).fill('3')
  const paper = s.locator('.ch-paper')
  const sample = () =>
    paper
      .locator('canvas')
      .evaluate(
        (c) => (c as HTMLCanvasElement).getContext('2d')!.getImageData(24, 16, 1, 1).data[0],
      )
  for (const zoom of [12.5, 25, 50, 100, 200, 400, 800, 1600]) {
    await s.getByRole('button', { name: zoom + '%', exact: true }).click()
    const b = (await paper.boundingBox())!
    expect(b.width).toBeCloseTo((48 * zoom) / 100, 1)
    expect(b.height).toBeCloseTo((32 * zoom) / 100, 1)
    const x = b.x + b.width / 2,
      y = b.y + b.height / 2
    await p.mouse.move(x, y)
    const cursor = paper.locator('circle')
    await expect(cursor).toBeVisible()
    expect(Number(await cursor.getAttribute('cx'))).toBeCloseTo(24, 1)
    expect(Number(await cursor.getAttribute('cy'))).toBeCloseTo(16, 1)
    await p.mouse.click(x, y)
    await expect.poll(sample).toBeGreaterThan(100)
    await s.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect.poll(sample).toBe(0)
  }
})
