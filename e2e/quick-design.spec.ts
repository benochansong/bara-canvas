import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Quick · subject, portrait, game, building, ring and low contrast, save and recovery', async ({
  page: p,
}) => {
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
    async function png(ring = false) {
      await copy(tab(), 'layerCopy', false)
      const t = tab()
      publish(t, 'selMove', {
        ...t.doc,
        layers: t.doc.layers.map((l) => ({ ...l, visible: l.id === t.doc.activeLayerId })),
      })
      const { blob } = await output(tab().doc, defaults('png'), signal)
      const im = await createImageBitmap(blob),
        c = surface(320, 320)
      c.drawImage(im, 0, 0)
      im.close()
      ensure(
        c.getImageData(ring ? 60 : 160, 160, 1, 1).data[3] === 255 &&
          (!ring || !c.getImageData(160, 160, 1, 1).data[3]) &&
          c.getImageData(0, 0, 1, 1).data[3] === 0,
        'png',
      )
      c.canvas.width = 0
      return blob.size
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
      a.selectTool('quick')
      const deadline = performance.now() + 10000
      while (!document.querySelector('.qs-layer') && performance.now() < deadline)
        await new Promise((r) => requestAnimationFrame(r))
      ensure(document.querySelector('.qs-layer'), 'quick overlay ready')
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    }

    const { configure } = await load('stores/quick'),
      { processBrush, strokes } = await load('services/quick')
    const { defaults: o, presets } = await load('engines/quick/settings'),
      { start } = await load('engines/quick/brush')
    const { ui } = await load('stores/selection')
    async function select(x: number, y: number, size = 10, mode = 'add', options: object = {}) {
      const v = { ...o, ...options, size, mode }
      configure(v)
      const s = start(v, mode, { x, y, time: 1, pressure: 1 })
      await processBrush([...(mode === 'replace' ? [] : strokes(tab())), s], 'commit')
      ensure(mask() && tab().doc.marquee?.recipe?.kind === 'quick', 'mask')
      ensure(at(mask(), x, y) >= 128 === (mode !== 'subtract'), 'seed')
      return mask()
    }
    for (const name of ['Product', 'Portrait', 'Game', 'Building']) {
      const portrait = name === 'Portrait',
        house = name === 'Building'
      await create(name, (g) => {
        g.fillStyle = house ? '#8cd9ff' : 'white'
        g.fillRect(0, 0, 320, 320)
        g.fillStyle = '#0a283e'
        g.fillRect(72, 112, 176, 156)
        g.fillStyle = portrait ? '#e7ac7d' : '#c0352d'
        g.fillRect(115, 46, 90, 75)
        if (house) {
          g.fillStyle = '#8cd9ff'
          g.fillRect(106, 176, 24, 46)
        }
        if (name === 'Game') {
          g.fillStyle = '#ffd345'
          g.fillRect(248, 138, 5, 105)
          g.fillRect(257, 220, 6, 6)
        }
      })
      const doc = tab().doc
      const first = await select(160, 171, 50, 'replace', presets[portrait ? 6 : 1])
      ensure(first.count > 20000, 'expand')
      await select(160, 80, 26, 'add', presets[portrait ? 6 : 1])
      if (name === 'Game') {
        await select(250, 169, 3)
        await select(259, 222, 2)
      }
      await select(18, 20, 20, 'add')
      await select(18, 20, 20, 'subtract', { enhance: 75, source: 'mgAll', effects: true })
      ensure(at(mask(), 160, 80) && at(mask(), 160, 250) && !at(mask(), 5, 5), 'correction')
      ensure(doc.layers[0]?.resourceId === tab().doc.layers[0]?.resourceId, 'original')
      if (portrait) {
        for (const view of ['selRed', 'selWhite', 'selBlack']) {
          ui({ view, quick: view === 'selRed' })
          await new Promise((r) => setTimeout(r, 66))
        }
      }
      if (house) {
        ensure(!at(mask(), 115, 190) && at(mask(), 72, 150) && !at(mask(), 71, 150), 'window')
        command(tab(), 'selInvert')
        await paintSelection(tab(), 'selFill', '#db8345')
        const q = await reader(tab().doc, o)({ x: 4, y: 5, width: 1, height: 1 })
        ensure(q.data[0] === 219, 'sky')
      } else ensure((await png()) > 100, 'copy')
      a.close(tab().doc.id)
    }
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
    await select(60, 160, 6, 'replace', presets[11])
    await select(160, 56, 6, 'add', presets[11])
    await select(160, 160, 6, 'subtract', { ...presets[11], holes: 0 })
    ensure(at(mask(), 260, 160) && at(mask(), 160, 56), 'ring')
    const old = tab(),
      original = mask()
    save(old, 'Gems')
    const saved = tab()
    const file = (await serialize(saved.doc, saved.view, signal)).file
    const check = (d: Tab['doc']) =>
      same(d.marquee?.saved[0]?.mask, original) && d.marquee?.saved[0]?.recipe?.kind === 'quick'
    const loaded = await deserialize(file, signal)
    ensure(check(loaded.doc), 'project')
    releaseDoc(loaded.doc)
    ensure(await saveRecoveryCopies(), 'recovery save')
    const row = (await storage.list('recovery')).find((r: { id: string }) => r.id === saved.session)
    const recovered = await deserialize(row.file, signal)
    ensure(check(recovered.doc), 'recovered')
    releaseDoc(recovered.doc)

    ensure((await png(true)) > 100, 'jewelry')
    a.close(tab().doc.id)
    await create('Texture', (g) => {
      g.fillStyle = 'rgb(168,168,168)'
      g.fillRect(0, 0, 320, 320)
      for (let x = 80; x < 240; x++) {
        g.fillStyle = x % 2 ? '#888' : '#aaa'
        g.fillRect(x, 80, 1, 160)
      }
    })
    const before = (await select(160, 160, 18, 'replace', { strategy: 'qsRegion' })).count
    const after = await select(12, 12, 12, 'subtract', {
      strategy: 'qsGraph',
      edge: 80,
      texture: 75,
    })
    ensure(at(after, 160, 160) && !at(after, 8, 12), 'texture')
    return { before, after: after.count }
  })
  console.log('TEXTURE25', results)
  expect(results.after).toBeGreaterThan(0)
})
