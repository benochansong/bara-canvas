import { test, expect } from '@playwright/test'
test('relationship load · device tiles, bounded alpha cache, repeated motion and project history', async ({
  page,
}) => {
  test.setTimeout(180000)
  await page.goto('/')
  const report = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { createDocument } = await load('core/document/model'),
      { resources } = await load('services/resources')
    const { clipStats, releaseClips } = await load('engines/render/clipping'),
      { composite } = await load('engines/render/compositor')
    const { visibleTiles } = await load('engines/render/tiles'),
      { bounds, documentDamage, intersects } = await load('engines/render/regions')
    const { link, clip } = await load('services/relationships'),
      { current, useWorkspace } = await load('stores/workspace')
    const { applyMatrix } = await load('engines/transform/selection'),
      { translate, rotate } = await load('engines/transform/matrix')
    const { Command } = await load('core/commands/layers'),
      { makeEffect } = await load('core/layer/effects')
    const { editClips } = await load('core/layer/clipping'),
      { LayerTree } = await load('core/layer/tree')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { centered } = await load('engines/render/coordinates'),
      { releaseDoc } = await load('engines/file/importer')
    const { signal } = new AbortController(),
      s = useWorkspace.getState(),
      tab = () => current(useWorkspace.getState())
    const time = performance.now.bind(performance)
    function ms(f: () => void, n = 1) {
      const start = time()
      for (let i = 0; i < n; i++) f()
      return +((time() - start) / n).toFixed(3)
    }
    async function make(width: number, height: number, count: number) {
      const c = document.createElement('canvas')
      c.width = width
      c.height = height
      const g = c.getContext('2d')!
      g.fillStyle = '#98745680'
      g.fillRect(0, 0, width, height)
      const source = resources.add(await createImageBitmap(c))
      c.width = 0
      const d = createDocument(
        { name: 'Measured', width, height, background: 'transparent' },
        source,
      )
      const layers = Array.from({ length: count }, (_, i) => ({
        ...d.layers[1],
        id: crypto.randomUUID(),
        name: 'Image ' + i,
      }))
      return { ...d, layers, activeLayerId: layers[0]!.id }
    }
    const sizes = [],
      links = []
    for (const [width, height, count] of [
      [1920, 1080, 1],
      [1920, 1080, 5],
      [1920, 1080, 10],
      [3840, 2160, 1],
      [4096, 4096, 1],
      [8192, 8192, 1],
    ] as const) {
      const d = await make(width, height, count + 1)
      const ids = d.layers.slice(1).map((l: { id: string }) => l.id)
      const tree = new LayerTree(d.layers)
      const create = ms(() => editClips(tree, ids, 'createClip'), 50)
      const layers = editClips(tree, ids, 'createClip'),
        chain = new LayerTree(layers)
      const release = ms(() => editClips(chain, ids, 'releaseClip'), 50)
      const doc = { ...d, layers }
      const tiles = visibleTiles(doc, bounds(doc), 512, 0)
      const c = document.createElement('canvas')
      c.width = c.height = 512
      const ctx = c.getContext('2d', { willReadFrequently: true })!
      function paint(frame: typeof doc, tile: (typeof tiles)[number]) {
        ctx.resetTransform()
        ctx.clearRect(0, 0, 512, 512)
        ctx.translate(-tile.rect.x, -tile.rect.y)
        composite(ctx, frame, undefined, tile.rect)
        const px = ctx.getImageData(0, 0, 1, 1).data
        if (px[3] !== 128) throw Error('tile coverage ' + px[3])
      }
      releaseClips()
      const compositeMs = ms(() => {
        for (const t of tiles) paint(doc, t)
      })
      const alpha = clipStats.alphaMs
      const steady = tiles.at(-1)
      releaseClips()
      const before = clipStats.hits
      for (let i = 0; i < 10; i++)
        paint({ ...doc, layers: [layers[0], { ...layers[1], x: i }, ...layers.slice(2)] }, steady)
      const hit = clipStats.hits - before
      if (hit !== 9) throw Error('missed reuse')
      const preview = {
        ...doc,
        layers: [{ ...layers[0], clipView: 'alphaPreview' }, ...layers.slice(1)],
      }
      const previewMs = ms(() => composite(ctx, preview, undefined, steady.rect), 5)
      const damage = documentDamage(doc, {
        ...doc,
        layers: [layers[0], { ...layers[1], x: 10 }, ...layers.slice(2)],
      })
      const dirty = tiles.filter((t: { rect: object }) =>
        damage.rects.some((r: object) => intersects(r, t.rect)),
      ).length
      sizes.push({
        width,
        height,
        count,
        create,
        release,
        alpha,
        compositeMs,
        previewMs,
        hit,
        dirty,
        tiles: tiles.length,
        bytes: resources.bytes(d),
      })
      c.width = 0
      resources.release(layers[0].resourceId)
    }
    for (const n of [2, 10, 50, 100]) {
      const d = await make(128, 128, n)
      s.add(d)
      const ids = d.layers.map((l: { id: string }) => l.id)
      s.selectLayers(ids)
      const create = ms(() => link(tab(), { op: 'linkLayers' }))
      s.selectLayer(ids[0])
      const move = ms(() => applyMatrix(tab(), translate(150, 80)), 20),
        rotateMs = ms(() => applyMatrix(tab(), rotate(30)), 20)
      s.record(tab().session, new Command('moveLinked', tab(), applyMatrix(tab(), translate(1, 0))))
      const undo = ms(() => s.history('undo')),
        redo = ms(() => s.history('redo'))
      links.push({ n, create, move, rotateMs, undo, redo })
      s.close(d.id)
    }
    const d = await make(512, 512, 6)
    s.add(d)
    const ids = d.layers.map((l: { id: string }) => l.id)
    s.selectLayers(ids.slice(0, 3))
    s.perform({ kind: 'groupLayers' })
    const step = (m: number[]) =>
      s.record(tab().session, new Command('moveLinked', tab(), applyMatrix(tab(), m)))
    const timings = []
    for (let i = 0; i < 12; i++) {
      s.selectLayers(ids)
      link(tab(), { op: 'linkLayers' })
      s.selectLayer(ids[1])
      step(rotate(1))
      s.history('undo')
      s.history('redo')
      link(tab(), { op: 'unlinkGroup' })
      clip(tab(), 'createClip', [ids[1], ids[2], ids[4], ids[5]])
      s.selectLayer(ids[0])
      step(translate(1, 0))
      s.selectLayer(ids[1])
      step(translate(0, 1))
      if (i % 4 === 0) {
        const doc = {
          ...tab().doc,
          layers: tab().doc.layers.map((l: { id: string }) =>
            l.id === ids[1] ? { ...l, effects: [makeEffect('invert')] } : l,
          ),
        }
        const start = time(),
          file = (await serialize(doc, centered(1), signal)).file,
          mid = time()
        const copy = (await deserialize(file, signal)).doc
        timings.push([mid - start, time() - mid])
        releaseDoc(copy)
      }
      clip(tab(), 'releaseChain', [ids[0], ids[3]])
      if (resources.count !== 1) throw Error('source leak')
    }
    s.close(d.id)
    return {
      sizes,
      links,
      timings,
      peak: clipStats.peak,
      bytes: clipStats.bytes,
      resources: resources.count,
    }
  })
  console.log('RELATIONSHIPS', JSON.stringify(report))
  expect(report.peak).toBeLessThanOrEqual(32 * 1024 ** 2)
  expect([report.bytes, report.resources]).toEqual([0, 0])
})
