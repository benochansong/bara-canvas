import { test, expect } from '@playwright/test'
test('advanced engine · measured render, history, comp, source and cache lifetime', async ({
  page: p,
}) => {
  test.setTimeout(180000)
  await p.goto('/')
  const stats = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { createDocument } = await load('core/document/model'),
      { layerDefaults } = await load('core/layer/model')
    const { resources } = await load('services/resources'),
      { render } = await load('engines/file/output')
    const { makeEffect } = await load('core/layer/effects'),
      { captureAll, captureComp, materialize } = await load('core/layer/comps')
    const { serialize, deserialize } = await load('engines/file/project/io')
    const { painted, effectStats } = await load('engines/render/effects')
    const { current, useWorkspace, displayDoc } = await load('stores/workspace'),
      { effect, preview, comp } = await load('services/advanced')
    const { exportComps, compDefaults } = await load('engines/file/comps')
    const { releaseDoc } = await load('engines/file/importer'),
      { rasterize } = await load('services/rasterize')
    const { makePreview } = await load('engines/file/project/preview')
    const { signal } = new AbortController(),
      s = useWorkspace.getState(),
      tab = () => current(useWorkspace.getState())
    const now = () => performance.now(),
      out: Record<string, number> = {}
    const take = (label: string, start: number) => (out[label] = +(now() - start).toFixed(2))
    const stack = [makeEffect('brightness', 12), makeEffect('contrast', 35), makeEffect('invert')]
    const canvas = document.createElement('canvas')
    async function asset(w: number, h: number) {
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')!,
        g = ctx.createLinearGradient(0, 0, w, h)
      g.addColorStop(0, '#2255af')
      g.addColorStop(1, '#ef54bb88')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      const source = await createImageBitmap(canvas)
      canvas.width = 0
      return createDocument(
        { name: 'Preview', width: w, height: h, background: 'transparent' },
        resources.add(source),
      )
    }
    for (const [w, h] of [
      [1920, 1080],
      [3840, 2160],
      [4096, 4096],
      [8192, 8192],
    ] as const) {
      const d = await asset(w, h),
        l = d.layers[1],
        image = resources.get(l.resourceId)
      for (const n of w === 8192 ? [3] : [1, 3]) {
        const start = now()
        painted(image, { ...l, effects: stack.slice(0, n) })
        take(w + 'fx' + n, start)
      }
      out['cache' + w] = effectStats.bytes
      out['estimate' + w] = w * h * 4 + effectStats.bytes + 4194304
      releaseDoc(d)
      if (resources.count || effectStats.bytes) throw Error('retained buffer')
    }
    const d = await asset(320, 180),
      l = d.layers[1]
    for (const n of [10, 50, 100, 300, 500]) {
      let start = now()
      const layers = Array.from({ length: n }, (_, i) => ({
        ...l,
        id: crypto.randomUUID(),
        x: i % 20,
        effects: i % 10 ? undefined : stack,
      }))
      take('create' + n, start)
      const groups = Array.from({ length: 4 }, () => ({
        ...layerDefaults('Group', 320, 180),
        type: 'group',
        resourceId: null as string | null,
      }))
      for (const [j, g] of groups.entries()) g.parentId = groups[j + 1]?.id ?? null
      for (const item of layers) item.parentId = groups[0]!.id
      const doc = { ...d, layers: [...layers, ...groups] }
      start = now()
      const ctx = render(doc)
      ctx.getImageData(0, 0, 1, 1)
      ctx.canvas.width = 0
      take('group' + n, start)
      if (n === 100) {
        for (const count of [10, 20]) {
          start = now()
          const list = Array.from({ length: count }, (_, i) => captureComp(doc, 'UI' + i))
          take('createComps' + count, start)
          start = now()
          for (const c of list) materialize(doc, c)
          take('applyComps' + count, start)
        }
      }
    }
    s.add(d)
    let start = now()
    for (const type of ['brightness', 'contrast', 'invert'])
      effect(tab(), { op: 'addEffect', type })
    take('add3', start)
    const id = tab().doc.layers[1].effects[2].id
    start = now()
    effect(tab(), { op: 'disableEffect', id })
    take('disable', start)
    start = now()
    effect(tab(), { op: 'reorderEffect', id, index: 0 })
    take('reorder', start)
    start = now()
    await rasterize(tab(), 'rasterizeNew')
    take('raster', start)
    start = now()
    s.history('undo')
    take('undo', start)
    start = now()
    s.history('redo')
    take('redo', start)
    s.history('undo')
    for (let i = 0; i < 20; i++) {
      s.edit(l.id, (i + 1) / 20)
      comp(tab(), { op: 'createComp', name: 'V' + i, capture: captureAll, description: '' })
    }
    const comps = tab().doc.comps
    start = now()
    await exportComps(tab().doc, comps, compDefaults, signal)
    take('zip20', start)
    start = now()
    await makePreview(tab().doc)
    take('thumbnail', start)
    start = now()
    for (let i = 0; i < 100; i++) {
      preview(tab(), { isolation: { ids: [l.id], mode: 'hideOthers' } })
      displayDoc(tab())
      preview(tab(), { isolation: undefined })
    }
    take('isolate100', start)
    for (let i = 0; i < 30; i++) {
      effect(tab(), { op: 'addEffect', type: 'grayscale' })
      effect(tab(), { op: 'removeEffect', id: tab().doc.layers[1].effects.at(-1).id })
      comp(tab(), { op: 'applyComp', id: comps[i % 20].id })
      for (const kind of ['groupLayers', 'ungroup', 'duplicateLayer', 'deleteLayer'])
        s.perform({ kind })
      if (i % 10 === 9) {
        start = now()
        const { file } = await serialize(tab().doc, tab().view, signal)
        take('save' + i, start)
        start = now()
        const { doc } = await deserialize(file, signal)
        take('load' + i, start)
        releaseDoc(doc)
        out['resources' + i] = resources.count
        out['fxBytes' + i] = effectStats.bytes
      }
    }
    s.close(d.id)
    return { ...out, remaining: resources.count, fxRemaining: effectStats.bytes }
  })
  console.log('ADVANCED_PERF', JSON.stringify(stats))
  expect(stats.remaining).toBe(0)
  expect(stats.fxRemaining).toBe(0)
})
