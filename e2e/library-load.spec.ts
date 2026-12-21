import { test, expect } from '@playwright/test'
import type { Brush } from '../src/engines/library/definition'
import type { Catalog } from '../src/engines/library/catalog'
test('49 live strokes, five exported presets, independent restores and load timings', async ({
  page,
}) => {
  test.setTimeout(180000)
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { vault, Vault, cachedBytes } = await load('engines/library/vault'),
      { initial, find } = await load('engines/library/catalog')
    const { blank, meta, asAsset } = await load('engines/library/definition'),
      { procedural } = await load('engines/library/procedural')
    const { swatch, thumbnail, thumbBytes } = await load('engines/library/preview'),
      { encode, decode, merge } = await load('engines/library/archive')
    const lib = await load('stores/library')
    const clock = () => performance.now(),
      ms = (s: number) => Math.round((clock() - s) * 10) / 10
    function check(ok: unknown, label: string) {
      if (!ok) throw Error(label)
    }
    const frame = () =>
      new Promise<void>((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok())))
    const data: Catalog = initial()
    const pixels = (c: HTMLCanvasElement) =>
      c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
    const marks = new Set<string>()
    for (const brush of data.items) {
      const p = pixels(swatch({ brush, assets: {} }, 352, 124))
      check(
        p.some((v, i) => i % 4 === 3 && v !== (brush.tool === 'eraser' ? 255 : 0)),
        brush.name,
      )
      marks.add(p.toString())
    }
    await lib.initialize()
    const t0 = clock()
    for (const b of data.items) thumbnail({ brush: b, assets: {} }, 96, 'both')
    const allThumb = ms(t0)
    const tip = asAsset(procedural('tip', 'leaf')),
      texture = asAsset(procedural('texture', 'canvasFabric')),
      secondary = asAsset(procedural('tip', 'round'))
    const items: Brush[] = Array.from({ length: 5 }, (_, i) => {
      const b: Brush = blank('Birch ' + i)
      b.category = 'woods'
      b.tags = ['nature', 'birch']
      b.settings.size = 32 + i * 4
      b.settings.spacing = 40
      b.material.shape = 'custom'
      b.material.rotation = 72
      b.material.scatter.on = true
      b.material.colors.on = true
      b.material.colors.brightness = 25
      Object.assign(b.material.texture, { on: true, kind: 'custom' })
      Object.assign(b.material.dual, { on: true, shape: 'custom' })
      b.assets = { tip: tip.id, texture: texture.id, secondary: secondary.id }
      b.useCurve = true
      b.pressure = { ...b.pressure, curve: 'soft' }
      return b
    })
    const source: Catalog = {
      ...data,
      items: [...items, ...data.items],
      groups: [...data.groups, { name: 'Woods', id: 'woods' }],
      favorites: [items[2]!.id],
      recent: [items[1]!.id],
    }
    check(await lib.persist(source, [tip, texture, secondary]), 'seed')
    const saved: Catalog = lib.library().data
    const packs = []
    for (const subset of [saved.items.slice(0, 5), saved.items]) {
      const start = clock()
      const bytes = await encode(saved, subset, meta('Forest'), false, (k: string) =>
          vault.asset(k),
        ),
        save = ms(start)
      const fresh = new Vault('gallery-' + subset.length)
      const t = clock()
      const out = await decode(bytes.buffer, false)
      const next = merge(initial(), out, 'skip')
      await fresh.write(initial(), next.data, next.added)
      const restored: Catalog = await fresh.load()
      packs.push({ n: subset.length, bytes: bytes.length, save, restore: ms(t) })
      check(
        restored.favorites[0] === items[2]!.id &&
          restored.recent[0] === items[1]!.id &&
          restored.items.length === 54,
        'favorites',
      )
      for (const b of saved.items.slice(0, 5)) {
        const dest = restored.items.find((v) => v.id === b.id)!
        const prev = await vault.assets(b),
          assets = await fresh.assets(dest)
        const a = pixels(swatch({ brush: b, assets: prev }, 300, 112, false, 1022)),
          r = pixels(swatch({ brush: dest, assets }, 300, 112, false, 1022))
        check(
          a.some((v, i) => i % 4 === 3 && v > 0) && a.every((v, i) => r[i] === v),
          'restored pixels',
        )
        for (const k of [
          'name',
          'category',
          'dynamics',
          'tags',
          'pressure',
          'settings',
          'material',
        ] as const)
          check(JSON.stringify(b[k]) === JSON.stringify(dest[k]), k)
        for (const k of ['tip', 'texture', 'secondary'])
          check(
            assets[k].data.every((v: number, i: number) => v === prev[k].data[i]),
            'asset ' + k,
          )
      }
    }
    const original = vault.write
    try {
      vault.write = async () => {
        throw new DOMException('full', 'QuotaExceededError')
      }
      check(!(await lib.persist({ favorites: [] })) && lib.library().error === 'storage', 'quota')
    } finally {
      vault.write = original
    }
    check(!(await lib.persist({ items: [] }, [], AbortSignal.abort())), 'cancel')
    check((await vault.load()).favorites[0] === saved.favorites[0], 'retained')
    const lists = []
    for (const n of [48, 50, 100, 500, 1000]) {
      const items: Brush[] = Array.from({ length: n }, (_, i) => ({
        ...data.items[i % data.items.length]!,
        id: 'test' + i,
        name: 'Sample ' + i,
        builtIn: false,
        category: 'mine',
      }))
      const s: Catalog = { ...initial(), items, favorites: ['test2'] }
      lib.patch({ data: s })
      const start = clock()
      lib.openLibrary()
      await frame()
      const cards = document.querySelectorAll('.bl-card')
      const grid = document.querySelector<HTMLElement>('.bl-cards')!
      check(grid.dataset.count === String(n) && cards.length <= 80, 'count ' + cards.length)
      const display = ms(start),
        k = clock()
      check(
        find(s, 'sample ' + (n - 1), 'mine').length === 1 && find(s, '', 'favorites').length === 1,
        'search',
      )
      const search = ms(k)
      grid.scrollTop = grid.scrollHeight
      for (let i = 0; i < 10 && !grid.querySelector('[aria-label="Sample ' + (n - 1) + '"]'); i++) {
        await frame()
        grid.scrollTop = grid.scrollHeight
      }
      check(grid.querySelector('[aria-label="Sample ' + (n - 1) + '"]'), 'scroll ' + n)
      const t = clock()
      await lib.activate(items[n - 1], false)
      check(lib.library().active.brush.id === 'test' + (n - 1), 'active')
      const select = ms(t)
      lib.patch({ page: undefined, active: undefined })
      await frame()
      lists.push({ n, display, search, select })
    }

    const { Stroke } = await load('engines/brush/engine'),
      { identity } = await load('engines/transform/matrix'),
      { point } = await load('engines/brush/input')
    const ink = { hex: '#39749e', alpha: 100 }
    const strokes = []
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [7680, 4320],
    ] as const) {
      for (const size of [5, 30, 100, 500, 1000, 2500, 5000]) {
        for (const mode of ['texture', 'dual', 'scatter'] as const) {
          if (
            size > 500 &&
            mode !== (width === 1920 ? 'texture' : width === 3840 ? 'dual' : 'scatter')
          )
            continue
          const brush: Brush = blank()
          brush.material[mode].on = true
          brush.material.scatter.amount = 20
          const settings = { ...brush.settings, size },
            style = { brush, assets: {}, background: ink }
          const engine = new Stroke(
            {
              width,
              height,
              doc: { width, height },
              matrix: identity,
              settings,
              tool: 'brush',
              style,
              locked: false,
              mask: false,
              read: (_id: number, _x: number, _y: number, w: number, h: number) =>
                new Uint8ClampedArray(w * h * 4),
            },
            settings,
            ink,
          )
          const start = clock()
          engine.path.add(point({ x: width / 2, y: height / 2 }))
          engine.path.finish()
          const input = ms(start)
          engine.flush()
          check(engine.changed, mode + size)
          strokes.push([width, size, mode, input, ms(start), engine.bytes])
        }
      }
    }
    const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
      ?.usedJSHeapSize
    return {
      marks: marks.size,
      lists,
      allThumb,
      packs,
      thumbBytes: thumbBytes(),
      cachedBytes: cachedBytes(),
      heap,
      strokes,
    }
  })
  console.log('BENCH34 ' + JSON.stringify(result))
  expect(result.marks).toBe(49)
  expect(result.thumbBytes).toBeLessThanOrEqual(16 * 1024 ** 2)
  expect(result.cachedBytes).toBeLessThanOrEqual(96 * 1024 ** 2)
})
