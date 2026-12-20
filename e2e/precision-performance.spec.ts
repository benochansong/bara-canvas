import { test, expect } from '@playwright/test'
import type { Precision } from '../src/engines/precision/model'
test('Precision · viewport overlays, adaptive density, 10–1000 guides and 100 annotations', async ({
  page,
}) => {
  test.setTimeout(90000)
  await page.goto('/')
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const result = await page.evaluate(async () => {
    const load = (s: string) => import('/src/engines/precision/' + s + '.ts')
    const { paint } = await load('draw'),
      { initial } = await load('snap')
    const { defaults, guide, annotation } = await load('model')
    const canvas = document.createElement('canvas')
    const area = { width: 1100, height: 620 }
    canvas.width = area.width
    canvas.height = area.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    const results = []
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [4096, 4096],
      [8192, 8192],
    ] as const) {
      const d = { width, height, resolution: 300 }
      for (const count of [10, 100, 1000]) {
        const p: Precision = defaults(d)
        p.guides = Array.from({ length: count }, (_, i) =>
          guide((i * width) / count, (i * height) / count, i % 3 === 0 ? 45 : i % 3 === 1 ? 0 : 90),
        )
        p.marks = Array.from({ length: 100 }, (_, i) => ({
          id: crypto.randomUUID(),
          direction: 'interior',
          kind: 'distance',
          points: [
            { x: width / 2 - 40, y: height / 2 + i - 50 },
            { x: width / 2 + 40, y: height / 2 + i - 50 },
          ],
          dimension: annotation('aligned', 'px'),
        }))
        const values = []
        const grids = [
          { ...p.grid, type: 'graph' as const, x: 1, y: 1, divisions: 100 },
          { ...p.grid, type: 'pixel' as const },
          {
            ...p.grid,
            type: 'polar' as const,
            rays: 72,
            origin: { x: width / 2, y: height / 2 },
            x: 10,
            rings: 70,
          },
          {
            ...p.grid,
            type: 'perspective' as const,
            left: -90000,
            right: 90000,
            rays: 90,
            origin: { x: width / 2, y: height * 0.73 },
          },
        ]
        for (let i = 0; i < 20; i++) {
          const kind = i % 4,
            zoom =
              kind === 1
                ? 8 + i
                : kind === 0
                  ? 0.01 + i * 0.05
                  : (area.height / height) * (1 + i * 0.02)
          const view = { pan: { x: i * 4 - 30, y: i * 2 - 20 }, zoom }
          const start = performance.now()
          paint(
            ctx,
            d,
            area,
            view,
            { ...p, grid: grids[kind] },
            { ...initial, grid: true, auto: false, rulers: true },
          )
          if (!ctx.getImageData(10, 10, 1, 1).data[3]) throw Error('Missing ruler')
          if (i >= 4) values.push(performance.now() - start)
        }
        values.sort((a, b) => a - b)
        results.push({
          width,
          height,
          count,
          median: +((values[7]! + values[8]!) / 2).toFixed(2),
          max: +values[15]!.toFixed(2),
        })
      }
    }
    canvas.width = canvas.height = 0
    return results
  })
  console.log('Precision performance', JSON.stringify(result))
  expect(result).toHaveLength(12)
  expect(errors).toEqual([])
})
