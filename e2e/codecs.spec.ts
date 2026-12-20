import { test, expect } from '@playwright/test'
import { fixture } from './helpers'
test('A/C · actual containers, RGBA edges and static codecs', async ({ page }) => {
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 350))
  })
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (s: string) => import(s)
    const { defaults, outputs } = await load('/src/engines/file/registry.ts')
    const { encoded, decode, capabilities, fileStats } = await load('/src/engines/file/pipeline.ts')
    const c = new OffscreenCanvas(49, 36),
      g = c.getContext('2d')!
    g.fillStyle = '#ff0000'
    g.fillRect(0, 0, 16, 20)
    g.fillStyle = '#00ff0080'
    g.fillRect(16, 0, 16, 20)
    const checks: string[] = []
    const signal = new AbortController().signal
    for (const format of [...outputs.filter((x: string) => x !== 'psd'), 'lossless']) {
      const o = defaults(format === 'lossless' ? 'webp' : format, 300)
      o.lossless = format === 'lossless'
      o.policy = 'customFields'
      o.author = '한글 & BARA'
      o.copyright = '2026'
      try {
        const { blob, h } = await encoded(await createImageBitmap(c), o, {}, signal)
        if (h.format !== o.format || !blob.size) throw Error('format')
        if (['png', 'jpeg'].includes(format) && h.metadata.author !== o.author)
          throw Error('author ' + JSON.stringify(h.metadata))
        if (format === 'ico' && h.pages.length !== 7) throw Error('icons')
        for (let i = 0; i < (h.pages?.length ?? 1); i++) {
          const b = await decode(blob, h, signal, i)
          const g2 = new OffscreenCanvas(b.width, b.height).getContext('2d')!
          g2.drawImage(b, 0, 0)
          const color = (x: number, y = 4) => [...g2.getImageData(x, y, 1, 1).data].join(',')
          if (
            ['png', 'lossless', 'tiff', 'tga'].includes(format) &&
            (color(3) !== '255,0,0,255' ||
              color(18) !== '0,255,0,128' ||
              color(37) !== '0,0,0,0' ||
              color(3, 27) !== '0,0,0,0')
          )
            throw Error('pixels ' + color(3) + ' ' + color(18) + ' ' + color(37))
          if (format === 'ico' && b.width !== h.pages[i].width) throw Error('ico size')
          if (format === 'gif' && g2.getImageData(37, 5, 1, 1).data[3] !== 0)
            throw Error('gif alpha')
          b.close()
        }
      } catch (e) {
        checks.push(format + ' ' + String(e))
      }
    }
    const codecs = await capabilities()
    return { checks, codecs, workers: fileStats.workers }
  })
  console.log('codec probe', result)
  expect(result.checks).toEqual([])
  expect(result.workers).toBe(0)
  expect(result.codecs).toMatchObject({ avif: true, webp: true, lossless: true })
})
test('E · five raster copies to PSD and back with hierarchy and position', async ({ page }) => {
  await page.goto('/')
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(page))
  await expect(page.locator('.layer')).toHaveCount(2)
  const details = await page.evaluate(async () => {
    const load = (s: string) => import(s)
    const { defaults } = await load('/src/engines/file/registry.ts')
    const { readLayers } = await load('/src/engines/file/pipeline.ts')
    const { output, render } = await load('/src/engines/file/output.ts')
    const { current, useWorkspace } = await load('/src/stores/workspace.ts')
    const { layerDefaults } = await load('/src/core/layer/model.ts')
    const doc = current(useWorkspace.getState()).doc
    const group = { ...layerDefaults('Group', 48, 32), type: 'group', resourceId: null }
    const layers = Array.from({ length: 5 }, (_, i) => ({
      ...doc.layers[1],
      id: crypto.randomUUID(),
      x: i * 5 - 3,
      y: i,
      name: '도형 ' + i,
      visible: i !== 3,
      opacity: i === 4 ? 0.5 : 1,
      parentId: i < 2 ? group.id : null,
    }))
    layers.splice(2, 0, group)
    const signal = new AbortController().signal
    const { blob } = await output({ ...doc, layers }, defaults('psd', 300), signal)
    const data = await readLayers(blob, signal)
    const expected = render({ ...doc, layers }).getImageData(0, 0, 48, 32).data
    let max = 0
    for (let i = 0; i < expected.length; i++)
      max = Math.max(max, Math.abs(data.composite.data[i] - expected[i]))
    return {
      max,
      ppi: data.ppi,
      count: Object.keys(data.buffers).length,
      groups: data.groups,
      layers: data.layers.map((l: typeof group) => [
        l.name,
        l.x,
        l.y,
        l.opacity,
        l.visible,
        l.parentId === data.layers[2].id,
      ]),
    }
  })
  console.log('PSD', details)
  expect(details).toMatchObject({ ppi: 300, count: 5, groups: 1 })
  expect(details.max).toBeLessThanOrEqual(2)
  expect(details.layers[0]).toEqual(['도형 0', -3, 0, 1, true, true])
  expect(details.layers[4][4]).toBe(false)
  expect(Math.abs(details.layers[5][3] - 0.5)).toBeLessThan(0.004)
})
