import { test, expect } from '@playwright/test'
import { fixture, button, menu } from './helpers'
test('photo, composite, thumbnail, sign and texture pipelines preserve source pixels', async ({
  page: p,
}) => {
  test.setTimeout(120000)
  await p.goto('/')
  const metrics = await p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { createDocument } = await load('/src/core/document/model.ts')
    const { resources } = await load('/src/services/resources.ts')
    const { output, render } = await load('/src/engines/file/output.ts')
    const { defaults } = await load('/src/engines/file/registry.ts')
    const { decode } = await load('/src/engines/file/pipeline.ts')
    const { serialize, deserialize } = await load('/src/engines/file/project/io.ts')
    const { releaseDoc } = await load('/src/engines/file/importer.ts')
    const { centered } = await load('/src/engines/render/coordinates.ts')
    const { current, useWorkspace } = await load('/src/stores/workspace.ts')
    const { crop, rotateImage, straighten } = await load('/src/engines/image/geometry.ts')
    const { transformed, translate, rect, pt, scale, rotate, homography, mul } = await load(
      '/src/engines/transform/matrix.ts',
    )
    const { processSize } = await load('/src/engines/image/processing.ts')
    const { signal } = new AbortController()
    const c = document.createElement('canvas')
    c.width = 800
    c.height = 600
    const g = c.getContext('2d')!
    for (let i = 0; i < 80; i++) {
      g.fillStyle = 'rgb(' + i * 3 + ',93,' + (245 - i * 2) + ')'
      g.fillRect(i * 10, 20, 9, 556)
    }
    for (let j = 0; j < 600; j += 40) g.clearRect(0, j, 800, 2)
    const original = await createImageBitmap(c)
    const id = resources.add(original)
    const base = createDocument(
      { name: 'Grid', width: 800, height: 600, background: 'transparent' },
      id,
    )
    const results: Record<string, number> = {}
    const resize = async (d: typeof base, width: number, height: number) =>
      processSize(d, { width, height }, 'stretchImage', 144, 'bicubic', false, signal, () => {}, [])
    async function check(d: typeof base, key: string, format = 'png') {
      const { blob, h } = await output(d, { ...defaults(format), quality: 90 }, signal)
      const b = await decode(blob, h, signal)
      if (b.width !== d.width || b.height !== d.height) throw Error(key)
      const cv = document.createElement('canvas')
      cv.width = b.width
      cv.height = b.height
      const ctx = cv.getContext('2d')!
      ctx.drawImage(b, 0, 0)
      if (!ctx.getImageData(cv.width / 2 + 1, cv.height / 2 + 1, 5, 5).data.some((v) => v > 0))
        throw Error('blank')
      if (key === 'texture' && ctx.getImageData(0, 0, 1, 1).data[3]) throw Error('matte')
      results[key] = blob.size
      cv.width = 0
      b.close()
    }
    const small = await resize(base, 640, 480)
    const straight = rotateImage(small, -straighten(pt(0, 20), pt(460, 36), false), 'keepCanvas')
    const wide = crop(straight, rect({ width: 608, height: 342 }, pt(16, 69)))
    await check(wide, 'photo', 'jpeg')
    releaseDoc(small)
    const s = useWorkspace.getState(),
      tab = () => current(useWorkspace.getState())
    s.add(createDocument({ name: '합성', width: 800, height: 600, background: 'transparent' }))
    for (let i = 0; i < 3; i++) {
      const bitmap = await createImageBitmap(c)
      const layer = createDocument(
        { name: 'Shape ' + i, width: 800, height: 600, background: 'transparent' },
        resources.add(bitmap),
      ).layers[1]
      s.insert(transformed(layer, mul(translate(55 * i, 44), mul(rotate(4 * i), scale(0.78)))))
    }
    s.perform({ kind: 'attributes', values: { opacity: 0.64, blendMode: 'multiply' } })
    s.selectLayers(
      tab()
        .doc.layers.slice(1)
        .map((l: { id: string }) => l.id),
    )
    s.perform({ kind: 'groupLayers' })
    s.perform({ kind: 'groupLayers' })
    const comp = tab().doc
    if (comp.layers.filter((l: { type: string }) => l.type === 'group').length !== 2)
      throw Error('nested groups')
    const final = crop(comp, rect({ width: 640, height: 360 }, pt(80, 120)))
    const { file } = await serialize(final, centered(1.25), signal)
    await check(final, 'composition')
    const bytes = (d: typeof base) => {
      const ctx = render(d),
        b = ctx.getImageData(0, 0, d.width, d.height).data
      ctx.canvas.width = 0
      return b
    }
    const before = bytes(final)
    const { doc: restored, view } = await deserialize(file, signal)
    const after = bytes(restored)
    if (
      view.zoom !== 1.25 ||
      restored.layers.length !== final.layers.length ||
      before.some((v: number, i: number) => v !== after[i])
    )
      throw Error('reopening changed pixels')
    results.compared = before.length
    releaseDoc(restored)
    s.close(comp.id)
    const banner = crop(base, rect({ width: 800, height: 450 }, pt(0, 75)))
    banner.layers.push(
      transformed(
        { ...base.layers[1], id: crypto.randomUUID() },
        mul(translate(150, 20), scale(0.55)),
      ),
    )
    const thumb = await resize(banner, 1280, 720)
    await check(thumb, 'thumbPng')
    await check(thumb, 'thumbJpeg', 'jpeg')
    releaseDoc(thumb)
    const sign = crop(base, [pt(20, 55), pt(760, 12), pt(790, 560), pt(55, 530)], {
      width: 720,
      height: 480,
    })
    const logo = transformed(
      { ...base.layers[1], id: crypto.randomUUID() },
      homography(rect(base), [pt(52, 42), pt(500, 80), pt(605, 390), pt(82, 431)]),
    )
    sign.layers.push(logo)
    await check(sign, 'sign')
    const texture = await resize(base, 1024, 1024)
    await check(texture, 'texture', 'tga')
    releaseDoc(texture)
    const gdata = g.getImageData(0, 0, c.width, c.height).data
    let l = base.layers[1]
    for (let i = 0; i < 20; i++) l = transformed(transformed(l, scale(0.25)), scale(4))
    if (
      l.resourceId !== id ||
      resources.get(id) !== original ||
      bytes(base).some((v: number, i: number) => v !== gdata[i])
    )
      throw Error('source changed')
    releaseDoc(base)
    return { ...results, left: resources.count }
  })
  console.log('ALPHA_FLOWS', JSON.stringify(metrics))
  expect(metrics.left).toBe(0)
})
test('fifty edit and disposal cycles plus cancelled previews release tracked resources', async ({
  page: p,
}) => {
  test.setTimeout(120000)
  await p.goto('/')
  const session = await p.context().newCDPSession(p)
  const heap = async () => {
    await session.send('HeapProfiler.collectGarbage')
    return (await session.send('Runtime.getHeapUsage')).usedSize
  }
  const initial = await heap()
  const rows = []
  for (let k = 0; k < 5; k++) {
    const result = await p.evaluate(async () => {
      const load = (s: string) => import(s)
      const { createDocument } = await load('/src/core/document/model.ts')
      const { resources } = await load('/src/services/resources.ts')
      const { cache } = await load('/src/engines/render/cache.ts')
      const { cleared } = await load('/src/core/history/timeline.ts')
      const { useWorkspace, current } = await load('/src/stores/workspace.ts')
      const c = document.createElement('canvas')
      c.width = 800
      c.height = 450
      c.getContext('2d')!.fillRect(12, 33, 600, 284)
      const png = await new Promise<Blob>((r) => c.toBlob((b) => r(b!)))
      const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const s = useWorkspace.getState()
      for (let i = 0; i < 10; i++) {
        const doc = createDocument(
          { name: 'Cycle', width: 800, height: 450, background: 'transparent' },
          resources.add(await createImageBitmap(png)),
        )
        s.add(doc)
        await frame()
        s.perform({ kind: 'newLayer' })
        s.perform({ kind: 'duplicateLayer' })
        s.perform({ kind: 'deleteLayer' })
        const t = current(useWorkspace.getState())
        s.maintain(t.session, (tab: typeof t) => cleared(tab, 'clearHistory'))
        await frame()
        s.close(doc.id)
        await frame()
      }
      return {
        images: resources.count,
        cache: cache.bytes,
        tabs: useWorkspace.getState().tabs.length,
      }
    })
    expect(result).toEqual({ images: 0, cache: 0, tabs: 0 })
    rows.push(await heap())
  }
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(p))
  await expect(p.locator('.layer')).toHaveCount(2)
  await p.evaluate(() => {
    const make = URL.createObjectURL,
      drop = URL.revokeObjectURL
    const live = new Set<string>()
    URL.createObjectURL = (o) => {
      const url = make(o)
      live.add(url)
      return url
    }
    URL.revokeObjectURL = (url) => {
      live.delete(url)
      drop(url)
    }
    Object.assign(window, { live })
  })
  for (let i = 0; i < 8; i++) {
    await menu(p, 'File', 'Export Image')
    await p.getByRole('combobox', { name: 'Format', exact: true }).selectOption('jpeg')
    await expect(p.locator('.compare-images')).toBeVisible()
    await p.locator('dialog input[type=range]').last().press('ArrowLeft')
    await button(p, 'Cancel').click()
    await expect(p.locator('dialog')).toHaveCount(0)
  }
  await expect
    .poll(() =>
      p.evaluate(async () => {
        const load = (s: string) => import(s)
        const { fileStats } = await load('/src/engines/file/pipeline.ts')
        const { resources } = await load('/src/services/resources.ts')
        return [
          fileStats.workers,
          resources.count,
          (window as Window & typeof globalThis & { live: Set<string> }).live.size,
        ]
      }),
    )
    .toEqual([0, 1, 0])
  console.log('ALPHA_HEAP', JSON.stringify({ initial, rows, previews: await heap() }))
})
