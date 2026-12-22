import { test, expect } from '@playwright/test'
test('G · adjustment viewport, full quality tile, histogram cache, abort, undo and .bcanvas', async ({
  page,
}) => {
  test.setTimeout(240000)
  await page.goto('/')
  const runs = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { createDocument, validSize } = await load('core/document/model'),
      { layerDefaults } = await load('core/layer/model')
    const { resources } = await load('services/resources'),
      { releaseDoc } = await load('engines/file/importer')
    const { surface } = await load('engines/blend/renderer'),
      { composite } = await load('engines/render/compositor')

    const { analyze } = await load('engines/adjust/input'),
      { defaults } = await load('engines/adjust/model')
    const { setPoint } = await load('engines/adjust/curves')
    const { useWorkspace, current } = await load('stores/workspace'),
      { editAdjustment } = await load('services/adjustments')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { centered } = await load('engines/render/coordinates')
    const { signal } = new AbortController()
    if (validSize({ width: 10000, height: 10000 })) throw Error('unexpected limit')
    const ctx = surface(64, 36)
    const heap = () =>
      Math.round(
        ((performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
          ?.usedJSHeapSize ?? 0) / 1048576,
      )
    const results = []

    const ramp = ctx.createLinearGradient(0, 0, 64, 0)
    ramp.addColorStop(0, '#183254')
    ramp.addColorStop(1, '#f0e4b7')
    ctx.fillStyle = ramp
    ctx.fillRect(0, 0, 64, 36)
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [7680, 4320],
    ] as const)
      for (const n of [5, 10, 20, 50]) {
        const initial = heap()
        const resourceId = resources.add(await createImageBitmap(ctx.canvas))
        const base = {
          ...layerDefaults('Chart', 64, 36),
          type: 'image',
          resourceId,
          transform: [width / 64, 0, 0, height / 36, 0, 0],
        }
        const rows = Array.from({ length: n }, (_, i) => {
          const adjustment = defaults(
            ['levels', 'curves', 'brightnessContrast', 'exposure', 'invert'][i % 5],
          )
          if (i % 5 === 0) adjustment.channels[0].gamma = 1.03
          if (i % 5 === 1) adjustment.channels[0] = setPoint(adjustment.channels[0], -1, 130, 141)
          if (i % 5 === 2) adjustment.brightness = 8
          if (i % 5 === 3) adjustment.ev = -0.05
          return {
            ...layerDefaults('Adjust ' + i, width, height),
            type: 'adjustment',
            resourceId: null,
            adjustment,
            parameterVersion: 1,
            processingVersion: 1,
          }
        })
        const d = {
          ...createDocument({ width, height, name: 'LUT', background: 'transparent' }),
          layers: [base, ...rows],
          activeLayerId: rows[1].id,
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

        const moved = { ...d, layers: [base, rows.at(-1), ...rows.slice(0, -1)] }
        const reordered = sample(moved),
          tile = sample(moved, true)
        if (cold.data.every((v, i) => v === reordered.data[i])) throw Error('order')
        const start = performance.now()
        const hist = await analyze(d, d.activeLayerId, 'ajDoc', false, signal)
        const histogram = Math.round(performance.now() - start)
        if (
          hist.count !== 512 * 288 ||
          hist !== (await analyze(d, d.activeLayerId, 'ajDoc', false, signal))
        )
          throw Error('histogram')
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
          for (let i = 0; i < 12; i++) {
            const l = tab().doc.layers[1 + (i % 2)],
              value = structuredClone(l.adjustment)
            if (i % 2) value.channels[0] = setPoint(value.channels[0], 1, 130, 110 + i * 2)
            else value.channels[0].gamma = 1 + i * 0.01
            editAdjustment(tab(), l, value)
          }
          const first = tab().stateId
          const abort = new AbortController()
          const job = analyze(tab().doc, d.activeLayerId, 'ajIn', true, abort.signal)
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
          const next = await analyze(tab().doc, d.activeLayerId, 'ajIn', false, signal)
          if (!next.count) throw Error('fresh job')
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
          histogram,
          io,
          rapid,
          heap: [initial, heap()],
        })
      }
    ctx.canvas.width = 0
    return results
  })
  console.log('ADJUST_SCALE', JSON.stringify(runs))
  expect(runs).toHaveLength(12)
})
