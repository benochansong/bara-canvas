import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Layer } from '../src/core/layer/model'
test('Milestone · panel updates, shared icons, purge and 4K / 8K operations', async ({ page }) => {
  test.setTimeout(240000)
  await page.goto('/')
  const report = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { current, useWorkspace: w } = await load('stores/workspace'),
      state = w.getState,
      tab = (): Tab => current(state())
    const { resources, purgeCaches } = await load('services/resources'),
      { surface } = await load('engines/blend/renderer'),
      { createDocument } = await load('core/document/model'),
      { layerDefaults } = await load('core/layer/model')
    const { publish, convert } = await load('services/smart'),
      { solve, options } = await load('engines/alignment/solver')
    const { translate } = await load('engines/transform/matrix'),
      { change, begin, preview } = await load('engines/transform/session')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer'),
      sig = new AbortController().signal
    const { makeStyle, makeFx } = await load('engines/styles/model'),
      { stats } = await load('workspace/layout/store')
    const { output, render } = await load('engines/file/output'),
      reg = await load('engines/file/registry'),
      { inspect, decode } = await load('engines/file/pipeline')
    const { diagnostics } = await load('engines/render/diagnostics')
    const frame = () => new Promise<number>((r) => requestAnimationFrame(r)),
      now = () => performance.now()
    const g = surface(72, 64)
    g.fillStyle = '#ee5631'
    g.fillRect(4, 4, 64, 56)
    const source = new File([await new Promise<Blob>((r) => g.canvas.toBlob(r))], 'Logo.png', {
      type: 'image/png',
    })
    const image = async () => resources.add(await decode(source, await inspect(source, sig), sig))
    const rows = [],
      layers = []
    const memory = () =>
      Math.round(
        ((performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
          ?.usedJSHeapSize ?? 0) / 1048576,
      )
    for (const n of [10, 50, 100, 250, 500, 1000]) {
      const id = await image(),
        d = createDocument({ width: 1920, height: 1080, name: 'Shared', background: 'transparent' })
      for (let i = 0; i < n; i++)
        d.layers.push({
          ...layerDefaults('Mark ' + i, 72, 64),
          type: 'image',
          resourceId: id,
          x: (i % 30) * 64,
          y: Math.floor(i / 30) * 52,
        })
      d.activeLayerId = d.layers[1].id
      state().add(d)
      state().selectTool('move')
      await frame()
      await frame()
      const active = begin(tab(), false)
      change({ active: preview(active, translate(1, 1), 'moveLayer') })
      await frame()
      await frame()
      const renders = stats.renders,
        start = now()
      for (let i = 0; i < 12; i++) {
        change({ active: preview(active, translate(i + 1, i), 'moveLayer') })
        await frame()
      }
      const panels = stats.renders - renders,
        ms = +((now() - start) / 12).toFixed(2)
      change({ active: undefined })
      state().edit(d.activeLayerId, 'Selected')
      state().selectLayers(
        tab()
          .doc.layers.slice(1)
          .map((l) => l.id),
      )
      const t = tab(),
        o = solve(t, 'alMove', { ...options(d), position: { x: 5, y: 3 }, check: false })
      publish(t, o.type, o.after.doc, o.after.selected)
      state().perform({ kind: 'groupLayers' })
      state().history('undo')
      state().history('redo')
      const first = now(),
        file = await serialize(tab().doc, tab().view, sig),
        opened = await deserialize(file.file, sig)
      if (opened.doc.layers.length !== n + 2) throw Error('count')
      if (panels > 0) throw Error('Panel rerender during stable preview')
      layers.push({ n, panels, ms, round: +(now() - first).toFixed(1), heap: memory() })
      releaseDoc(opened.doc)
      state().close(d.id)
    }
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [4096, 4096],
      [7680, 4320],
      [8192, 8192],
    ] as const) {
      const row: Record<string, number> = { width, height }
      let time = now()
      const mark = (k: string) => {
        row[k] = +(now() - time).toFixed(2)
        time = now()
      }
      const d = createDocument({ width, height, name: 'Resolution', background: 'transparent' })
      mark('create')
      const id = await image()
      const leaf = { ...layerDefaults('Icon', 72, 64), type: 'image', x: 60, y: 60, resourceId: id }
      d.layers.push(leaf)
      d.activeLayerId = leaf.id
      state().add(d)
      mark('import')
      await convert(tab(), sig)
      mark('smart')
      const t = tab(),
        style = makeStyle(makeFx('stroke'), makeFx('dropShadow'))
      publish(t, 'layerStyle', {
        ...t.doc,
        layers: t.doc.layers.map((l: Layer) => (l.resourceId ? { ...l, style } : l)),
      })
      mark('style')
      state().perform({ kind: 'attributes', values: { blendMode: 'multiply' } })
      mark('blend')
      state().perform({ kind: 'duplicateLayer' })
      mark('duplicate')
      state().selectLayers(
        tab()
          .doc.layers.slice(1)
          .map((l) => l.id),
      )
      const a = solve(tab(), 'gapX', { ...options(d), gap: 24 })
      publish(tab(), a.type, a.after.doc, a.after.selected)
      mark('align')
      state().zoom(0.75)
      mark('zoom')
      state().pan({ x: 24, y: 12 })
      mark('pan')
      state().history('undo')
      state().history('redo')
      await frame()
      await frame()
      const periods = [],
        inputs = []
      let prev = await frame()
      for (let i = 0; i < 20; i++) {
        const start = now(),
          b = solve(tab(), 'alMove', { ...options(d), position: { x: 1, y: 1 } })
        publish(tab(), b.type, b.after.doc, b.after.selected)
        inputs.push(now() - start)
        const next = await frame()
        periods.push(next - prev)
        prev = next
      }
      row.mean = +(periods.reduce((a, b) => a + b) / 20).toFixed(2)
      row.p95 = +periods.sort((a, b) => a - b)[18]!.toFixed(2)
      row.input = +(inputs.reduce((a, b) => a + b) / 20).toFixed(2)
      const metrics = diagnostics.get(tab().session)
      row.cache = metrics?.bytes ?? 0
      row.render = +(metrics?.ms ?? 0).toFixed(2)
      time = now()
      const file = await serialize(tab().doc, tab().view, sig)
      mark('save')
      const opened = await deserialize(file.file, sig)
      mark('reopen')
      const out = await output(opened.doc, reg.defaults('png'), sig)
      mark('png')
      if (!out.blob.size) throw Error('export')
      row.heap = memory()
      releaseDoc(opened.doc)
      state().close(d.id)
      rows.push(row)
    }
    const cycles = []
    for (let i = 0; i < 5; i++) {
      const d = createDocument({
        name: 'Release',
        width: 3840,
        height: 2160,
        background: 'transparent',
      })
      const id = await image()
      for (let k = 0; k < 21; k++)
        d.layers.push({
          ...layerDefaults('Icon', 72, 64),
          type: 'image',
          x: k * 84,
          y: 100,
          resourceId: id,
          style: k === 1 ? makeStyle(makeFx('outerGlow')) : undefined,
        })
      d.activeLayerId = d.layers[2].id
      state().add(d)
      const res = solve(tab(), 'alMove', { ...options(d), position: { x: 8, y: 12 } })
      publish(tab(), res.type, res.after.doc, res.after.selected)
      state().history('undo')
      state().history('redo')
      const pixels = () => {
        const c = render(tab().doc)
        const data = c.getImageData(0, 0, 400, 240).data
        c.canvas.width = 0
        return data
      }
      const a = pixels()
      purgeCaches()

      const b = pixels()
      if (a.some((v: number, k: number) => v !== b[k])) throw Error('purge')
      state().close(d.id)
      cycles.push({ left: resources.count, heap: memory() })
    }
    return { layers, rows, cycles }
  })
  console.log('LOAD20 ' + JSON.stringify(report))
  expect(report.cycles.every((c) => c.left === 0)).toBe(true)
})
