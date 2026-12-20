import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
import { freemem } from 'node:os'
const server = await createServer({
  server: { host: '127.0.0.1', port: 5197, strictPort: true, watch: null },
})
await server.listen()
const browser = await chromium.launch({ channel: process.env.BARA_BROWSER || undefined })
const results = { browser: browser.version(), measurements: [] }
mkdirSync('.tmp', { recursive: true })
try {
  for (const [width, height] of [
    [1920, 1080],
    [3840, 2160],
    [4096, 4096],
    [8192, 8192],
  ]) {
    if (width === 8192 && freemem() < 6 * 2 ** 30) {
      console.log('8192 skipped for memory')
      continue
    }
    const p = await browser.newPage()
    await p.goto('http://127.0.0.1:5197/', { waitUntil: 'networkidle' })
    const result = await p.evaluate(
      async ({ width, height }) => {
        const { defaults } = await import('/src/engines/file/registry.ts')
        const { resources } = await import('/src/services/resources.ts')
        const { createDocument } = await import('/src/core/document/model.ts')
        const { layerDefaults } = await import('/src/core/layer/model.ts')
        const { output } = await import('/src/engines/file/output.ts')
        const { importImage, releaseDoc } = await import('/src/engines/file/importer.ts')
        const { archive, recipe, processFile, entries } = await import('/src/engines/file/batch.ts')
        const { Names } = await import('/src/engines/file/names.ts')
        const { inspect, decode, readLayers, fileStats } =
          await import('/src/engines/file/pipeline.ts')
        const signal = new AbortController().signal
        const c = new OffscreenCanvas(width, height),
          ctx = c.getContext('2d')
        const grad = ctx.createLinearGradient(0, 0, width, height)
        grad.addColorStop(0, '#164328')
        grad.addColorStop(1, '#6289dbd0')
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, width, height)
        ctx.fillStyle = '#eb963a'
        for (let x = 0; x < width; x += 96) ctx.fillRect(x, 70, 25, height - 135)
        const doc = createDocument(
          { width, height, name: 'Bench', background: 'transparent', color: '' },
          resources.add(c.transferToImageBitmap()),
        )
        c.width = 0
        const result = { width, height, rgbaMiB: (width * height * 4) / 2 ** 20, timing: {} }
        async function measure(key, fn) {
          const t = performance.now()
          const v = await fn()
          ;(result.timing[key] ??= []).push(+(performance.now() - t).toFixed(1))
          return v
        }
        for (const format of width === 8192
          ? ['png', 'jpeg', 'webp']
          : ['png', 'jpeg', 'webp', 'tiff', 'avif']) {
          for (let loop = 0; loop < (width === 1920 ? 2 : 1); loop++) {
            const start = performance.now()
            const { blob } = await measure('encode-' + format, () =>
              output(doc, defaults(format), signal),
            )
            const file = new File([blob], 'bench.' + (format === 'jpeg' ? 'jpg' : format), {
              type: blob.type,
            })
            const h = await measure('inspect-' + format, () => inspect(file, signal))
            const bitmap = await measure('decode-' + format, () => decode(file, h, signal))
            bitmap.close()
            if (format === 'png' && !loop) {
              result.previewMs = +(performance.now() - start).toFixed(1)
              if (width !== 8192) {
                const { docs } = await measure('open-png', () => importImage(file, signal))
                releaseDoc(docs[0])
              }
              if (width === 1920) {
                const r = recipe()
                r.options = defaults('webp')
                r.mode = 'maxSize'
                const names = new Names()
                const items = await measure('batch-20', async () => {
                  const list = []
                  for (let i = 0; i < 20; i++)
                    list.push(
                      await processFile(
                        { name: file.name, file, index: i },
                        undefined,
                        r,
                        names,
                        i,
                        signal,
                        () => {},
                        () => {},
                      ),
                    )
                  return list
                })
                await measure('zip-20', () => archive(entries(items), signal))
              }
            }
          }
        }
        releaseDoc(doc)
        if (width === 1920) {
          const source = new OffscreenCanvas(64, 64)
          source.getContext('2d').fillRect(0, 0, 64, 64)
          const id = resources.add(source.transferToImageBitmap())
          for (const count of [1, 10, 50, 100]) {
            const layers = Array.from({ length: count }, (_, i) => ({
              ...layerDefaults('Tile ' + i, 64, 64),
              x: (i % 20) * 72,
              y: Math.floor(i / 20) * 72,
              type: 'raster',
              resourceId: id,
            }))
            const source = { ...doc, layers }
            const { blob } = await measure('write-psd-' + count, () =>
              output(source, defaults('psd'), signal),
            ).catch((e) => {
              if (count <= 64) throw e
              result.limit = e.message
              return {}
            })
            if (blob) await measure('read-psd-' + count, () => readLayers(blob, signal))
            await measure('png-layers-' + count, () => output(source, defaults(), signal))
          }
          resources.release(id)
        }
        return { ...result, workers: fileStats.workers, resources: resources.count }
      },
      { width, height },
    )
    console.log(JSON.stringify(result))
    results.measurements.push(result)
    writeFileSync('.tmp/files-bench.json', JSON.stringify(results, null, 2))
    await p.close()
  }
} finally {
  await browser.close()
  await server.close()
}
