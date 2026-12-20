import { test, expect } from '@playwright/test'
import { freemem } from 'node:os'
test('history timings, pixel patches and 100-step rendered identity', async ({ page }) => {
  test.setTimeout(180000)
  await page.goto('/')
  for (const [width, height] of [
    [1920, 1080],
    [3840, 2160],
    [4096, 4096],
    [8192, 8192],
  ] as const) {
    if (width === 8192 && freemem() < 6 * 1024 ** 3) {
      console.log('8192 skipped due to memory')
      continue
    }
    const rows = await page.evaluate(
      async ({ width, height }) => {
        const load = (p: string) => import(p)
        const { useWorkspace, current } = await load('/src/stores/workspace.ts')
        const { configureHistory, initial, useHistoryUI, pixelDraft } =
          await load('/src/stores/history.ts')
        const { createDocument } = await load('/src/core/document/model.ts')
        const { composite } = await load('/src/engines/render/compositor.ts')
        const { resources } = await load('/src/services/resources.ts')
        const { capture, restore } = await load('/src/services/history.ts')
        const { usage } = await load('/src/core/history/memory.ts')
        const { cache } = await load('/src/engines/render/cache.ts')
        configureHistory({ ...initial, steps: 500 })
        const state = useWorkspace.getState(),
          tab = () => current(useWorkspace.getState())
        const frame = () =>
          new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
        const image = document.createElement('canvas')
        image.width = width
        image.height = height
        const g = image.getContext('2d')!
        g.fillStyle = '#ce2466'
        g.fillRect(0, 0, width, height)
        const id = resources.add(await createImageBitmap(image))
        image.width = image.height = 32
        const check = () => {
          g.clearRect(0, 0, 32, 32)
          composite(g, tab().doc)
          return JSON.stringify([tab().doc.layers, ...g.getImageData(0, 0, 32, 32).data])
        }
        const rows = []
        for (const n of [10, 50, 100, 200, 500]) {
          resources.retain(id)
          state.add(
            createDocument({ width, height, name: 'Timing', background: 'transparent' }, id),
          )
          const session = tab().session
          const before = check()
          const time = (op: () => unknown, repeat = 1) => {
            const start = performance.now()
            for (let i = 0; i < repeat; i++) op()
            return +((performance.now() - start) / repeat).toFixed(4)
          }
          const active = tab().doc.activeLayerId
          const edit = (i: number) => state.edit(active, ((i % 99) + 1) / 100)
          let i = 0
          const command = time(() => edit(i++), n)
          const end = check()
          let undo = 0,
            redo = 0
          for (let k = 0; k < 30; k++) {
            undo += time(() => state.history('undo'))
            redo += time(() => state.history('redo'))
          }
          undo = +(undo / 30).toFixed(4)
          redo = +(redo / 30).toFixed(4)
          const back = time(() => {
            for (let i = 0; i < n; i++) state.history('undo')
          })
          if (check() !== before) throw Error('initial mismatch')
          for (let i = 0; i < n; i++) state.history('redo')
          if (check() !== end) throw Error('final mismatch')
          const jump = time(() => state.jumpTo(Math.floor(n / 2)))
          state.jumpTo(n)
          const start = performance.now()
          const s = capture(tab(), 'Point')
          const snapshot = performance.now() - start
          state.edit(active, 'Other')
          const recover = time(() => restore(tab(), s))
          const m = usage(tab()).bytes
          await frame()
          const render = performance.now()
          useHistoryUI.setState({ active: 'history' })
          await frame()
          const panel = performance.now() - render
          const displayed = document.querySelectorAll('.history-list button').length
          if (displayed !== tab().past.length + 1) throw Error('panel count')
          useHistoryUI.setState({ active: 'layers' })
          state.close(tab().doc.id)
          await frame()
          rows.push({
            n,
            command,
            undo,
            redo,
            back,
            jump,
            snapshot: +snapshot.toFixed(3),
            recover,
            panel: +panel.toFixed(2),
            m,
            left: cache.stats(session).count,
          })
        }
        resources.release(id)
        const target = {
          documentId: 'bench',
          layerId: 'raster',
          revision: 0,
          width,
          height,
          data: new Uint8ClampedArray(width * height * 4),
          invalidate: () => {},
        }
        const pixels = pixelDraft(target)
        const patch = new Uint8ClampedArray(1024 * 1024 * 4).fill(126)
        const t = performance.now()
        pixels.edit({ x: 16, y: 16, width: 1024, height: 1024 }, patch)
        const apply = performance.now() - t,
          u = performance.now()
        pixels.travel(true)
        const undo = performance.now() - u,
          r = performance.now()
        pixels.travel(false)
        const redo = performance.now() - r,
          bytes = pixels.bytes
        pixels.clear()
        return { rows, pixels: { apply, undo, redo, bytes }, left: resources.count + pixels.bytes }
      },
      { width, height },
    )
    console.log('HISTORY', width, JSON.stringify(rows))
    expect(rows.left).toBe(0)
    expect(rows.rows.every((r) => r.left === 0)).toBe(true)
  }
})
test('autosave discards a superseded state and late merge cannot cross tabs', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (p: string) => import(p)
    const { current, useWorkspace } = await load('/src/stores/workspace.ts')
    const { createDocument } = await load('/src/core/document/model.ts')
    const { autosave } = await load('/src/services/autosave.ts')
    const { storage } = await load('/src/services/storage/database.ts')
    const { merge } = await load('/src/services/merge.ts')
    const { resources } = await load('/src/services/resources.ts')
    const state = useWorkspace.getState(),
      tab = () => current(useWorkspace.getState())
    state.add(createDocument({ name: 'Race', width: 200, height: 300, background: 'white' }))
    const first = tab()
    const pending = autosave()
    state.edit(first.doc.activeLayerId, 'Race after')
    await pending
    const count = (await storage.list('recovery')).length
    await autosave()
    const backed = (await storage.list('recovery'))[0].stateId === tab().stateId
    const work = merge(tab(), 'flatten').then(
      () => false,
      () => true,
    )
    state.duplicate('Copy')
    state.close(first.doc.id)
    const rejected = await work
    return [count, backed, rejected, resources.count, tab().past.length]
  })
  expect(result).toEqual([0, true, true, 0, 0])
})
