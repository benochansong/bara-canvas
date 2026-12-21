import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Healing scenes · selection, pen, masks, layer reuse, manual sampling, project and export', async ({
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
      { beginHealing } = await load('services/healing'),
      cl = await load('stores/clone')
    const { configure, heal } = await load('stores/healing')
    const { defaults, preset } = await load('engines/healing/model')
    const { point } = await load('engines/brush/input'),
      { modify, switchTool } = await load('stores/drawing')
    const { layer } = await load('services/layerMask')
    const sig = new AbortController().signal,
      results: string[] = []
    function check(ok: unknown, label: string) {
      if (!ok) throw Error(label)
    }

    async function open(name: string, alpha = 1) {
      const width = 512,
        height = 256,
        g = surface(width, height) as CanvasRenderingContext2D
      g.globalAlpha = alpha
      g.fillStyle = '#ce996b'
      g.fillRect(0, 0, width, height)
      g.clearRect(0, 0, 80, 256)
      g.fillStyle = '#152537'
      g.fillRect(160, 124, 4, 4)
      g.fillRect(254, 124, 4, 4)
      if (name === 'scratch') g.fillRect(256, 40, 1, 139)
      if (name === 'source') {
        g.fillStyle = '#fbddc2'
        g.fillRect(125, 32, 110, 170)
      }
      const id = resources.add(await createImageBitmap(g.canvas))
      w.add(createDocument({ name, width, height, background: 'transparent' }, id))
      w.selectTool('spotHealing')
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      configure({ ...defaults(), threshold: 0 })
      modify({ size: 23, hardness: 100, smoothing: 0, opacity: 100, flow: 100 })
      return tab()
    }
    function draw(x = 256, y = 126, pressure = 1, dy = 0) {
      const p = point({ x: x + 0.5, y: y + 0.5 }),
        s = beginHealing(tab(), p)
      for (let i = 0; i <= (dy ? 32 : 0); i++)
        s.engine.path.add({
          ...p,
          pointerType: 'pen',
          pressure,
          raw: pressure,
          time: i * 20,
          y: p.y + (i * dy) / 32,
        })
      s.engine.path.finish()
      s.flush()
      return s
    }
    const pixel = (x: number, y: number): string =>
      render(tab().doc).getImageData(x, y, 1, 1).data.join()
    const bytes = (t = tab()): Uint8ClampedArray =>
      render(t.doc).getImageData(0, 0, t.doc.width, t.doc.height).data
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

    const original = await open('skin')
    configure({ ...preset('hlSkin'), output: 'hlRetouch' })
    const color = pixel(300, 126)
    const first = draw()
    await first.finish()
    check(pixel(256, 126) === color && tab().doc.layers.length === 3, 'retouch ' + heal().message)
    const hidden = bytes(original)
    check(hidden[4 * (126 * 512 + 256)] === 21, 'original changed')
    await draw(162).finish()
    check(pixel(162, 126) === color && tab().doc.layers.length === 3, 'reuse')
    const repaired = bytes()
    w.history('undo')
    w.history('undo')
    check(tab().doc.layers.length === 2 && pixel(256, 126) !== color, 'undo creation')
    w.history('redo')
    w.history('redo')
    const after = bytes()
    check(
      repaired.every((v, i) => v === after[i]),
      'redo',
    )
    const jpeg = await output(tab().doc, reg.defaults('jpeg', 72), sig)
    check(jpeg.blob.size > 512, 'jpeg')
    await verify()
    await open('scratch')
    configure(preset('hlScratch'))
    modify({ size: 9 })
    await draw(256, 40, 1, 138).finish()
    check(
      pixel(256, 99) === color && tab().past.length === 1,
      'scratch ' + pixel(256, 99) + ' ' + heal().message,
    )
    await verify()
    await open('dust')
    configure({ ...preset('hlDust'), dust: 6 })
    await draw().finish()
    check(pixel(256, 126) === color, 'dust')
    await verify()
    await open('selection')
    const { build } = await load('engines/selection/mask')
    apply(tab(), build(tab().doc, 128))
    await draw().finish()
    const v = Number(pixel(256, 126).split(',')[0])
    check(v >= 113 && v <= 115, 'selection ' + v)
    await verify()
    await open('tablet')
    const { applyPen } = await load('stores/dynamics')
    applyPen('basicPen')
    configure({ pressure: true })
    modify({ size: 30, pressure: true, hardness: 100 })
    const weak = draw(256, 126, 0.28)
    const small = weak.engine.path.last.size
    await weak.finish()
    const soft = Number(pixel(256, 126).split(',')[0])
    const strong = draw(162)
    check(small < strong.engine.path.last.size, 'size pressure')
    await strong.finish()
    check(soft > 21 && soft < Number(pixel(162, 126).split(',')[0]), 'strength pressure ' + soft)
    await verify()
    await open('mask')
    w.selectTool('brush')
    switchTool('eraser')
    modify({ target: 'drCreate', size: 24, hardness: 100, opacity: 100, flow: 100 })
    const eraser = begin(tab())
    eraser.engine.path.add(point({ x: 135, y: 135 }))
    eraser.engine.path.finish()
    eraser.flush()
    check(eraser.commit(), 'create mask')
    const m = layer(tab()).pasteMask
    w.selectTool('spotHealing')
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    await draw().finish()
    check(
      layer(tab()).pasteMask === m && pixel(135, 135) === '0,0,0,0' && pixel(256, 126) === color,
      'mask',
    )
    await verify()
    await open('alpha', 0.6)
    const alpha = pixel(256, 126).split(',')[3],
      priorAlpha = bytes()
    await draw().finish()
    const repairedAlpha = bytes()
    check(
      priorAlpha.every((v, i) => i % 4 !== 3 || v === repairedAlpha[i]) &&
        pixel(256, 126).split(',')[3] === alpha,
      'alpha',
    )
    check(
      [0, 1, 2].every(
        (k) =>
          Math.abs(
            repairedAlpha[4 * (126 * 512 + 256) + k]! - priorAlpha[4 * (126 * 512 + 325) + k]!,
          ) <= 2,
      ),
      'straight RGB after alpha conversion ' + pixel(256, 126),
    )
    await verify()
    const src = await open('source')
    w.selectTool('healing')
    cl.define(tab(), { x: 178.5, y: 88.5 })
    cl.editSlot({ rotation: 20, flipX: true, sx: 125, sy: 120 })
    await open('manual')
    w.selectTool('healing')
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    configure({ output: 'hlNew', method: 'hlFrequency', light: 100, color: 100 })
    await draw().finish()
    check(
      pixel(256, 126) === color && tab().doc.layers.length === 3,
      'manual adaptation ' + pixel(256, 126) + ' ' + heal().message,
    )
    cl.editSlot({ aligned: false })
    await draw(162).finish()
    check(pixel(162, 126) === color && tab().doc.layers.length === 3, 'new layer reuse')
    w.close(src.doc.id)
    w.history('undo')
    w.history('redo')
    check(pixel(162, 126) === color, 'redo without source')
    await verify()
    const stale = await open('cancel')
    const s = draw()
    const pending = s.finish()
    w.perform({ kind: 'newLayer' })
    await pending
    check(s.ended && !heal().preview && tab().past.length === stale.past.length + 1, 'stale')
    w.history('undo')
    configure({ radius: 'hlCustom', distance: 5 })
    const before = tab()
    await draw().finish()
    check(heal().message === 'hlNone' && tab().doc === before.doc, 'invalid')
    w.close(tab().doc.id)
    return results
  })
  expect(result).toHaveLength(8)
})
