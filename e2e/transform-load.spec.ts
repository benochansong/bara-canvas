import { test, expect } from '@playwright/test'
test('A · transform load, source preservation, bounded projective rendering and output', async ({
  page,
}) => {
  test.setTimeout(180000)
  await page.goto('/')
  const results = await page.evaluate(async () => {
    const load = (s: string) => import(s)
    const { createDocument } = await load('/src/core/document/model.ts')
    const { resources } = await load('/src/services/resources.ts')
    const { exportImage } = await load('/src/engines/file/images.ts')
    const { composite } = await load('/src/engines/render/compositor.ts')
    const { samplingStats } = await load('/src/engines/transform/sampling.ts')
    const { begin, execute, travel } = await load('/src/core/history/timeline.ts')
    const { Command } = await load('/src/core/commands/layers.ts')
    const { applyMatrix, hits, snapTargets, snap, targets } = await load(
      '/src/engines/transform/selection.ts',
    )
    const { rect, homography, rotate, scale, translate, around, pt, transformed } = await load(
      '/src/engines/transform/matrix.ts',
    )
    let identical = false
    const rows = []
    const now = () => performance.now()
    for (const [width, height] of [
      [1920, 1080],
      [2560, 1440],
      [3840, 2160],
      [4096, 4096],
      [8192, 8192],
    ] as const) {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!
      ctx.fillStyle = '#d73182'
      ctx.fillRect(0, 0, width, height)
      ctx.fillStyle = '#02d7b7'
      ctx.fillRect(0, 0, 76, 150)
      const bitmap = await createImageBitmap(canvas)
      const id = resources.add(bitmap)
      const doc = createDocument(
        { width, height, name: 'Benchmark', background: 'transparent' },
        id,
      )
      const layer = doc.layers[1],
        center = pt(width / 2, height / 2)
      if (width === 4096) {
        const hash = async () =>
          new Uint8Array(
            await crypto.subtle.digest('SHA-256', ctx.getImageData(0, 0, width, height).data),
          ).join()
        const before = await hash()
        let n = layer
        for (let i = 0; i < 20; i++) {
          n = transformed(n, around(center, scale(0.25)))
          n = transformed(n, around(center, scale(4)))
        }
        ctx.clearRect(0, 0, width, height)
        composite(ctx, { ...doc, layers: [n] })
        const after = await hash()
        ctx.clearRect(0, 0, width, height)
        ctx.drawImage(resources.get(id), 0, 0)
        identical =
          n.resourceId === id &&
          bitmap === resources.get(id) &&
          before === after &&
          before === (await hash())
      }
      canvas.width = canvas.height = 512
      const m = homography(rect(layer), [
        pt(64, 0),
        pt(width - 64, 0),
        pt(width, height),
        pt(0, height),
      ])
      for (const count of [1, 10, 30, 50, 100]) {
        const layers = Array.from({ length: count }, () => ({ ...layer, id: crypto.randomUUID() }))
        const state = begin({ ...doc, layers, activeLayerId: layers[0]!.id })
        const time = (fn: () => unknown, k = 5) => {
          const a = now()
          for (let i = 0; i < k; i++) fn()
          return +((now() - a) / k).toFixed(3)
        }
        const guides = time(() => snapTargets(state)),
          c = snapTargets(state)
        const box = targets(state).area,
          snapping = time(() => snap(box, c, 1), 30)
        const hit = time(() => hits(layers, pt(30, 30)), 10)
        state.selected = layers.map((l) => l.id)
        const move = time(() => applyMatrix(state, translate(3, 7)))
        const resize = time(() => applyMatrix(state, around(center, scale(0.5))))
        const turn = time(() => applyMatrix(state, around(center, rotate(30))))
        const projection = time(() => applyMatrix(state, m))
        const draft = applyMatrix(state, m)
        let next = state,
          prior = state
        const commit = time(() => {
          next = execute(state, new Command('perspective', state, draft))
        })
        const undo = time(() => {
            prior = travel(next, 'undo')
          }),
          redo = time(() => travel(prior, 'redo'))
        rows.push({
          width,
          height,
          count,
          hit,
          guides,
          snapping,
          move,
          resize,
          turn,
          projection,
          commit,
          undo,
          redo,
        })
      }
      const t = now()
      ctx.save()
      ctx.scale(512 / width, 512 / width)
      composite(ctx, { ...doc, layers: [transformed(layer, m)] })
      ctx.restore()
      const preview = now() - t
      const start = now(),
        png = await exportImage({ ...doc, layers: [transformed(layer, translate(1, 0))] }, 'png', 1)
      const output = now() - start
      Object.assign(rows.at(-1)!, { preview, output, bytes: png.size, ...samplingStats() })
      resources.release(id)
    }
    return { identical, rows, released: samplingStats() }
  })
  console.log('TRANSFORM_LOAD', JSON.stringify(results))
  expect(results.identical).toBe(true)
  expect(results.released.sourceBytes).toBe(0)
})
