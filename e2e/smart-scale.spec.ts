import { test, expect } from '@playwright/test'
test('G · smart filter viewport, native tile, PNG dimensions, abort, undo and .bcanvas', async ({
  page,
}) => {
  test.setTimeout(420000)
  await page.goto('/')
  const runs = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { createDocument, validSize } = await load('core/document/model'),
      { layerDefaults } = await load('core/layer/model')
    const { resources } = await load('services/resources'),
      { releaseDoc } = await load('engines/file/importer')
    const { surface } = await load('engines/blend/renderer'),
      { composite } = await load('engines/render/compositor')

    const { create, empty, order, change } = await load('engines/filters/model')
    const { defaults } = await load('engines/file/registry'),
      { output } = await load('engines/file/output')
    const { useWorkspace, current } = await load('stores/workspace'),
      { commit, applyStack } = await load('services/filters')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { centered } = await load('engines/render/coordinates')
    const { signal } = new AbortController()
    if (validSize({ width: 10000, height: 10000 })) throw Error('unexpected limit')
    const ctx = surface(320, 180)
    const heap = () =>
      Math.round(
        ((performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
          ?.usedJSHeapSize ?? 0) / 1048576,
      )
    const results = []

    const ramp = ctx.createLinearGradient(0, 0, 320, 0)
    ramp.addColorStop(0, '#183254')
    ramp.addColorStop(1, '#f0e4b7')
    ctx.fillStyle = ramp
    ctx.fillRect(0, 0, 320, 180)
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [7680, 4320],
    ] as const)
      for (const n of [1, 5, 10, 20, 50]) {
        const initial = heap()
        const resourceId = resources.add(await createImageBitmap(ctx.canvas))
        const base = {
          ...layerDefaults('Chart', 320, 180),
          type: 'image',
          resourceId,
          transform: [width / 320, 0, 0, height / 180, 0, 0],
        }

        const stack = {
          ...empty(),
          filters: Array.from({ length: n }, (_, i) =>
            create(['gaussianBlur', 'sharpen', 'addNoise', 'boxBlur', 'highPass'][i % 5]),
          ),
        }
        const d = {
          ...createDocument({ width, height, name: 'Filter chart', background: 'transparent' }),
          layers: [{ ...base, filterStack: stack }],
          activeLayerId: base.id,
        }
        function sample(doc: typeof d, tile = false) {
          const g = surface(512, tile ? 512 : 288)
          if (tile) g.translate(-width / 2 + 256, -height / 2 + 256)
          else g.scale(512 / width, 288 / height)
          const t = performance.now()
          composite(
            g,
            doc,
            undefined,
            tile ? { x: width / 2 - 256, y: height / 2 - 256, width: 512, height: 512 } : undefined,
          )
          const image = g.getImageData(0, 0, g.canvas.width, g.canvas.height)
          const ms = +(performance.now() - t).toFixed(2)
          if (!image.data[3]) throw Error('blank')
          g.canvas.width = 0
          return { ms, data: image.data as Uint8ClampedArray }
        }
        const cold = sample(d),
          warm = sample(d)
        if (!warm.data.every((v, i) => cold.data[i] === v)) throw Error('cache')

        const moved = { ...d, layers: [{ ...base, filterStack: order(stack, 0, n - 1) }] }
        const reordered = sample(moved),
          tile = sample(moved, true)
        if (n > 1 && cold.data.every((v, i) => v === reordered.data[i])) throw Error('order')
        let png = 0
        if (n === 5) {
          const clock = performance.now(),
            result = await output(moved, defaults('png', 72), signal),
            bitmap = await createImageBitmap(result.blob)
          if (bitmap.width !== width || bitmap.height !== height) throw Error('export')
          bitmap.close()
          png = Math.round(performance.now() - clock)
        }
        const t = performance.now(),
          file = await serialize(moved, centered(1), signal),
          back = await deserialize(file.file, signal)
        const io = Math.round(performance.now() - t)
        if (!sample(back.doc).data.every((v, i) => v === reordered.data[i])) throw Error('archive')
        releaseDoc(back.doc)
        let rapid = 0
        if (n === 10) {
          const state = useWorkspace.getState(),
            tab = () => current(useWorkspace.getState())
          state.add(d)
          const clock = performance.now()

          const radial = create('radialBlur')
          for (let i = 0; i < 12; i++) {
            const l = tab().doc.layers[0]
            const next = change(l.filterStack, 0, {
              parameters: { ...stack.filters[0].parameters, radius: i * 2 },
            })
            commit(
              tab(),
              l,
              change(next, 1, { parameters: { ...radial.parameters, centerX: i * 7 } }),
            )
          }
          const first = tab().stateId
          const abort = new AbortController()
          const job = applyStack(tab(), tab().doc.layers[0], stack, abort.signal)
          for (let i = 0; i < 8; i++) state.history('undo')
          abort.abort()
          if (
            !(await job.then(
              () => false,
              (e: Error) => e.name === 'AbortError',
            ))
          )
            throw Error('abort')
          for (let i = 0; i < 8; i++) state.history('redo')
          if (tab().stateId !== first) throw Error('history')
          if (tab().doc.layers[0].filterStack.filters[1].parameters.centerX !== 77)
            throw Error('radial')
          rapid = Math.round(performance.now() - clock)
          state.close(d.id)
        } else releaseDoc(d)
        results.push({
          width,
          n,
          cold: cold.ms,
          warm: warm.ms,
          order: reordered.ms,
          tile: tile.ms,
          png,
          io,
          rapid,
          heap: [initial, heap()],
        })
      }
    ctx.canvas.width = 0
    return results
  })
  console.log('SMART_SCALE', JSON.stringify(runs))
  expect(runs).toHaveLength(15)
})
