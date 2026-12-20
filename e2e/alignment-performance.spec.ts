import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Alignment · index, drag loop, distribution and history to 1000 with 5000 index records', async ({
  page,
}) => {
  test.setTimeout(100000)
  await page.goto('/')
  const report = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { current, useWorkspace: w } = await load('stores/workspace'),
      state = w.getState,
      tab = (): Tab => current(state())
    const { resources } = await load('services/resources'),
      { surface } = await load('engines/blend/renderer'),
      { createDocument } = await load('core/document/model'),
      { layerDefaults } = await load('core/layer/model')
    const { publish } = await load('services/smart'),
      { solve, options } = await load('engines/alignment/solver'),
      { SpatialIndex, collisions } = await load('engines/alignment/spatial')
    const { standard } = await load('engines/alignment/config'),
      { registry, resolve } = await load('engines/alignment/snap'),
      { initial } = await load('engines/precision/snap')
    const { translate } = await load('engines/transform/matrix'),
      { begin, preview, change } = await load('engines/transform/session'),
      { updateAlign } = await load('stores/alignment')
    const rows = []
    const time = (fn: (i: number) => unknown, total = 1) => {
      const t = performance.now()
      for (let i = 0; i < total; i++) fn(i)
      return +((performance.now() - t) / total).toFixed(3)
    }
    const frame = () => new Promise<number>((r) => requestAnimationFrame(r))
    for (const n of [10, 100, 500, 1000, 5000]) {
      const a = surface(16, 16)
      a.fillStyle = '#fa9866'
      a.fillRect(0, 0, 16, 16)
      const d = createDocument({
        name: 'Grid',
        width: 1920,
        height: 1200,
        background: 'transparent',
      })
      const id = resources.add(await createImageBitmap(a.canvas))
      a.canvas.width = 0
      const ids = []
      for (let i = 0; i < Math.min(n, 1000); i++) {
        const l = {
          ...layerDefaults('Icon ' + i, 16, 16),
          type: 'image',
          resourceId: id,
          x: 24 + 44 * (i % 40),
          y: 24 + 44 * Math.floor(i / 40),
        }
        ids.push(l.id)
        d.layers.push(l)
      }
      d.activeLayerId = ids[0]
      state().add(d)
      const r = registry(tab(), standard, initial)
      const target = r.index.boxes.values().next().value
      const data = Array.from({ length: n }, (_, i) => ({
        ...target,
        id: 'p' + i,
        order: i,
        box: { x: 24 + 44 * (i % 40), y: 24 + 44 * Math.floor(i / 40), width: 16, height: 16 },
      }))
      const index = time(() => (r.index = new SpatialIndex(data)), 3)
      const update = time(() => r.index.update(data[1]!.id, data[1]), 20)
      const find = time((i) => r.index.query({ x: i, y: 34, width: 240, height: 240 }), 100)
      const hit = (i: number) =>
        resolve({ x: i + 30, y: 26, width: 16, height: 16 }, r, 1, standard)
      const snap = time(hit, 30)
      const heap = Math.round(
        ((performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
          ?.usedJSHeapSize ?? 0) / 1048576,
      )
      const record = { n, index, update, find, snap, heap }
      if (n > 1000) {
        rows.push(record)
        state().close(d.id)
        continue
      }
      r.index = registry(tab(), standard, initial).index
      const active = begin(tab(), false)
      const previewMs = time((i) => preview(active, translate(i, 5), 'moveLayer'), 20)
      await frame()
      await frame()
      const start = await frame()
      let loop = 0
      for (let i = 0; i < 12; i++) {
        loop += time(() => {
          const h = hit(i)
          updateAlign({ feedback: h.feedback })
          change({
            active: preview(active, translate(6 + i + h.delta.x, 2 + h.delta.y), 'moveLayer'),
          })
        })
        await frame()
      }
      const average = +(((await frame()) - start) / 13).toFixed(2)
      change({ active: undefined })
      updateAlign({ feedback: undefined })
      state().selectLayers(ids)
      const o = { ...options(d), check: false },
        t = tab()
      const align = time(() => solve(t, 'alignCenterY', o))
      const spread = time(() => solve(t, 'gapX', o))
      const path = time(() => solve(t, 'alPath', o))
      const radial = time(() => solve(t, 'alRadial', o))
      const res = solve(t, 'alMove', { ...o, position: { x: 12, y: 24 } })
      const collision = time(() => collisions(res.items))
      publish(t, res.type, res.after.doc, res.after.selected)
      const undo = time(() => state().history('undo')),
        redo = time(() => state().history('redo'))
      if (tab().doc.layers[1]!.x !== 36) throw Error('redo')
      rows.push({
        ...record,
        previewMs,
        loop: +(loop / 12).toFixed(3),
        average,
        align,
        spread,
        path,
        radial,
        collision,
        undo,
        redo,
      })
      state().close(d.id)
    }
    return { rows, left: resources.count }
  })
  console.log('BENCH19 ' + JSON.stringify(report))
  expect(report.left).toBe(0)
  expect(report.rows).toHaveLength(5)
})
