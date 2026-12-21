import { test, expect } from '@playwright/test'
test('G · viewport, changed base and member, native resolution tile, group cache, worker abort and .bcanvas', async ({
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
    const { attached } = await load('engines/clipboard/mask'),
      { build } = await load('engines/selection/mask')
    const { releaseClips, clipStats } = await load('engines/render/clipping'),
      { groupStats } = await load('engines/render/groups')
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
    for (const [width, height, n, clips, depth] of [
      [1920, 1080, 10, 5, 3],
      [3840, 2160, 50, 20, 5],
      [7680, 4320, 100, 50, 10],
      [7680, 4320, 300, 50, 20],
    ] as const) {
      releaseClips()
      const initial = heap(),
        size = { width, height }
      const groups = Array.from({ length: depth }, (_, i) => ({
        ...layerDefaults('G' + i, width, height),
        type: 'group',
        composition: i % 3 === 1 ? 'passThrough' : 'isolated',
        resourceId: null,
      }))
      groups.forEach((g, i) => {
        g.parentId = groups[i + 1]?.id ?? null
        if (i % 5 === 0) g.pasteMask = attached(g, build(size, 240))
      })
      ctx.fillStyle = '#26497a'
      ctx.fillRect(0, 0, 64, 36)
      ctx.fillStyle = '#e0c072'
      ctx.fillRect(6, 5, 39, 18)
      const resourceId = resources.add(await createImageBitmap(ctx.canvas))
      let base = '',
        count = 0
      const rows = Array.from({ length: n - depth }, (_, i) => {
        const l = {
          ...layerDefaults('L' + i, 64, 36),
          type: 'image',
          resourceId,
          parentId: groups[0].id,
          transform: [width / 64, 0, 0, height / 36, 0, 0],
        }
        if (i % (clips + 1) === 0) {
          base = l.id
          count++
        } else l.clip = { base, version: 1, revision: 1 }
        return l
      })
      const d = {
        ...createDocument({ ...size, background: 'transparent', name: 'Large' }),
        layers: [...rows, ...groups],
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
      const first = {
        ...d,
        layers: d.layers.map((l: (typeof rows)[number], i: number) =>
          i === 0 ? { ...l, opacity: 0.66 } : l,
        ),
      }
      const edit = sample(first)
      const moved = {
        ...first,
        layers: first.layers.map((l: (typeof rows)[number], i: number) =>
          i === 1 ? { ...l, x: 8 } : l,
        ),
      }
      const move = sample(moved),
        tile = sample(moved, true)
      const t = performance.now()
      const archive = await serialize(moved, centered(1), signal)
      const back = await deserialize(archive.file, signal)
      const ms = Math.round(performance.now() - t)
      const restored = sample(back.doc)
      if (
        !move.data.every((v, i) => restored.data[i] === v) ||
        back.doc.layers.length !== n ||
        back.doc.layers[1].clip.base !== rows[0].id
      )
        throw Error('archive')
      if (n === 50) {
        const controller = new AbortController()
        const pending = deserialize(archive.file, controller.signal)
        controller.abort()
        if (
          !(await pending.then(
            () => false,
            (e: Error) => e.name === 'AbortError',
          ))
        )
          throw Error('worker not aborted')
      }
      results.push({
        width,
        n,
        depth,
        count,
        clips,
        cold: cold.ms,
        warm: warm.ms,
        edit: edit.ms,
        move: move.ms,
        tile: tile.ms,
        ms,
        archive: archive.file.size,
        cache: clipStats.bytes + groupStats.bytes,
        heap: [initial, heap()],
      })
      releaseDoc(back.doc)
      releaseDoc(d)
    }
    ctx.canvas.width = 0
    return results
  })
  console.log('CLIP_SCALE', JSON.stringify(runs))
  expect(runs).toHaveLength(4)
})
