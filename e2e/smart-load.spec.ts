import { test, expect } from '@playwright/test'
import type { Layer } from '../src/core/layer/model'
test('Smart sources · full-size pixels, 4K and 8K shared bitmap residency', async ({ page }) => {
  test.setTimeout(130000)
  await page.goto('/')
  const rows = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { createDocument } = await load('core/document/model'),
      { useWorkspace: w, current } = await load('stores/workspace')
    const { resources } = await load('services/resources'),
      { convert } = await load('services/smart')
    const { resetFrame } = await load('engines/smart/resources'),
      sampling = await load('engines/transform/sampling')
    const { scale, rotate, transformed, translate, mul } = await load('engines/transform/matrix')
    const { surface } = await load('engines/blend/renderer'),
      { composite } = await load('engines/render/compositor')
    const signal = new AbortController().signal,
      result = []
    for (const side of [4096, 8192]) {
      const src = surface(side, side)
      src.fillStyle = '#fb8034'
      for (let i = 0; i < side; i += 21) src.fillRect(i, 0, 9, side)
      const bitmap = await createImageBitmap(src.canvas)
      src.canvas.width = 0
      const id = resources.add(bitmap),
        doc = createDocument(
          { name: 'Quality', background: 'transparent', width: side, height: side },
          id,
        )
      const start = performance.now()
      w.getState().add(doc)
      await convert(current(w.getState()), signal)
      const ms = Math.round(performance.now() - start)
      const { layers } = current(w.getState()).doc
      const l = layers[1]
      function render(rows: Layer[], width = 1024, height = 1024) {
        const g = surface(width, height)
        composite(g, { ...doc, layers: rows }, undefined, { x: 0, y: 0, width, height })
        return g
      }
      for (const count of [10, 50, 100]) {
        const rows = Array.from({ length: count }, (_, i) => ({
          ...transformed(
            l,
            mul(translate((i % 10) * 100, Math.floor(i / 10) * 100), scale(96 / side)),
          ),
          id: crypto.randomUUID(),
        }))
        const t = performance.now(),
          g = render(rows)
        if (g.getImageData(4, 4, 1, 1).data[3] === 0) throw Error('blank')
        result.push({
          side,
          count,
          ms,
          renderMs: +(performance.now() - t).toFixed(1),
          unique: resources.count,
          MiB: resources.bytes({ ...doc, layers: rows }) / 1048576,
          mipKiB: sampling.pyramidBytes / 1024,
        })
        g.canvas.width = 0
      }
      if (side === 4096) {
        // Keep the existing 64 px round trip below, and check the 100 px milestone separately.
        const tiny = transformed(l, scale(100 / side))
        const flippedTiny = transformed(transformed(tiny, rotate(45)), scale(-1, 1))
        const reset = resetFrame(flippedTiny, 'smartReset')
        if (
          tiny.transform[0] * side !== 100 ||
          reset.resourceId !== id ||
          resources.get(id) !== bitmap ||
          reset.transform[0] !== 1 ||
          reset.transform[3] !== 1
        )
          throw Error('4K resource preservation')
        let scaled = l
        for (const k of [1 / 16, 1 / 4]) {
          scaled = transformed(scaled, scale(k))
          render([scaled]).canvas.width = 0
        }
        const flipped = transformed(transformed(scaled, rotate(35)), scale(-1, 1))
        const restored = resetFrame(flipped, 'smartReset')
        const g = render([restored], side, side),
          original = surface(side, side)
        original.drawImage(bitmap, 0, 0)
        for (let y = 0; y < side; y += 64) {
          const a = g.getImageData(0, y, side, 64).data,
            b = original.getImageData(0, y, side, 64).data
          if (!a.every((v: number, i: number) => v === b[i])) throw Error('pixel difference')
        }
        g.canvas.width = 0
        original.canvas.width = 0
      }
      w.getState().close(doc.id)
      if (resources.count || sampling.pyramidBytes) throw Error('retained cache')
    }
    return result
  })
  console.log('SMART16 ' + JSON.stringify(rows))
  expect(rows.every((r) => r.unique === 1 && r.MiB === (r.side * r.side * 4) / 1048576)).toBe(true)
})
