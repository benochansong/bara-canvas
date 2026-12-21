import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
test('Matting · hair, hints, maps and comparison in both languages, diagnostic files and masked result', async ({
  page: p,
}) => {
  test.setTimeout(150000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/')
  await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model'),
      { surface } = await load('engines/blend/renderer'),
      { getTab, apply } = await load('services/selection')
    const { pixels } = await load('engines/selection/mask')
    const g = surface(240, 180)
    g.fillStyle = '#ebf5fa'
    g.fillRect(0, 0, 240, 180)
    g.fillStyle = '#132739'
    g.fillRect(0, 0, 120, 180)
    for (let i = 0; i < 180; i += 6) g.fillRect(119, i, 12, 2)
    const doc = createDocument(
      { width: 240, height: 180, name: 'Edge', background: 'transparent' },
      resources.add(await createImageBitmap(g.canvas)),
    )
    ;(await load('stores/workspace')).useWorkspace.getState().add(doc)
    apply(
      getTab(),
      pixels(doc, { x: 0, y: 0, width: 120, height: 180 }, (x: number) => (x < 120 ? 255 : 0)),
    )
  })
  await expect(p.locator('.sel-ink[data-kind]')).toBeVisible()
  const s = p.locator('.sm-studio'),
    click = (name: string) => s.getByRole('button', { name, exact: true }).first().click()
  const ready = () => expect(s.getByRole('status')).toHaveText('Ready', { timeout: 20000 })
  const state = () =>
    p.evaluate(async () => {
      const path = '/src/stores/refine.ts'
      const v = (await import(path)).get()
      return {
        sum: v.preview.mask.sum,
        quality: v.preview.evidence?.stats.quality,
        unknown: v.frame.unknown?.count,
        zone: v.frame.zone?.count,
        undo: v.undo.length,
        mode: v.frame.mat?.mode,
      }
    })
  await p.keyboard.press('Control+Alt+r')
  await ready()
  await click('Refine Hair')
  await ready()
  const a = await state()
  expect(a.mode).toBe('mtHair')
  expect(a.sum).toBeGreaterThan(120 * 180 * 255)
  await click('Refine Hair')
  await ready()
  expect((await state()).sum).toBe(a.sum)
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1920, 1080],
    [2560, 1440],
  ] as const) {
    await p.setViewportSize({ width, height })
    for (const lang of ['한국어', 'English']) {
      await click(lang)
      expect(
        await s.evaluate((el) =>
          [...el.querySelectorAll('header,aside,nav,footer,.sm-bar')]
            .filter((n) => n.scrollWidth > n.clientWidth + 2)
            .map((n) => n.tagName),
        ),
      ).toEqual([])
      expect((await state()).sum).toBe(a.sum)
    }
  }
  await p.setViewportSize({ width: 1280, height: 720 })
  const view = s.getByLabel('View', { exact: true })
  for (const mode of [
    'mtAlpha',
    'mtTri',
    'mtHairMap',
    'mtFineMap',
    'mtTrust',
    'mtLow',
    'mtFront',
    'mtBack',
    'mtSpillMap',
    'mtRecovered',
    'mtArea',
  ]) {
    await view.selectOption(mode)
    await ready()
  }
  await click('Auto Trimap')
  await ready()
  const canvas = s.locator('canvas').first()
  await click('Unknown Brush')
  await canvas.click()
  await ready()
  expect((await state()).unknown).toBeGreaterThan(0)
  await p.keyboard.press('Control+z')
  await ready()
  expect((await state()).unknown).toBeFalsy()
  await p.keyboard.press('Control+Shift+z')
  await ready()
  await click('Hair Refinement Brush')
  await canvas.click()
  await ready()
  expect((await state()).zone).toBeGreaterThan(0)
  await s.getByLabel('Matting Mode', { exact: true }).selectOption('mtFur')
  await ready()
  await click('Save custom')
  await s.getByLabel('Matting Quality', { exact: true }).selectOption('mtFast')
  await ready()
  expect((await state()).quality).toBe('mtFast')
  await click('Load custom')
  await ready()
  expect((await state()).quality).toBe('mtBalanced')
  await s.locator('summary').filter({ hasText: 'Export Alpha Mask' }).click()
  for (const name of ['Export Trimap', 'Export Alpha Mask', 'Export Confidence Map (diagnostic)']) {
    const wait = p.waitForEvent('download')
    await click(name)
    const file = await wait
    const data = await readFile(await file.path())
    const values = await p.evaluate(async (str) => {
      const bitmap = await createImageBitmap(
        await (await fetch('data:image/png;base64,' + str)).blob(),
      )
      const c = document.createElement('canvas')
      c.width = bitmap.width
      c.height = bitmap.height
      const g = c.getContext('2d')!
      g.drawImage(bitmap, 0, 0)
      bitmap.close()
      const d = g.getImageData(0, 0, c.width, c.height).data
      const values = new Set<number>()
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] !== d[i + 1] || d[i] !== d[i + 2] || d[i + 3] !== 255) throw Error('grayscale')
        values.add(d[i]!)
      }
      return [...values].sort((a, b) => a - b)
    }, data.toString('base64'))
    if (name === 'Export Trimap') expect(values).toEqual([0, 128, 255])
    await ready()
  }
  await s.getByLabel('Output To').selectOption('smNewMask')
  await click('Apply')
  await expect(s).toHaveCount(0)
  await expect(p.locator('.sm-thumb')).toBeVisible()
  await expect(p.locator('.layer.chosen')).toContainText('Refined Cutout')
  const saved = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { getTab } = await load('services/selection'),
      { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { same } = await load('engines/lasso/raster'),
      { reader } = await load('engines/color/source'),
      { layer } = await load('engines/refine/output')
    const t = getTab(),
      signal = new AbortController().signal
    const v = await deserialize((await serialize(t.doc, t.view, signal)).file, signal)
    const read = async (d: typeof t) =>
      (
        await reader(d.doc, { source: 'mgRendered', effects: true })({
          x: 0,
          y: 0,
          width: 240,
          height: 180,
        })
      ).data as Uint8ClampedArray
    const a = await read(t),
      b = await read(v)
    const result =
      same(layer(t).pasteMask.pixels, layer(v).pasteMask.pixels) &&
      a.every((n, i) => n === b[i]) &&
      t.doc.resolution === v.doc.resolution &&
      t.doc.layers.map((e: { id: string }) => e.id).join() ===
        v.doc.layers.map((e: { id: string }) => e.id).join()
    releaseDoc(v.doc)
    return result
  })
  expect(saved).toBeTruthy()
  await p.keyboard.press('Control+z')
  await expect(p.locator('.sm-thumb')).toHaveCount(0)
  expect(errors).toEqual([])
})
