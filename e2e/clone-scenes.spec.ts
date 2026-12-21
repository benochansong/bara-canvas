import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Clone scenes · overlap, retouch, windows, texture, masks, pixel art, custom tips and document isolation', async ({
  page,
}) => {
  test.setTimeout(150000)
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState()
    const { getTab, apply } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model')
    const { surface } = await load('engines/blend/renderer'),
      { render, output } = await load('engines/file/output')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const reg = await load('engines/file/registry')
    const { begin } = await load('services/brush'),
      { prepare } = await load('services/clone'),
      cl = await load('stores/clone')
    const { capture } = await load('engines/clone/source')
    const { point } = await load('engines/brush/input'),
      { modify, switchTool } = await load('stores/drawing')
    const { layer } = await load('services/layerMask')
    const sig = new AbortController().signal,
      results: string[] = []
    function check(ok: unknown, label: string) {
      if (!ok) throw Error(label)
    }
    async function open(name: string, width = 512, height = 256) {
      const g = surface(width, height) as CanvasRenderingContext2D
      if (name === 'brick') {
        for (let x = 0; x < width; x++) {
          g.fillStyle = 'rgb(' + (x % 239) + ',90,56)'
          g.fillRect(x, 0, 1, height)
        }
      } else if (name === 'landscape' || name === 'portrait') {
        g.fillStyle = name === 'portrait' ? '#d2a688' : '#5e964d'
        g.fillRect(0, 0, width, height)
        g.fillStyle = '#933826'
        g.fillRect(300, 120, 7, 7)
      } else {
        g.fillStyle = '#1460ee'
        g.fillRect(0, 0, 100, 100)
        g.fillStyle = '#fc8914'
        g.fillRect(60, 0, 20, 100)
      }
      const id = resources.add(await createImageBitmap(g.canvas))
      w.add(createDocument({ name, width, height, background: 'transparent' }, id))
      w.selectTool('stamp')
      cl.reset()
      modify({ size: 30, hardness: 100, smoothing: 0, spacing: 15 })
      return tab()
    }
    function pick(x: number, y: number) {
      cl.define(tab(), { x: x + 0.5, y: y + 0.5 })
    }
    const pixel = (x: number, y: number): string =>
      render(tab().doc).getImageData(x, y, 1, 1).data.join()
    const bytes = (t = tab()): Uint8ClampedArray =>
      render(t.doc).getImageData(0, 0, t.doc.width, t.doc.height).data
    function draw(x: number, y: number, len = 0, pressure = 1, cancel = false, changed = true) {
      const t = tab(),
        p = point({ x: x + 0.5, y: y + 0.5 }),
        c = prepare(t, p),
        s = begin(t, false, p, undefined, c)
      for (let j = 0; j <= (len ? 48 : 0); j++) {
        s.engine.path.add({
          ...p,
          pointerType: 'pen',
          raw: pressure,
          pressure,
          tiltX: 32,
          twist: 45,
          x: p.x + (len * j) / 48,
          time: j * 10,
        })
        if (j === 20) s.flush(4, true)
      }
      s.engine.path.finish()
      s.flush(Infinity, true)
      if (cancel) {
        s.cancel()
        check(tab().doc === t.doc && tab().past.length === t.past.length, 'cancel')
        return
      }
      check(s.commit() === changed, 'commit ' + t.doc.name + ' ' + x)
      check(tab().past.length === t.past.length + Number(changed), 'history')
      check(!c.snapshot.bytes, 'dispose')
      return s.engine.path.last
    }
    async function verify() {
      const t = tab(),
        ref = bytes(t),
        file = await serialize(t.doc, t.view, sig),
        fresh = await deserialize(file.file, sig)
      const data = bytes({ ...t, doc: fresh.doc }),
        png = await output(t.doc, reg.defaults('png', 72), sig),
        bmp = await createImageBitmap(png.blob)
      const g = surface(t.doc.width, t.doc.height)
      g.drawImage(bmp, 0, 0)
      bmp.close()
      const exported = g.getImageData(0, 0, t.doc.width, t.doc.height).data
      check(
        ref.every((v, i) => v === data[i] && v === exported[i]),
        'RGBA ' + t.doc.name,
      )
      releaseDoc(fresh.doc)
      results.push(t.doc.name)
      w.close(t.doc.id)
    }
    await open('brick', 768)
    const before = bytes()
    pick(100, 80)
    draw(145, 80, 512)
    const bytesForBrick = bytes()
    for (let x = 145; x <= 655; x++) {
      const i = 4 * (80 * 768 + x)
      check(bytesForBrick[i] === before[i - 180], 'overlap ' + x)
    }
    const after = bytes()
    w.history('undo')
    const undo = bytes()
    check(
      before.every((v, i) => v === undo[i]),
      'undo',
    )
    w.history('redo')
    const redo = bytes()
    check(
      after.every((v, i) => v === redo[i]),
      'redo',
    )
    await verify()
    await open('landscape')
    const original = layer(tab()).resourceId
    cl.setup('clRetouch')
    pick(50, 30)
    modify({ hardness: 38 })
    draw(303, 123, 0, 1, true)
    check(!cl.current().anchor && tab().doc.layers.length === 2, 'no residual layer or anchor')
    draw(303, 123)
    check(
      pixel(303, 123) === '94,150,77,255' && tab().doc.layers[1]!.resourceId === original,
      'grass',
    )
    pick(303, 123)
    draw(318, 130)
    check(tab().doc.layers.length === 3, 'retouch reuse')
    w.perform({ kind: 'attributes', values: { visible: false } })
    check(pixel(303, 123) === '147,56,38,255', 'before')
    w.history('undo')
    await verify()
    await open('portrait')
    cl.setup('clRetouch')
    pick(32, 40)
    modify({ hardness: 0, opacity: 25 })
    draw(303, 123)
    check(!['147,56,38,255', '210,166,136,255'].includes(pixel(303, 123)), 'soft correction')
    await verify()
    await open('windows')
    cl.editSlot({ aligned: false })
    pick(55, 30)
    draw(150, 40)
    draw(225, 40)
    check(pixel(160, 40) === pixel(235, 40) && pixel(160, 40) === '252,137,20,255', 'repeat')
    cl.editSlot({ sx: 200, sy: 200, rotation: 90, flipX: true })
    modify({ size: 72 })
    draw(315, 100)
    check(pixel(315, 80) === '252,137,20,255', 'rotated flip')
    await verify()
    await open('pixel', 64, 64)
    w.zoom(16)
    cl.change({ quality: 'clNearest' })
    modify({ size: 1 })
    pick(62, 33)
    draw(30, 25)
    check(pixel(30, 25) === '252,137,20,255' && pixel(31, 25) === '20,96,238,255', 'one pixel')
    await verify()

    await open('mask')
    const maskLayer = layer(tab()).resourceId
    w.selectTool('brush')
    switchTool('eraser')
    modify({ target: 'drCreate', size: 24, hardness: 100, opacity: 100, flow: 100 })
    const eraser = begin(tab())
    eraser.engine.path.add(point({ x: 15.5, y: 15.5 }))
    eraser.engine.path.finish()
    eraser.flush()
    check(eraser.commit(), 'create mask')
    w.selectTool('stamp')
    cl.change({ transfer: 'clMask' })
    pick(15, 15)
    draw(40, 50)
    check(pixel(40, 50) === '0,0,0,0' && layer(tab()).resourceId === maskLayer, 'mask RGB')
    cl.change({ transfer: 'clLuma' })
    pick(35, 20)
    draw(64, 72)
    const alpha = Number(pixel(64, 72).split(',')[3])
    check(alpha > 60 && alpha < 105 && layer(tab()).resourceId === maskLayer, 'luma ' + alpha)
    await verify()
    const source = await open('wood')
    for (let i = 0; i < 5; i++) {
      cl.select(i)
      pick(25 + 10 * i, 40)
      cl.editSlot({ rotation: 10 * i, flipX: i % 2 === 1 })
    }
    cl.select(0)
    const doc = source.doc,
      ref = bytes(),
      blue = '20,96,238,255'
    const { blank, asAsset } = await load('engines/library/definition'),
      lib = await load('stores/library')
    await lib.initialize()
    const b = blank('Scarlet tip'),
      tip = surface(16, 16)
    tip.fillStyle = 'red'
    tip.fillRect(0, 0, 16, 16)
    Object.assign(b.material, { shape: 'custom', preserve: true })
    Object.assign(b.material.dual, { on: true, shape: 'round', ratio: 100 })
    b.settings.size = 42
    b.type = 'color'
    check(await lib.saveBrush(b, { tip: asAsset(tip.getImageData(0, 0, 16, 16)) }, true), 'tip')
    check(w.tool !== undefined, 'tool')
    const dest = createDocument({
      name: 'texture',
      width: 448,
      height: 192,
      background: 'transparent',
      resolution: 300,
    })
    w.add(dest)
    w.zoom(0.5)
    w.selectTool('stamp')
    cl.setup('clNew')
    draw(126, 88)
    check(pixel(126, 88) === blue, 'clone pigment not stamp RGB')
    cl.select(3)
    draw(195, 80)
    check(tab().doc.layers.length === 2, 'single new layer')
    const unchanged = bytes(source)
    check(
      ref.every((v, i) => v === unchanged[i]),
      'source remains',
    )
    w.activate(doc.id)
    check(tab().past.length === source.past.length, 'source history')
    w.activate(dest.id)
    const cloned = bytes()
    w.close(doc.id)
    check(!cl.sourceOf(cl.current()), 'source invalidated')
    w.history('undo')
    w.history('redo')
    const restored = bytes()
    check(
      cloned.every((v, i) => v === restored[i]),
      'redo after close',
    )
    await verify()
    await open('selection and tablet')
    const { raster } = await load('engines/lasso/raster')
    const selection = raster(
      tab().doc,
      [
        [200, 30],
        [400, 30],
        [400, 190],
        [200, 190],
      ].map(([x, y]) => ({ x, y, k: 'line' })),
      { aa: true, rule: 'evenodd', radius: 0 },
    )
    apply(tab(), selection)
    pick(32, 32)
    cl.editSlot({ aligned: false })
    const { configure, current, applyPen } = await load('stores/dynamics')
    applyPen('basicPen')
    const controls = current().tools.brush.controls
    configure({
      controls: {
        ...controls,
        size: { ...controls.size, enabled: true, source: 'pressure', min: 10 },
        opacity: { ...controls.opacity, enabled: true, source: 'pressure', min: 0 },
      },
    })
    modify({ size: 60, hardness: 100 })
    const weak = draw(202, 80, 0, 0.2),
      strong = draw(320, 80)
    check(
      weak.size < strong.size &&
        pixel(194, 80) === '0,0,0,0' &&
        pixel(320, 80) === blue &&
        tab().doc.marquee?.active?.sum === selection.sum,
      'pressure & boundary',
    )
    w.perform({ kind: 'lock', key: 'alphaLock', value: true })
    draw(352, 144, 0, 1, false, false)
    check(pixel(352, 144) === '0,0,0,0', 'lock')
    await verify()
    await open('scope')
    const id = tab().doc.activeLayerId
    w.perform({ kind: 'newLayer' })
    const middle = tab().doc.activeLayerId
    w.perform({ kind: 'newLayer' })
    w.selectTool('brush')
    switchTool('brush')
    ;(await load('stores/brush')).choose('foreground', { hex: '#dd3355', alpha: 100 })
    modify({ size: 48, hardness: 100, flow: 100, opacity: 100 })
    const paint = begin(tab())
    paint.engine.path.add(point({ x: 30.5, y: 30.5 }))
    paint.engine.path.finish()
    paint.flush()
    check(paint.commit(), 'paint')
    function sample(scope: string, id: string) {
      const s = capture(tab().doc, id, scope, 'clImage'),
        rgb = [0, 0, 0]
      const a = s.sample('clLinear')(30.5, 30.5, rgb)
      return [...rgb.map((v) => Math.round(255 * v)), Math.round(255 * a)].join()
    }
    check(
      sample('clCurrent', middle) === '0,0,0,0' &&
        sample('clBelow', middle) === blue &&
        sample('clAll', middle) === '221,51,85,255',
      'scopes ' + sample('clAll', middle),
    )
    w.perform({ kind: 'attributes', values: { visible: false } })
    check(sample('clAll', middle) === blue && sample('clCurrent', id) === blue, 'hidden')
    await verify()
    return results
  })
  expect(result).toHaveLength(9)
})
