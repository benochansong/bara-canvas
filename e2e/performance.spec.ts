import { test, expect } from '@playwright/test'
import { freemem } from 'node:os'

test('measure project IO and resource release on procedural raster layers', async ({ page }) => {
  test.setTimeout(120000)
  await page.goto('/')
  for (const [width, height] of [
    [1920, 1080],
    [3840, 2160],
    [4096, 4096],
    [8192, 8192],
  ] as const) {
    if (width === 8192 && freemem() < 5 * 1024 ** 3) {
      console.log('8192 omitted due to limited available memory')
      continue
    }
    const metrics = await page.evaluate(
      async ({ width, height }) => {
        const load = (path: string) => import(path)
        const { createDocument } = await load('/src/core/document/model.ts')
        const { serialize, deserialize } = await load('/src/engines/file/project/io.ts')
        const { makePreview } = await load('/src/engines/file/project/preview.ts')
        const { resources, imageIds } = await load('/src/services/resources.ts')
        const { sideLimit } = await load('/src/engines/file/images.ts')
        if (width > sideLimit()) return null
        const before = resources.count
        const surface = document.createElement('canvas')
        surface.width = width
        surface.height = height
        const ctx = surface.getContext('2d')!
        const g = ctx.createLinearGradient(0, 0, width, height)
        g.addColorStop(0, '#3884ac')
        g.addColorStop(1, '#514097aa')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, width, height)
        ctx.clearRect(0, 0, width / 5, height / 5)
        const bitmap = await createImageBitmap(surface)
        surface.width = surface.height = 0
        const id = resources.add(bitmap)
        const doc = createDocument(
          { name: 'Test', width, height, background: 'transparent', color: '' },
          id,
        )
        let last = performance.now(),
          gap = 0,
          ticks = 0
        const pulse = () => {
          const time = performance.now()
          gap = Math.max(gap, time - last)
          last = time
          ticks++
        }
        const timer = setInterval(pulse, 16)
        const signal = new AbortController().signal
        const t0 = performance.now()
        const thumb = await makePreview(doc)
        const t1 = performance.now()
        const { file } = await serialize(
          doc,
          { zoom: 1, autoFit: false, pan: { x: 0, y: 0 } },
          signal,
        )
        const t2 = performance.now()
        resources.release(id)
        const opened = await deserialize(file, signal)
        const t3 = performance.now()
        for (const id of imageIds(opened.doc)) resources.release(id)
        clearInterval(timer)
        pulse()
        return {
          width,
          height,
          previewMs: Math.round(t1 - t0),
          saveMs: Math.round(t2 - t1),
          openMs: Math.round(t3 - t2),
          bytes: file.size,
          thumbBytes: thumb.size,
          ticks,
          maxGapMs: Math.round(gap),
          remaining: resources.count - before,
        }
      },
      { width, height },
    )
    console.log(JSON.stringify(metrics))
    if (metrics) expect(metrics.remaining).toBe(0)
  }
})
