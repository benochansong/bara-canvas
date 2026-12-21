import { expect, test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import type { Brush } from '../src/engines/library/definition'
test('Brush inventory · paint each built-in twice, check material and compare output', async ({
  page,
}, info) => {
  test.setTimeout(90000)
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (k: string) => import('/src/engines/library/' + k + '.ts')
    const brushes: Brush[] = (await load('collection')).builtins
    const { swatch } = await load('preview')
    const c = document.createElement('canvas'),
      cols = 4
    c.width = 1440
    c.height = 118 + Math.ceil(brushes.length / cols) * 112
    const g = c.getContext('2d')!
    g.fillStyle = '#13161b'
    g.fillRect(0, 0, c.width, c.height)
    const label = (text: string, x: number, y: number, size: number, color: string) => {
      g.font = '600 ' + size + 'px Arial'
      g.fillStyle = color
      g.fillText(text, x, y)
    }
    label('BARA CANVAS', 32, 38, 16, '#4acaff')
    label('Brush library', 32, 78, 34, '#f5f7fc')
    label(
      brushes.length + ' TIPS     /     PRESSURE SWATCHES     /     4.0 ALPHA',
      992,
      68,
      15,
      '#91a4b5',
    )
    const images: string[] = [],
      settings = new Set<string>(),
      duplicates: string[] = []
    for (const [i, b] of brushes.entries()) {
      const brush = { brush: b, assets: {} }
      const part = swatch(brush, 312, 68),
        png = part.toDataURL()
      if (swatch(brush, 312, 68).toDataURL() !== png) throw Error(b.name + ' seed')
      if (images.includes(png)) duplicates.push(brushes[images.indexOf(png)]!.name + ' / ' + b.name)
      images.push(png)
      settings.add(JSON.stringify([b.tool, b.settings, b.material, b.pressure, b.dynamics]))
      const x = 28 + (i % cols) * 350,
        y = 98 + Math.floor(i / cols) * 112
      g.fillStyle = '#20252d'
      g.fillRect(x, y, 334, 104)
      label(String(i + 1).padStart(2, '0'), x + 14, y + 23, 13, '#6f98ab')
      label(b.name, x + 46, y + 23, 15, '#e4edf6')
      g.drawImage(part, x + 10, y + 28)
      const data = part.getContext('2d')!.getImageData(0, 0, 312, 68).data
      if (
        !data.some((v: number, k: number) => k % 4 === 3 && v !== (b.tool === 'eraser' ? 255 : 0))
      )
        throw Error(b.name + ' no effect')
    }
    return {
      image: c.toDataURL().split(',')[1]!,
      count: brushes.length,
      settings: settings.size,
      duplicates,
    }
  })
  const { image, ...stats } = result
  writeFileSync(info.outputPath('brushes.png'), Buffer.from(image, 'base64'))
  console.log('BRUSH_INVENTORY', JSON.stringify(stats))
  expect(stats.count).toBeGreaterThanOrEqual(48)
  expect(stats.settings).toBe(stats.count)
  expect(stats.duplicates).toEqual([])
})
