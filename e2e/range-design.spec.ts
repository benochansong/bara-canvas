import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Range · car, jewelry, sky, chroma, tones, palette and smart objects, save and recovery', async ({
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
    const { save } = await load('services/selection'),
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
    async function png() {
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
        c.getImageData(160, 160, 1, 1).data[3] === 255 && c.getImageData(0, 0, 1, 1).data[3] === 0,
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
      a.selectTool('move')
      await new Promise((r) => setTimeout(r, 120))
    }

    const { openRange, change, samplePoint, commit, closeRange, add } = await load('services/range')
    const { range, addPalette } = await load('stores/range')
    const { defaults: o, setMode } = await load('engines/range/settings')
    const { presets } = await load('engines/range/presets')
    const { convert } = await load('services/smart')
    const paint = (
      g: CanvasRenderingContext2D,
      style: string,
      x = 0,
      y = 0,
      width = 320,
      height = 320,
    ) => {
      g.fillStyle = style
      g.fillRect(x, y, width, height)
    }
    async function point(x: number, y: number, k = 'crPlus') {
      await samplePoint({ x, y }, k)
    }
    async function wait() {
      const deadline = performance.now() + 8000
      while (range().progress !== undefined && performance.now() < deadline)
        await new Promise((r) => setTimeout(r, 15))
      ensure(range().result && !range().error, 'preview')
      return range().result
    }
    const checkPoint = (x: number, y: number) => at(mask(), x, y)
    const done = async () => {
      const v = await wait()
      const rev = tab().past.length
      const started = performance.now()
      await commit()
      ensure(
        tab().past.length === rev + 1 && same(v.mask, mask()),
        'preview/commit ' + tab().doc.name,
      )
      return performance.now() - started
    }
    const read = (x: number, y: number) =>
      reader(tab().doc, o)({ x, y, width: 1, height: 1 }).then((p: ImageData) => [...p.data])
    await create('Car', (g) => {
      paint(g, '#b6daec')
      paint(g, '#ef243b', 50, 135, 222, 68)
      paint(g, '#911126', 95, 86, 120, 60)
      paint(g, '#db2133', 10, 4, 32, 25)
      for (const x of [89, 231]) {
        g.beginPath()
        g.arc(x, 200, 23, 0, Math.PI * 2)
        g.fillStyle = '#191a27'
        g.fill()
      }
    })
    openRange(tab())
    change({ ...o, fuzz: 44, range: 31, localized: true, distance: 40 })
    await point(161, 155, 'crPick')
    await point(150, 106)
    await point(22, 15, 'crMinus')
    const latency = await done()
    ensure(
      checkPoint(70, 150) && checkPoint(160, 115) && !checkPoint(23, 14),
      'car ' + [checkPoint(70, 150), checkPoint(160, 115), checkPoint(23, 14)],
    )
    const before = await read(23, 14)
    await paintSelection(tab(), 'selFill', '#3366dd')
    ensure(
      (await read(160, 155))[2] === 221 && before.join() === (await read(23, 14)).join(),
      'paint',
    )
    a.close(tab().doc.id)
    await create('Ring', (g) => {
      g.strokeStyle = '#edab32'
      g.lineWidth = 36
      g.beginPath()
      g.arc(160, 160, 95, 0, Math.PI * 2)
      g.stroke()
      paint(g, '#c01346', 122, 42, 70, 41)
      paint(g, '#fbd684', 142, 247, 25, 13)
    })
    openRange(tab())
    change({ ...presets[19], space: 'cw00', fuzz: 42 })
    await point(65, 160)
    await point(255, 160)
    await point(153, 252)
    await point(151, 61, 'crMinus')
    await done()
    ensure(
      checkPoint(155, 255) && checkPoint(65, 160) && !checkPoint(153, 61) && !checkPoint(160, 160),
      'gold',
    )
    const old = tab(),
      original = mask()
    save(old, 'Gems')
    const saved = tab()
    const file = (await serialize(saved.doc, saved.view, signal)).file
    const check = (d: Tab['doc']) =>
      same(d.marquee?.saved[0]?.mask, original) && d.marquee?.saved[0]?.recipe?.kind === 'range'
    const loaded = await deserialize(file, signal)
    ensure(check(loaded.doc), 'project')
    releaseDoc(loaded.doc)
    ensure(await saveRecoveryCopies(), 'recovery save')
    const row = (await storage.list('recovery')).find((r: { id: string }) => r.id === saved.session)
    const recovered = await deserialize(row.file, signal)
    ensure(check(recovered.doc), 'recovered')
    releaseDoc(recovered.doc)

    await copy(tab(), 'layerCopy', false)
    await paintSelection(tab(), 'selFill', '#47dcbb')
    ensure((await read(65, 160))[1] === 220, 'gold copy')
    a.close(tab().doc.id)
    await create('Sky', (g) => {
      paint(g, '#5a9fef')
      paint(g, '#78b5f6', 0, 90, 320, 70)
      paint(g, '#9b7761', 0, 160, 320, 160)
      paint(g, '#559bea', 190, 190, 48, 61)
    })
    await convert(tab(), signal)
    const originalId = tab().doc.layers.find((l) => !!l.smart)?.resourceId
    openRange(tab())
    change({ ...presets[17], range: 59, localized: true, fuzz: 62, source: 'mgRendered' })
    await point(160, 70)
    await point(160, 116)
    await point(212, 202, 'crMinus')
    await done()
    ensure(checkPoint(159, 68) && checkPoint(155, 111) && !checkPoint(216, 218), 'sky')
    ensure(
      originalId && tab().doc.layers.find((l) => !!l.smart)?.resourceId === originalId,
      'smart object',
    )
    a.close(tab().doc.id)

    await create('Key', (g) => {
      paint(g, '#09e514')
      paint(g, '#067315', 0, 0, 80, 320)
      paint(g, '#87274f', 90, 80, 156, 177)
    })
    openRange(tab())
    change({ ...presets[24], invert: true, fuzz: 80 })
    await point(260, 20, 'crPick')
    await point(22, 54)
    const spill = (await wait()).preview.spill.some((v: number) => v > 0)
    await done()
    ensure(checkPoint(169, 146) === 255 && !checkPoint(26, 34) && spill, 'spill')
    const bytes = await png()
    a.close(tab().doc.id)
    await create('Tones', (g) => {
      for (let x = 0; x < 320; x++) {
        const v = Math.min(255, x)
        paint(g, 'rgb(' + v + ',' + v + ',' + v + ')', x, 0, 1, 320)
      }
    })
    openRange(tab())
    for (const name of ['crHighlights', 'crMidtones', 'crShadows']) {
      const options = setMode(name)
      const [a, b] = options.tone
      change({ ...options, tone: [a + 8, b - 8, 12, 12] })
      const v = await wait()
      ensure(
        v.bins.crLum[a + 8] === 320 && at(v.mask, a + 2, 8) === 128 && at(v.mask, b - 2, 8) === 128,
        'soft ' + name,
      )
    }
    closeRange()
    a.close(tab().doc.id)
    const icons = [
      '#12172b',
      '#c5273c',
      '#e7a512',
      '#1459bb',
      '#6becc2',
      '#ffffff',
      '#31cc44',
      '#666666',
    ]
    await create('Palette', (g) => icons.forEach((v, i) => paint(g, v, i * 40, 0, 40, 320)))
    openRange(tab())
    change(o)
    const colors = (await wait()).palette
    ensure(colors.length === 8, 'palette')
    const { hex } = await load('engines/color/space')
    addPalette(colors.map((s: { rgba: number[] }) => hex(s.rgba)))
    for (const s of colors.slice(0, 2)) add(s, s.rgba, 'crPlus')
    await done()
    const m = mask()
    ensure(
      m.count === 25600 &&
        JSON.parse(localStorage.getItem('bara.colorRange.1')!).palette.length === 8,
      'swatches',
    )
    const { apply } = await load('services/selection')
    await create('Other', (g) => paint(g, 'white'))
    ensure(!tab().doc.marquee, 'isolated')
    apply(tab(), m, 'replace')
    ensure(same(mask(), m), 'reuse')
    return { latency, bytes }
  })
  console.log('DESIGN26', results)
  expect(results.bytes).toBeGreaterThan(100)
})
