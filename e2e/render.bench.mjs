// Run from either checkout with the same runner and BARA_BROWSER.
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { freemem } from 'node:os'
import { writeFileSync, mkdirSync } from 'node:fs'

const server = await createServer({
  server: { host: '127.0.0.1', port: 5196, strictPort: true, watch: null },
})
await server.listen()
const browser = await chromium.launch({ channel: process.env.BARA_BROWSER || undefined })
const results = { browser: browser.version(), runs: [] }
try {
  for (const [width, height, multi] of [
    [1920, 1080, false],
    [1920, 1080, true],
    [3840, 2160, true],
    [4096, 4096, false],
    [8192, 8192, false],
  ]) {
    const freeGiB = freemem() / 2 ** 30
    if (width === 8192 && freeGiB < 6) {
      console.log('8192 skipped, free GiB', freeGiB)
      continue
    }
    const p = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
    })
    await p.goto('http://127.0.0.1:5196', { waitUntil: 'networkidle' })
    const result = await p.evaluate(
      async ({ width, height, multi }) => {
        const { createDocument } = await import('/src/core/document/model.ts')
        const { resources } = await import('/src/services/resources.ts')
        const { exportImage, sideLimit } = await import('/src/engines/file/images.ts')
        const { fit, centered } = await import('/src/engines/render/coordinates.ts')
        const backend = await import('/src/engines/render/canvas.ts')
        if (width > sideLimit()) return null
        const area = { width: 1080, height: 720 }
        const tick = () => new Promise((resolve) => requestAnimationFrame(resolve))
        const surface = document.createElement('canvas')
        surface.width = width
        surface.height = height
        const src = surface.getContext('2d')
        const gradient = src.createLinearGradient(0, 0, width, height)
        gradient.addColorStop(0, '#1358ee')
        gradient.addColorStop(1, '#dd5339ae')
        src.fillStyle = gradient
        src.fillRect(0, 0, width, height)
        src.fillStyle = '#aeffee90'
        for (let i = 3; i < width; i += 53) src.fillRect(i, 0, 2, height)
        const bitmap = await createImageBitmap(surface)
        surface.width = surface.height = 0
        const overlay = multi ? await createImageBitmap(bitmap, 0, 0, 360, 240) : null
        const times = { first: [], zoom: [], pan: [], frame: [], visibility: [], png: [] }
        const stats = []
        for (let i = -1; i < 5; i++) {
          const id = resources.add(await createImageBitmap(bitmap))
          const doc = createDocument(
            { name: 'Benchmark', width, height, background: 'transparent', color: '' },
            id,
          )
          const ids = [id]
          if (multi) {
            const top = resources.add(await createImageBitmap(overlay))
            ids.push(top)
            doc.layers.push({
              ...doc.layers[1],
              id: crypto.randomUUID(),
              opacity: 0.45,
              x: 31,
              y: -7,
            })
            doc.layers.push({
              ...doc.layers[1],
              id: crypto.randomUUID(),
              resourceId: top,
              width: 360,
              height: 240,
              x: width / 2 - 180,
              y: height / 2 - 120,
              opacity: 0.75,
            })
          }
          const canvas = document.createElement('canvas')
          const renderer = backend.createBenchmarkRenderer?.(canvas, doc.id)
          let calls = 0
          function draw(model, view, key) {
            const t = performance.now()
            if (renderer) renderer.draw(model, view, area)
            else backend.canvasRenderer.draw(canvas, model, view, area, 1)
            // A small readback forces completion instead of timing only submission.
            canvas.getContext('2d').getImageData(540, 360, 1, 1)
            if (i >= 0) times[key].push(performance.now() - t)
            calls++
          }
          await tick()
          draw(doc, fit(doc, area), 'first')
          let v = centered()
          for (const z of [1, 1.25, 1.5, 2, 1.25]) {
            await tick()
            v = centered(z)
            draw(doc, v, 'zoom')
          }
          let last = await tick()
          for (let n = 1; n <= 12; n++) {
            v = { ...v, pan: { x: n * 12, y: n * 4 } }
            draw(doc, v, 'pan')
            const now = await tick()
            if (i >= 0) times.frame.push(now - last)
            last = now
          }
          for (let k = 0; k < 4; k++) {
            const hidden = {
              ...doc,
              layers: doc.layers.map((l, j) =>
                j === doc.layers.length - 1 ? { ...l, visible: false } : l,
              ),
            }
            draw(k % 2 ? doc : hidden, v, 'visibility')
          }
          const start = performance.now()
          await exportImage(doc, 'png', 1)
          if (i >= 0) times.png.push(performance.now() - start)
          const m = renderer
            ? renderer.metrics()
            : { full: calls, partial: 0, bytes: 0, hits: 0, misses: 0 }
          const leftover = renderer?.dispose() ?? 0
          for (const id of ids) resources.release(id)
          if (i >= 0) stats.push({ ...m, resources: resources.count, leftover })
          canvas.width = canvas.height = 0
        }
        bitmap.close()
        overlay?.close()
        return {
          times,
          stats,
          dpr: devicePixelRatio,
          version: backend.createBenchmarkRenderer ? 'phase003' : 'phase002',
        }
      },
      { width, height, multi },
    )
    await p.close()
    if (!result) continue
    const summary = {}
    for (const [key, values] of Object.entries(result.times)) {
      const sorted = [...values].sort((a, b) => a - b)
      summary[key] = [0.5, 0.95].map((q) => +sorted[Math.ceil(sorted.length * q) - 1].toFixed(2))
    }
    results.runs.push({ width, height, multi, freeGiB, ...result, summary })
    console.log(width, height, multi, summary, result.stats.at(-1))
  }
  mkdirSync('.tmp', { recursive: true })
  writeFileSync(
    '.tmp/' + (process.argv[2] === 'alpha' ? 'alpha' : results.runs[0].version) + '-render.json',
    JSON.stringify(results, null, 2),
  )
} finally {
  await browser.close()
  await server.close()
}
