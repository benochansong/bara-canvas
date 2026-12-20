import { test, expect } from '@playwright/test'
test('document geometry, filter timings and tracked memory by source size', async ({ page }) => {
  test.setTimeout(240000)
  await page.goto('/')
  const report = await page.evaluate(async () => {
    const load = (s: string) => import(s)
    const { createDocument } = await load('/src/core/document/model.ts')
    const { resources } = await load('/src/services/resources.ts')
    const { begin, travel, execute } = await load('/src/core/history/timeline.ts')
    const { Command } = await load('/src/core/commands/layers.ts')
    const { resizedDocument, canvasSize, crop, straighten, rotatedBox, rotationBounds } =
      await load('/src/engines/image/geometry.ts')
    const { resample, processStats } = await load('/src/engines/image/processing.ts')
    const { rect, pt } = await load('/src/engines/transform/matrix.ts')
    const { composite } = await load('/src/engines/render/compositor.ts')
    const result = []
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [4096, 4096],
      [8192, 8192],
    ] as const) {
      const c = document.createElement('canvas')
      c.width = width
      c.height = height
      const g = c.getContext('2d')!
      g.fillStyle = '#af2039'
      g.fillRect(1, 1, width - 2, height - 2)
      for (let i = 4; i < height; i += 23) g.clearRect(0, i, width, 1)
      const bitmap = await createImageBitmap(c)
      c.width = c.height = 384
      const id = resources.add(bitmap)
      const doc = createDocument({ name: 'example', width, height, background: 'transparent' }, id)
      const target = { width: width / 2, height: height / 2 }
      const time = (fn: () => unknown, k = 50) => {
        const start = performance.now()
        for (let i = 0; i < k; i++) fn()
        return +((performance.now() - start) / k).toFixed(3)
      }
      const quad = rect(target, pt(84, 120))
      const image = time(() => resizedDocument(doc, target, 'stretchImage', 300))
      const canvas = time(() => canvasSize(doc, target, 4))
      const before = begin(doc),
        next = crop(doc, quad)
      const commit = () =>
        execute(before, new Command('cropImage', before, { doc: next, selected: before.selected }))
      const apply = time(commit),
        changed = commit(),
        previous = travel(changed, 'undo')
      const undo = time(() => travel(changed, 'undo')),
        redo = time(() => travel(previous, 'redo'))
      const angle = time(() => {
        const degrees = straighten(pt(0, 0), pt(300, 11), false),
          s = rotationBounds(doc, -degrees, 'validArea')
        crop(
          doc,
          rotatedBox({ ...s, x: (width - s.width) / 2, y: (height - s.height) / 2 }, degrees),
        )
      })
      const projected = time(() =>
        crop(doc, [pt(10, 0), pt(width - 10, 0), pt(width, height), pt(0, height)]),
      )
      const preview = time(() => {
        g.save()
        g.scale(384 / target.width, 384 / target.width)
        composite(g, crop(doc, quad))
        g.restore()
        g.getImageData(0, 0, 1, 1)
      }, 5)
      const methods: Record<string, number> = {}
      for (const k of ['nearest', 'bilinear', 'bicubic', 'lanczos3', 'areaAverage']) {
        const t = performance.now()
        const output = await resample(
          bitmap,
          target,
          k,
          false,
          new AbortController().signal,
          () => {},
        )
        methods[k] = +(performance.now() - t).toFixed(1)
        if (output.width !== target.width) throw Error(k)
        output.close()
      }
      resources.release(id)
      result.push({
        width,
        height,
        image,
        canvas,
        preview,
        apply,
        angle,
        projected,
        undo,
        redo,
        ...methods,
        peakRows: processStats.peakRows,
        workers: processStats.workers,
        held: resources.count,
      })
    }
    return result
  })
  console.log('IMAGE_LOAD', JSON.stringify(report))
  expect(report.every((r) => r.workers === 0 && r.held === 0)).toBe(true)
})
