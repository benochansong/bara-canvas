import { test, expect } from '@playwright/test'
test('A–E, I, J · measured alpha, isolated chains, output, raster and native round trip', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.goto('/')
  const r = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { createDocument } = await load('core/document/model'),
      { layerDefaults } = await load('core/layer/model')
    const { resources } = await load('services/resources'),
      { render, output, isolate, scopeDefaults } = await load('engines/file/output')
    const { makeEffect } = await load('core/layer/effects'),
      { modes } = await load('core/layer/blend')
    const { defaults } = await load('engines/file/registry'),
      { decode } = await load('engines/file/pipeline'),
      { decodePsd } = await load('engines/file/psd')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { centered } = await load('engines/render/coordinates'),
      { releaseDoc } = await load('engines/file/importer')
    const { clipStats, releaseClips } = await load('engines/render/clipping')
    const { current, useWorkspace, displayDoc } = await load('stores/workspace'),
      { clip, previewChain, bakeChain } = await load('services/relationships')
    const { editLinks } = await load('core/layer/links'),
      { captureComp } = await load('core/layer/comps')
    const { transformed, rotate, translate, mul } = await load('engines/transform/matrix')
    const { signal } = new AbortController()
    const s = useWorkspace.getState(),
      tab = () => current(useWorkspace.getState())
    const c = document.createElement('canvas')
    c.width = c.height = 100
    const g = c.getContext('2d')!
    async function layer(color: string, inset = 0) {
      g.clearRect(0, 0, 100, 100)
      g.fillStyle = color
      g.fillRect(inset, inset, 100 - 2 * inset, 100 - 2 * inset)
      return {
        ...layerDefaults(color, 100, 100),
        type: 'image',
        resourceId: resources.add(await createImageBitmap(c)),
      }
    }
    const d = createDocument({ name: 'Layers', width: 100, height: 100, background: 'transparent' })
    const base = await layer('#0000ff', 25),
      top = await layer('red')
    const frame = (...layers: (typeof base)[]) => ({
      ...d,
      layers,
      activeLayerId: layers.at(-1).id,
    })
    const group = () => ({ ...layerDefaults('Sub', 100, 100), type: 'group', resourceId: null })
    const mask = (l: typeof base, b = base) => ({
      ...l,
      clip: { base: b.id, revision: 1, version: 1 },
    })
    function bytes(doc: typeof d, single?: typeof base) {
      const ctx = render(doc, single)
      const result = ctx.getImageData(0, 0, doc.width, doc.height).data
      ctx.canvas.width = 0
      return result
    }
    const check = (a: ArrayLike<number>, b: ArrayLike<number>, tol = 0) => {
      if (a.length !== b.length) throw Error('length')
      for (let i = 0; i < a.length; i++)
        if (Math.abs(a[i]! - b[i]!) > tol)
          throw Error('channel ' + i + ' ' + a[i] + ' expected ' + b[i])
    }
    const px = (v: Uint8ClampedArray, i = 5050) => [...v.slice(4 * i, 4 * i + 4)]
    const red = [255, 0, 0, 255],
      zero = [0, 0, 0, 0]
    s.add(frame(base, top))
    clip(tab(), 'createClip')
    const original = tab(),
      a = bytes(original.doc)
    for (let i = 0; i < 10000; i++)
      check(px(a, i), i % 100 >= 25 && i % 100 < 75 && i >= 2500 && i < 7500 ? red : zero)
    clip(tab(), 'releaseClip')
    check(px(bytes(tab().doc), 0), red)
    s.history('undo')
    check(bytes(tab().doc), a)
    s.history('redo')
    check(px(bytes(tab().doc), 0), red)
    s.history('undo')
    const half = { ...(await layer('#0000ff80', 25)), id: base.id },
      upper = mask(top),
      semi = mask(await layer('#ff000080'))
    const b = px(bytes(frame(half, upper))),
      mixed = px(bytes(frame(half, semi)))
    check(b, [255, 0, 0, 128])
    for (const type of ['brightness', 'contrast', 'invert', 'grayscale']) {
      check(px(bytes(frame({ ...half, effects: [makeEffect(type)] }, upper))), b)
    }
    check(
      px(bytes(frame({ ...half, clipView: 'alphaPreview', opacity: 0.25 }))),
      [128, 128, 128, 255],
      1,
    )
    check(
      px(bytes(frame(half, { ...upper, opacity: 0.5, fillOpacity: 0.5 }))),
      [64, 0, 191, 128],
      2,
    )
    check(mixed, [128, 0, 127, 128], 2)
    const stack = [
      upper,
      ...(await Promise.all(
        ['yellow', 'aqua', 'magenta', 'lime'].map(async (color) => mask(await layer(color))),
      )),
    ]
    for (let i = 1; i <= 5; i++)
      check(px(bytes(frame(half, ...stack.slice(0, i)))), [
        ...px(bytes(frame(stack[i - 1]), stack[i - 1])).slice(0, 3),
        128,
      ])
    const last = px(bytes(frame(half, ...stack)))
    check(px(bytes(frame(half, upper, { ...stack[1], visible: false }))), b)
    check(px(bytes(frame({ ...half, visible: false }, upper))), zero)
    check(px(bytes(frame({ ...half, opacity: 0.5, fillOpacity: 0.5 }, upper))), [255, 0, 0, 32], 1)
    check(
      px(bytes(frame(half, { ...upper, effects: [makeEffect('invert')] }))),
      [0, 255, 255, 128],
      1,
    )
    check(px(bytes(frame(half, transformed(upper, translate(100, 0))))), [0, 0, 255, 128])
    for (const blendMode of modes) {
      const data = bytes(frame(half, { ...upper, blendMode }))
      check(px(data, 0), zero)
      check([px(data)[3]!], [128])
      const expected = (
        {
          multiply: [0, 0, 0],
          overlay: [0, 0, 255],
          darken: [0, 0, 0],
          lighten: [255, 0, 255],
          exclusion: [255, 0, 255],
          normal: [255, 0, 0],
          screen: [255, 0, 255],
          difference: [255, 0, 255],
        } as Record<string, number[]>
      )[blendMode]
      if (expected) check(px(data).slice(0, 3), expected, 1)
    }
    const hits = clipStats.hits
    check(bytes(original.doc), a)
    if (clipStats.hits <= hits) throw Error('base not reused')
    releaseClips()
    check(bytes(original.doc), a)
    const outer = group(),
      left = { ...group(), parentId: outer.id, opacity: 0.5 },
      right = mask({ ...group(), parentId: outer.id }, left)
    const nested = frame(
      { ...base, parentId: left.id },
      left,
      { ...top, parentId: right.id },
      right,
      outer,
    )
    check(px(bytes(nested)), b)
    check(px(bytes(nested), 0), zero)
    for (const clipping of ['originalContent', 'clippedResult', 'fullChain']) {
      const doc = await isolate(
        frame(half, semi),
        [semi.id],
        { ...scopeDefaults, clipping },
        signal,
      )
      check(
        px(bytes(doc)),
        clipping === 'originalContent' ? b : clipping === 'fullChain' ? mixed : [255, 0, 0, 64],
        2,
      )
    }
    previewChain(tab(), 'alphaPreview')
    check(px(bytes(displayDoc(tab()))), [255, 255, 255, 255])
    check(px(bytes(displayDoc(tab())), 0), [0, 0, 0, 255])
    previewChain(tab(), 'originalContent')
    check(px(bytes(displayDoc(tab())), 0), red)
    previewChain(tab())
    for (const range of ['baseBounds', 'documentBounds', 'trimBounds']) {
      await bakeChain(tab(), range)
      const doc = tab().doc
      if (doc.layers.length !== 3 || doc.layers[2].width !== (range === 'trimBounds' ? 50 : 100))
        throw Error('raster bounds')
      check(bytes(doc, doc.layers[2]), a)
      s.history('undo')
      check(bytes(tab().doc), a)
      s.history('redo')
      check(bytes(tab().doc), a)
      s.history('undo')
    }
    for (const format of ['png', 'jpeg', 'webp', 'bmp', 'tga', 'tiff', 'psd']) {
      const { blob, h } = await output(
        original.doc,
        { ...defaults(format), matte: '#ffffff' },
        signal,
      )
      if (format === 'psd') {
        const psd = decodePsd(new Uint8Array(await blob.arrayBuffer()))
        if (psd.layers.length !== 1) throw Error('PSD fallback')
        check(psd.buffers[psd.layers[0].id].data, a)
        continue
      }
      const img = await decode(blob, h, signal)
      g.clearRect(0, 0, 100, 100)
      g.drawImage(img, 0, 0)
      img.close()
      const v = g.getImageData(0, 0, 100, 100).data
      check(px(v), red, 5)
      if (format === 'png') check(v, a)
      if (format === 'jpeg') check(px(v, 0), [255, 255, 255, 255], 4)
    }
    s.selectLayer(base.id)
    s.perform({ kind: 'deleteLayer' })
    if (tab().doc.layers[0].clip) throw Error('dangling')
    s.history('undo')
    check(bytes(tab().doc), a)
    const { recipe, processFile, listLayers } = await load('engines/file/batch')
    const { Names } = await load('engines/file/names')
    const { makePreview } = await load('engines/file/project/preview')
    async function verifyPixels(blob: Blob) {
      const img = await createImageBitmap(blob)
      g.clearRect(0, 0, 100, 100)
      g.drawImage(img, 0, 0)
      img.close()
      check(g.getImageData(0, 0, 100, 100).data, a)
    }
    await verifyPixels(await makePreview(original.doc))
    for (const asset of [undefined, 'sprite']) {
      const source = listLayers(original, 'eachLayer', true).find(
        (v: { layer: { id: string } }) => v.layer.id === top.id,
      )
      const item = await processFile(
        source,
        original,
        { ...recipe(), asset },
        new Names(),
        0,
        signal,
        () => {},
        () => {},
      )
      await verifyPixels(item.blob)
    }
    const { merge } = await load('services/merge')
    s.selectLayer(top.id)
    await merge(tab(), 'mergeDown')
    check(bytes(tab().doc), a)
    s.history('undo')
    check(bytes(tab().doc), a)
    const pairs = Array.from({ length: 3 }, (_, i) => {
      const sub = { ...group(), parentId: outer.id }
      const lower = { ...half, id: crypto.randomUUID(), parentId: sub.id }
      const upper = mask(
        {
          ...transformed(top, mul(translate(i * 7, 2), rotate(i * 8))),
          id: crypto.randomUUID(),
          parentId: sub.id,
          effects: [makeEffect('brightness', -30)],
          fillOpacity: 0.7,
        },
        lower,
      )
      return [lower, upper, sub]
    })
    let complex = frame(...pairs.flat(), outer)
    for (const [l, u] of pairs) complex = editLinks(complex, [l.id, u.id], { op: 'linkLayers' })
    complex = { ...complex, comps: [captureComp(complex, 'Test')] }
    const file = (await serialize(complex, centered(1), signal)).file
    const copy = (await deserialize(file, signal)).doc
    const structure = (doc: typeof d) => [
      doc.links,
      doc.layers.map((l: typeof base) => [
        l.id,
        l.parentId,
        l.clip,
        l.transform,
        l.x,
        l.y,
        l.effects ?? [],
        l.fillOpacity,
      ]),
      doc.comps,
    ]
    check(bytes(copy), bytes(complex))
    for (const [i, l] of complex.layers.entries())
      if (l.resourceId) check(bytes(complex, l), bytes(copy, copy.layers[i]))
    const same = [structure(complex), structure(copy)]
    releaseDoc(copy)
    for (const v of [half, semi, ...stack.slice(1)]) resources.release(v.resourceId)
    s.close(d.id)
    return { b, mixed, last, same, resources: resources.count, cache: clipStats.bytes }
  })
  console.log(JSON.stringify([r.b, r.mixed, r.last]))
  expect(r.same[1]).toEqual(r.same[0])
  expect([r.resources, r.cache]).toEqual([0, 0])
})
