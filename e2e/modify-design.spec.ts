import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Modify · product, PNG logo, ring, blueprint, key, path and recovery', async ({ page: p }) => {
  test.setTimeout(120000)
  await p.goto('/')
  const results = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { current, useWorkspace: w } = await load('stores/workspace'),
      a = w.getState(),
      tab = (): Tab => current(w.getState())
    const { createDocument } = await load('core/document/model'),
      { resources } = await load('services/resources'),
      { surface } = await load('engines/blend/renderer')
    const { save, command } = await load('services/selection'),
      { copy } = await load('services/clipboard')
    const { at } = await load('engines/selection/mask'),
      { same } = await load('engines/lasso/raster'),
      { output } = await load('engines/file/output'),
      { defaults } = await load('engines/file/registry')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { saveRecoveryCopies } = await load('services/autosave'),
      { storage } = await load('services/storage/database')
    const { paintSelection } = await load('services/selectedPixels'),
      { publish } = await load('services/smart')
    const signal = new AbortController().signal
    const ensure = (v: unknown, label: string) => {
      if (!v) throw Error(label)
    }
    const { reader } = await load('engines/color/source')
    const mask = () => tab().doc.marquee!.active!
    async function create(name: string, draw: (g: CanvasRenderingContext2D) => void) {
      const c = surface(320, 320)
      draw(c)
      const doc = createDocument(
        { width: 320, height: 320, name, background: 'transparent' },
        resources.add(await createImageBitmap(c.canvas)),
      )
      c.canvas.width = 0
      a.add(doc)
      a.selectTool('wand')
      // The lazy wand overlay cancels a pending draft when its previous tab is detached.
      const deadline = performance.now() + 10000
      while (!document.querySelector('.cw-cursor') && performance.now() < deadline)
        await new Promise((r) => requestAnimationFrame(r))
      ensure(document.querySelector('.cw-cursor'), 'wand overlay ready')
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    }
    const { step: s, plan } = await load('engines/modify/settings')
    const mod = await load('services/modify'),
      state = (await load('stores/modify')).current
    const { apply } = await load('services/selection')
    const { transparency } = await load('services/selectedPixels')
    const { makeStyle, makeFx } = await load('engines/styles/model')
    const run = async (steps: unknown[], opts = {}, view = 'moBlackBg') => {
      const old = tab()
      mod.open(old, 'moTitle')
      mod.schedule({ plan: plan(steps, opts), view })
      const deadline = performance.now() + 10000
      while (state().busy && performance.now() < deadline)
        await new Promise((r) => setTimeout(r, 20))
      const r = state().result?.selection
      ensure(r && !state().error, 'preview ' + tab().doc.name)
      ensure(tab().past.length === old.past.length, 'preview history')
      await new Promise((r) => setTimeout(r, 50))
      if (view === 'moBlackBg') {
        ;(await load('stores/modify')).update({ view: 'moWhiteBg' })
        await new Promise((r) => setTimeout(r, 50))
      }
      await mod.commit()
      ensure(same(r.mask, mask()), 'preview commit')
      return r
    }
    async function png(x = 160, y = 160) {
      const { blob } = await output(tab().doc, defaults('png'), signal)
      const im = await createImageBitmap(blob),
        g = surface(320, 320)
      g.drawImage(im, 0, 0)
      im.close()
      ensure(g.getImageData(x, y, 1, 1).data[3]! > 0 && !g.getImageData(0, 0, 1, 1).data[3], 'png')
      g.canvas.width = 0
      return blob.size
    }
    const isolate = async () => {
      await copy(tab(), 'layerCopy', false)
      const t = tab()
      publish(t, 'selMove', {
        ...t.doc,
        layers: t.doc.layers.map((l) => ({ ...l, visible: l.id === t.doc.activeLayerId })),
      })
    }
    const results = []
    {
      const { defaults: options } = await load('engines/wand/settings'),
        { configure, wand } = await load('stores/wand'),
        { schedule } = await load('services/wand')

      async function select(
        x: number,
        y: number,
        patch: object = {},
        kind = 'wand',
        mode = 'replace',
      ) {
        configure({ ...options, ...patch })
        schedule({ point: { x, y }, kind, mode }, true)
        const deadline = performance.now() + 8000
        while (wand().draft && performance.now() < deadline)
          await new Promise((r) => setTimeout(r, 20))
        ensure(!wand().draft && mask(), 'commit')
        return mask()
      }

      await create('Product', (g) => {
        g.fillStyle = 'white'
        g.fillRect(0, 0, 320, 320)
        g.fillStyle = '#223f82'
        g.beginPath()
        g.roundRect(70, 40, 180, 240, 28)
        g.fill()
      })
      await select(10, 10)
      command(tab(), 'selInvert')
      const id = tab().doc.layers[1]!.resourceId
      await run([s('moContract', { r: 1 }), s('moSmooth', { r: 2 }), s('moFeather', { r: 0.5 })])
      await isolate()
      ensure(tab().doc.layers[1]!.resourceId === id, 'source')
      results.push(await png())
      a.close(tab().doc.id)
    }
    await create('Game icon', (g) => {
      g.fillStyle = '#ff6688'
      g.fillRect(128, 88, 64, 144)
      g.fillRect(88, 128, 144, 64)
    })
    const image = await createImageBitmap((await output(tab().doc, defaults('png'), signal)).blob)
    a.close(tab().doc.id)
    a.add(
      createDocument(
        { width: 320, height: 320, name: 'Icon.png', background: 'transparent' },
        resources.add(image),
      ),
    )
    transparency(tab())
    await run(
      [s('moExpand', { r: 10 }), s('moBorder', { side: 'moOutside', r: 5 })],
      {},
      'moTransparent',
    )
    const { plan: op } = await load('core/layer/operations')
    const { selected, ...next } = op(tab().doc, tab().selected, { kind: 'newLayer' })!.after
    publish(tab(), 'selMove', { ...tab().doc, ...next }, selected)
    await paintSelection(tab(), 'selFill', '#32ccfe')
    const icon = tab()
    publish(icon, 'selMove', {
      ...icon.doc,
      layers: icon.doc.layers.map((l) =>
        l.id === icon.doc.activeLayerId ? { ...l, style: makeStyle(makeFx('outerGlow')) } : l,
      ),
    })
    results.push(await png())
    a.close(tab().doc.id)
    {
      const { configure } = await load('stores/quick'),
        { processBrush, strokes } = await load('services/quick')
      const { defaults: o, presets } = await load('engines/quick/settings'),
        { start } = await load('engines/quick/brush')

      async function select(x: number, y: number, size = 10, mode = 'add', options: object = {}) {
        const v = { ...o, ...options, size, mode }
        configure(v)
        const s = start(v, mode, { x, y, time: 1, pressure: 1 })
        await processBrush([...(mode === 'replace' ? [] : strokes(tab())), s], 'commit')
        ensure(mask() && tab().doc.marquee?.recipe?.kind === 'quick', 'mask')
        ensure(at(mask(), x, y) >= 128 === (mode !== 'subtract'), 'seed')
        return mask()
      }

      a.selectTool('quick')
      await create('Ring', (g) => {
        g.strokeStyle = '#e9ae39'
        g.lineWidth = 24
        g.beginPath()
        g.arc(160, 160, 100, 0, Math.PI * 2)
        g.stroke()
        g.fillStyle = '#b51729'
        g.fillRect(127, 40, 66, 39)
        g.fillStyle = '#fff0d8'
        g.fillRect(155, 244, 10, 6)
      })
      a.selectTool('quick')
      const deadline = performance.now() + 10000
      while (!document.querySelector('.qs-layer') && performance.now() < deadline)
        await new Promise((r) => requestAnimationFrame(r))
      ensure(document.querySelector('.qs-layer'), 'quick overlay ready')
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      await select(60, 160, 6, 'replace', presets[11])
      await select(160, 56, 6, 'add', presets[11])
      await select(160, 160, 6, 'subtract', { ...presets[11], holes: 0 })
      ensure(at(mask(), 260, 160) && at(mask(), 160, 56), 'ring')

      await run(
        [s('moIslands'), s('moSmooth', { r: 1, protectHoles: true }), s('moShift', { shift: -1 })],
        { thin: true, seeds: true, background: true },
        'moTransparent',
      )
      ensure(!at(mask(), 160, 160) && at(mask(), 60, 160) && at(mask(), 160, 56), 'protected ring')
      await isolate()
      results.push(await png(60, 160))
      a.close(tab().doc.id)
    }
    const cr = await load('services/range')
    async function range(x: number, y: number) {
      cr.openRange(tab())
      cr.change({ ...(await load('engines/range/settings')).defaults, fuzz: 10 })
      await cr.samplePoint({ x, y }, 'crPick')
      const { range } = await load('stores/range')
      const deadline = performance.now() + 8000
      while (range().progress !== undefined && performance.now() < deadline)
        await new Promise((r) => setTimeout(r, 10))
      await cr.commit()
    }
    await create('Blueprint', (g) => {
      g.fillStyle = 'white'
      g.fillRect(0, 0, 320, 320)
      g.fillStyle = '#101010'
      g.fillRect(60, 44, 2, 230)
      g.fillRect(60, 105, 90, 2)
      g.fillRect(151, 105, 110, 2)
      g.fillRect(7, 8, 2, 2)
    })
    await range(61, 55)
    await run([s('moThreshold'), s('moIslands'), s('moClose', { r: 1, shape: 'moSquare' })], {
      thin: true,
    })
    ensure(at(mask(), 150, 105) && !at(mask(), 7, 8) && at(mask(), 61, 225), 'drawing')
    await isolate()
    results.push((await serialize(tab().doc, tab().view, signal)).file.size)
    a.close(tab().doc.id)
    await create('Key', (g) => {
      g.fillStyle = '#00ff00'
      g.fillRect(0, 0, 320, 320)
      g.fillStyle = '#889a33'
      g.fillRect(82, 58, 160, 200)
      g.fillStyle = '#cc4411'
      g.fillRect(85, 61, 154, 194)
      g.fillStyle = '#00ff00'
      g.fillRect(100, 100, 2, 2)
    })
    await range(10, 10)
    command(tab(), 'selInvert')
    await run([s('moIslands'), s('moHoles'), s('moShift', { shift: -1 }), s('moFeather', { r: 1 })])
    ensure(!at(mask(), 10, 10) && at(mask(), 100, 100), 'key')
    save(tab(), 'Key')
    await isolate()
    const view = await reader(tab().doc, { source: 'mgLayer', effects: false })({
      x: 0,
      y: 0,
      width: 320,
      height: 320,
    })
    const { correct } = await load('engines/modify/matte')
    const { matteDefaults } = await load('engines/modify/settings')
    const corrected = correct(view, 'moDefringe', { ...matteDefaults, width: 4 })
    ensure(corrected.changed > 0, 'spill')
    results.push(corrected.changed)
    a.close(tab().doc.id)
    await create('Freehand', (g) => {
      g.fillStyle = '#3366cc'
      g.fillRect(0, 0, 320, 320)
    })
    const { raster } = await load('engines/lasso/raster'),
      { shape } = await load('engines/selection/shapes')
    apply(
      tab(),
      raster(
        tab().doc,
        [
          [32, 120],
          [80, 24],
          [130, 88],
          [278, 112],
          [248, 271],
          [101, 212],
        ].map(([x, y]) => ({ x, y })),
        { aa: true },
      ),
    )
    for (const [x, y, mode] of [
      [30, 50, 'add'],
      [230, 200, 'add'],
      [100, 120, 'subtract'],
    ])
      apply(tab(), shape(tab().doc, { x, y, width: 66, height: 36 }, false, false), mode)
    const before = tab()
    mod.store([{ name: 'Flow', favorite: true, value: plan([s('moOpen')]) }])
    await run([s('moOpen'), s('moClose'), s('moContrast', { amount: 40 })], {}, 'moDifference')
    const final = mask()
    ensure(tab().past.length === before.past.length + 1, 'single apply')
    a.history('undo')
    ensure(same(mask(), before.doc.marquee?.active), 'undo')
    a.history('redo')
    ensure(same(mask(), final), 'redo')
    const old = tab(),
      original = mask()
    save(old, 'Edges')
    const saved = tab()
    const file = (await serialize(saved.doc, saved.view, signal)).file
    const check = (d: Tab['doc']) =>
      same(d.marquee?.saved[0]?.mask, original) &&
      d.marquee?.modification?.presets[0]?.name === 'Flow'
    const loaded = await deserialize(file, signal)
    ensure(check(loaded.doc), 'project')
    releaseDoc(loaded.doc)
    ensure(await saveRecoveryCopies(), 'recovery save')
    const row = (await storage.list('recovery')).find((r: { id: string }) => r.id === saved.session)
    const recovered = await deserialize(row.file, signal)
    ensure(check(recovered.doc), 'recovered')
    releaseDoc(recovered.doc)

    return results
  })
  console.log('DESIGN27', results)
  expect(results).toHaveLength(5)
})
