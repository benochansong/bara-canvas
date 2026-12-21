import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Library painting, architecture, game effects, custom stamp, tile repeat and history', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.goto('/')
  const scenes = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const a = (await load('stores/workspace')).useWorkspace.getState(),
      { getTab } = await load('services/selection'),
      tab = (): Tab => getTab()
    const lib = await load('stores/library')
    await lib.initialize()
    const { resources } = await load('services/resources'),
      { begin } = await load('services/brush'),
      { point } = await load('engines/brush/input')
    const { choose } = await load('stores/brush'),
      { modify } = await load('stores/drawing'),
      { createDocument } = await load('core/document/model')
    const { render, output } = await load('engines/file/output'),
      reg = await load('engines/file/registry')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { surface } = await load('engines/blend/renderer'),
      sig = new AbortController().signal
    const w = 320,
      h = 240
    const results: string[] = []
    async function open(name: string) {
      const ctx = surface(w, h)
      ctx.strokeStyle = '#6993af'
      ctx.fillStyle = '#9bb9cc'
      if (name === 'character') {
        ctx.beginPath()
        ctx.arc(155, 95, 50, 0, 2 * Math.PI)
        ctx.fill()
        ctx.fillRect(105, 147, 100, 64)
      }
      if (name === 'architecture') {
        ctx.strokeRect(60, 18, 200, 190)
        for (let i = 0; i < 4; i++) ctx.strokeRect(76 + i * 44, 36, 30, 61)
      }
      const blob = await new Promise<Blob>((resolve) =>
        ctx.canvas.toBlob((v: Blob | null) => resolve(v!)),
      )
      const id = resources.add(await createImageBitmap(blob))
      a.add(createDocument({ name, width: w, height: h, background: 'transparent' }, id))
      a.perform({ kind: 'newLayer' })
      choose('foreground', { hex: '#162235', alpha: 100 })
    }
    function check(value: unknown, label: string) {
      if (!value) throw Error(label)
    }
    const alpha = (x: number, y: number) => render(tab().doc).getImageData(x, y, 1, 1).data[3]!
    function draw(x: number, y: number, force: number, len = 0, curve = 0, mouse = false, dt = 8) {
      const n = tab().past.length,
        s = begin(tab())
      for (let j = 0; j <= (len ? 40 : 0); j++) {
        const t = j / 40,
          p = point({ x: x + len * t + 0.5, y: y + curve * Math.sin(t * Math.PI * 2) + 0.5 })
        s.engine.path.add({
          ...p,
          pointerType: mouse ? 'mouse' : 'pen',
          raw: force,
          pressure: force,
          time: j * dt,
          tiltX: Math.round(t * 60),
          twist: (350 + j) % 360,
        })
        if (j === 15) s.flush(5, true)
      }
      s.engine.path.finish()
      s.flush()
      check(s.commit() && tab().past.length === n + 1, 'history ' + x + ',' + y)
      return s.engine.path.last
    }
    async function verify() {
      const t = tab(),
        data = (g: CanvasRenderingContext2D) => g.getImageData(0, 0, w, h).data,
        src = data(render(t.doc))
      const file = await serialize(t.doc, t.view, sig),
        fresh = await deserialize(file.file, sig)
      const png = await output(t.doc, reg.defaults('png', 72), sig),
        bmp = await createImageBitmap(png.blob),
        g = surface(w, h)
      g.drawImage(bmp, 0, 0)
      bmp.close()
      const encoded = data(g),
        restored = data(render(fresh.doc))
      check(
        src.some((v, i) => i % 4 === 3 && v > 0) && src.some((v, i) => i % 4 === 3 && v === 0),
        'transparency',
      )
      check(
        src.every((v, i) => v === restored[i] && v === encoded[i]),
        'RGBA ' + t.doc.name,
      )
      releaseDoc(fresh.doc)
      results.push(t.doc.name)
      a.close(t.doc.id)
    }

    const { blank, asAsset } = await load('engines/library/definition')
    const byName = async (name: string) => {
      const b = lib.library().data.items.find((b: { name: string }) => b.name === name)
      check(b, name)
      await lib.activate(b, false)
      check(lib.style()?.brush.name === name, 'activate ' + name)
    }
    await open('effects')
    choose('foreground', { hex: '#a91bdf', alpha: 100 })
    choose('background', { hex: '#0ad9d3', alpha: 100 })
    await byName('Star Scatter')
    draw(50, 65, 1, 210, 14)
    await byName('Spark Particles')
    draw(40, 130, 1, 215, 29)
    const before: Uint8ClampedArray = render(tab().doc).getImageData(0, 0, w, h).data
    a.history('undo')
    const undone = render(tab().doc).getImageData(0, 0, w, h).data
    check(
      before.some((v, i) => undone[i] !== v),
      'undo',
    )
    a.history('redo')
    const after = render(tab().doc).getImageData(0, 0, w, h).data
    check(
      before.every((v, i) => after[i] === v),
      'redo',
    )
    await verify()
    await open('architecture')
    const parent = tab().doc.layers.map((l) => l.resourceId)
    choose('foreground', { hex: '#4eac31', alpha: 100 })
    for (const [name, y] of [
      ['Grass', 217],
      ['Tree Foliage', 126],
      ['Cloud', 57],
    ] as const) {
      await byName(name)
      if (name === 'Cloud') choose('foreground', { hex: '#a1c2df', alpha: 100 })
      draw(50, y, 1, 214, 10)
    }
    check(
      parent.some((id, i) => id && tab().doc.layers[i]!.resourceId === id),
      'background preserved',
    )
    await verify()
    await open('illustration')
    for (const [name, y] of [
      ['Ink Pen', 26],
      ['Pressure Pen', 70],
      ['Fine Paper', 120],
      ['Charcoal Grain', 172],
    ] as const) {
      await byName(name)
      draw(60, y, 0.85, 200, 12)
    }
    const copy = lib.draft()
    check(
      await lib.saveBrush(
        { ...copy.brush, builtIn: false, name: 'Chalk', id: 'chalk' },
        copy.assets,
      ),
      'save chalk',
    )
    await verify()
    await open('color stamp')
    const g = surface(64, 64)
    g.fillStyle = '#e0102b'
    g.fillRect(0, 0, 32, 64)
    g.fillStyle = '#31ac44'
    g.fillRect(32, 0, 32, 64)
    const source = asAsset(g.getImageData(0, 0, 64, 64))
    const b = blank('Color')
    Object.assign(b.material, { shape: 'custom', preserve: true, single: true })
    b.settings.size = 64
    b.type = 'color'
    check(await lib.saveBrush(b, { tip: source }, true), 'save color')
    draw(60, 80, 1, 160)
    const sample = (x: number, y: number) =>
      Array.from(render(tab().doc).getImageData(x, y, 1, 1).data).join()
    check(
      sample(49, 80) === '224,16,43,255' && sample(69, 80) === '49,172,68,255' && !alpha(110, 80),
      'stamp color',
    )
    modify({ size: 44, angle: 72 })
    draw(220, 90, 1)
    a.perform({ kind: 'lock', key: 'alphaLock', value: true })
    modify({ size: 96, angle: 180 })
    draw(60, 80, 1)
    check(!alpha(18, 80), 'alpha lock')
    a.perform({ kind: 'lock', key: 'alphaLock', value: false })
    choose('foreground', { hex: '#000000', alpha: 100 })
    const drawing = await load('stores/drawing')
    drawing.switchTool('eraser')
    modify({ target: 'drCreate', size: 5 })
    draw(219, 89, 1)
    drawing.switchTool('brush')
    ;(await load('services/brush')).target(tab(), true)
    check(lib.style()?.brush.name === 'Color', 'custom mask target')
    draw(60, 80, 1)
    check(!alpha(60, 80), 'mask')
    a.history('undo')
    check(alpha(60, 80) === 255, 'mask undo')
    const { remove } = await load('engines/library/catalog')
    check(
      (await lib.persist(remove(lib.library().data, [b.id]))) && alpha(60, 80),
      'delete keeps pixels',
    )
    await verify()
    await open('pattern')
    const pattern = blank('Repeat')
    Object.assign(pattern.material.pattern, { on: true, kind: 'custom' })
    pattern.settings.size = 116
    check(await lib.saveBrush(pattern, { pattern: source }, true), 'save pattern')
    const { apply } = await load('services/selection'),
      { raster } = await load('engines/lasso/raster')
    apply(
      tab(),
      raster(
        tab().doc,
        [
          [48, 50],
          [270, 50],
          [270, 190],
          [48, 190],
        ].map(([x, y]) => ({ x, y, k: 'line' })),
        { aa: true, rule: 'evenodd', radius: 0 },
      ),
    )
    draw(40, 100, 1, 240)
    check(!alpha(43, 100) && !alpha(271, 100), 'selection')
    for (let i = 64; i < 128; i++)
      check(alpha(i, 100) === 255 && sample(i, 100) === sample(i + 64, 100), 'repeat ' + i)
    await verify()
    return results
  })
  expect(scenes).toHaveLength(5)
})
