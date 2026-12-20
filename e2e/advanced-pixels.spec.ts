import { test, expect } from '@playwright/test'
test('A–H · precision, order, group composition, versions, preview isolation, raster and project', async ({
  page: p,
}) => {
  test.setTimeout(90000)
  await p.goto('/')
  const result = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { createDocument } = await load('core/document/model'),
      { layerDefaults } = await load('core/layer/model')
    const { resources } = await load('services/resources'),
      { render, output } = await load('engines/file/output')
    const { makeEffect } = await load('core/layer/effects'),
      { captureAll, materialize } = await load('core/layer/comps')
    const { defaults } = await load('engines/file/registry'),
      { serialize, deserialize } = await load('engines/file/project/io')
    const { effectStats, releaseEffects } = await load('engines/render/effects')
    const { current, useWorkspace, displayDoc } = await load('stores/workspace'),
      { effect, preview, comp } = await load('services/advanced')
    const { exportComps, compDefaults } = await load('engines/file/comps')
    const { releaseDoc } = await load('engines/file/importer'),
      { rasterize } = await load('services/rasterize')
    const { centered } = await load('engines/render/coordinates')
    const { signal } = new AbortController()
    const s = useWorkspace.getState(),
      tab = () => current(useWorkspace.getState())
    const c = document.createElement('canvas')
    c.width = 8
    c.height = 4
    const g = c.getContext('2d')!
    g.fillStyle = '#2864b4'
    g.fillRect(0, 0, 8, 4)
    g.fillStyle = 'red'
    g.fillRect(0, 0, 1, 1)
    g.clearRect(1, 0, 1, 1)
    g.fillStyle = '#2864b480'
    g.fillRect(1, 0, 1, 1)
    const source = await createImageBitmap(c),
      id = resources.add(source)
    const d = createDocument(
        { name: 'Character', width: 8, height: 4, background: 'transparent' },
        id,
      ),
      l = d.layers[1],
      bg = d.layers[0]
    function bytes(doc: typeof d, single?: typeof l) {
      const ctx = render(doc, single),
        b = [...ctx.getImageData(0, 0, doc.width, doc.height).data]
      ctx.canvas.width = 0
      return b
    }
    const check = (a: number[], b: number[], tol = 0) => {
      if (a.length !== b.length || a.some((v, i) => Math.abs(v - b[i]!) > tol))
        throw Error(JSON.stringify([a.slice(0, 14), b.slice(0, 14)]))
    }
    const px = (patch: object) => bytes({ ...d, layers: [bg, { ...l, ...patch }] })
    const initial = bytes(d)
    check(px({ fillOpacity: 0.5, opacity: 0.5 }).slice(0, 4), [255, 0, 0, 64], 1)
    const i = makeEffect('invert'),
      b = makeEffect('brightness', 20),
      k = makeEffect('contrast', 50),
      gray = makeEffect('grayscale')
    check(px({ effects: [i] }).slice(4, 8), [215, 155, 75, 128], 2)
    check(px({ effects: [i, i] }), initial, 1)
    const mono = px({ effects: [gray] })
    for (let j = 0; j < mono.length; j += 4)
      check(mono.slice(j, j + 4), [mono[j]!, mono[j]!, mono[j]!, initial[j + 3]!])
    check(px({ effects: [b, k, i] }).slice(8, 12), [182, 92, 0, 255], 1)
    const order = px({ effects: [i, b, k] })
    check(order.slice(8, 12), [255, 245, 125, 255], 1)
    const hit = effectStats.hits
    check(px({ effects: [i, b, k] }), order)
    if (effectStats.hits <= hit) throw Error('cache miss')
    releaseEffects()
    check(px({ effects: [i, b, k] }), order)
    check(px({ effects: [] }), initial)
    const group = { ...layerDefaults('UI', 8, 4), type: 'group', resourceId: null }
    const child = { ...l, blendMode: 'multiply', parentId: group.id },
      ground = { ...bg, color: '#00ff00' }
    const mode = (composition: string) =>
      bytes({ ...d, layers: [ground, child, { ...group, composition }] })
    check(mode('isolated').slice(0, 4), [255, 0, 0, 255])
    check(mode('passThrough').slice(0, 4), [0, 0, 0, 255])
    check(
      bytes({
        ...d,
        layers: [
          child,
          { ...child, id: crypto.randomUUID() },
          { ...group, opacity: 0.5, effects: [i] },
        ],
      }).slice(0, 4),
      [0, 255, 255, 128],
      1,
    )
    const old = await serialize(d, centered(1), signal)
    const prev = (await deserialize(old.file, signal)).doc
    check(bytes(prev), initial)
    if (prev.layers[1].effects?.length || prev.layers[1].fillOpacity !== 1)
      throw Error('legacy defaults')
    releaseDoc(prev)
    const u = { ...l, id: crypto.randomUUID(), name: 'UI', x: 2, width: 8, visible: false }
    const v = {
      ...l,
      id: crypto.randomUUID(),
      name: 'Accent',
      x: 4,
      fillOpacity: 0.25,
      transformLock: true,
    }
    const design = {
      ...d,
      layers: [ground, { ...l, parentId: group.id }, group, v, { ...u, visible: true }],
      activeLayerId: u.id,
    }
    s.add(design)
    const save = (name: string) =>
      comp(tab(), { op: 'createComp', name, description: 'skin', capture: captureAll })
    save('A')
    s.edit(u.id, false)
    s.edit(v.id, 0.5)
    const { Command } = await load('core/commands/layers')
    const move = (layerId: string, patch: object) => {
      const t = tab()
      s.record(
        t.session,
        new Command('moveLayer', t, {
          selected: t.selected,
          doc: {
            ...t.doc,
            layers: t.doc.layers.map((x: { id: string }) =>
              x.id === layerId ? { ...x, ...patch } : x,
            ),
          },
        }),
      )
    }
    move(v.id, { x: 5 })
    save('B')
    s.selectLayer(l.id)
    move(l.id, { transform: [0, 1, -1, 0, 5, 0] })
    effect(tab(), { op: 'addEffect', type: 'invert' })
    s.edit(group.id, false)
    save('C')
    const comps = tab().doc.comps,
      values = comps.map((c: typeof l) => bytes(materialize(tab().doc, c)))
    for (const [j, c] of comps.entries()) {
      comp(tab(), { op: 'applyComp', id: c.id })
      check(bytes(tab().doc), values[j])
    }
    const saved = tab()
    preview(saved, { isolation: { ids: [v.id], mode: 'hideOthers' }, bypassEffects: true })
    if (bytes(displayDoc(tab())).join() === bytes(saved.doc).join()) throw Error('isolation')
    const { file } = await serialize(tab().doc, tab().view, signal)
    const loaded = (await deserialize(file, signal)).doc
    check(bytes(loaded), bytes(saved.doc))
    for (const [j, c] of loaded.comps.entries()) check(bytes(materialize(loaded, c)), values[j])
    if (!loaded.layers[3].transformLock) throw Error('lock')
    for (const format of ['png', 'jpeg', 'webp']) {
      const files = await exportComps(
        tab().doc,
        comps,
        { ...compDefaults, format, zip: false },
        signal,
      )
      for (const [j, f] of files.entries()) {
        const bitmap = await createImageBitmap(f.blob)
        g.clearRect(0, 0, 8, 4)
        g.drawImage(bitmap, 0, 0)
        bitmap.close()
        if (format === 'png') check([...g.getImageData(0, 0, 8, 4).data], values[j])
      }
    }
    const out = await output(tab().doc, defaults('png'), signal)
    const bmp = await createImageBitmap(out.blob)
    g.clearRect(0, 0, 8, 4)
    g.drawImage(bmp, 0, 0)
    bmp.close()
    check([...g.getImageData(0, 0, 8, 4).data], bytes(saved.doc))
    if (tab().doc !== saved.doc || tab().past !== saved.past || tab().stateId !== saved.stateId)
      throw Error('preview changed document')
    preview(tab(), { isolation: undefined, bypassEffects: false })
    releaseDoc(loaded)
    const before = tab(),
      actual = bytes(before.doc, before.doc.layers[1])
    await rasterize(tab(), 'rasterizeNew')
    check(bytes(tab().doc, tab().doc.layers[2]), actual, 1)
    s.history('undo')
    if (tab().doc.layers !== before.doc.layers) throw Error('structure')
    await rasterize(tab(), 'rasterizeEffects')
    check(bytes(tab().doc, tab().doc.layers[1]), actual, 1)
    s.history('undo')
    await rasterize(tab(), 'rasterizeLayer', true)
    check(bytes(tab().doc, tab().doc.layers[1]), actual, 1)
    s.history('undo')
    check(bytes(d), initial)
    s.close(d.id)
    return {
      resources: resources.count,
      bytes: effectStats.bytes,
      values: new Set(values.map((v: number[]) => v.join())).size,
    }
  })
  expect(result).toEqual({ resources: 0, bytes: 0, values: 3 })
})

test('PSD · bakes leaf fill and invert once and preserves combined group results', async ({
  page: p,
}) => {
  await p.goto('/')
  const result = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { createDocument } = await load('core/document/model')
    const { layerDefaults } = await load('core/layer/model')
    const { makeEffect } = await load('core/layer/effects')
    const { output } = await load('engines/file/output')
    const { defaults } = await load('engines/file/registry')
    const { decodePsd } = await load('engines/file/psd')
    const d = createDocument({
      name: 'PSD',
      width: 16,
      height: 16,
      color: '#ff0000',
      background: 'customColor',
    })
    const l = { ...d.layers[0], fillOpacity: 0.5, opacity: 0.5, effects: [makeEffect('invert')] }
    const group = {
      ...layerDefaults('UI', 16, 16),
      type: 'group',
      resourceId: null,
      effects: [makeEffect('invert')],
    }
    async function read(layers: typeof d.layers) {
      const { blob } = await output({ ...d, layers }, defaults('psd'), new AbortController().signal)
      const psd = decodePsd(new Uint8Array(await blob.arrayBuffer())),
        first = psd.layers[0]
      return {
        pixel: [...psd.buffers[first.id].data.slice(0, 4)],
        opacity: first.opacity,
        count: psd.layers.length,
      }
    }
    return [await read([l]), await read([{ ...l, parentId: group.id }, group])]
  })
  expect(result[0]!.pixel).toEqual([0, 255, 255, 128])
  expect(result[0]!.opacity).toBeCloseTo(0.5, 2)
  expect(result[1]!.pixel).toEqual([255, 0, 0, 64])
  expect(result[1]!.count).toBe(1)
})
