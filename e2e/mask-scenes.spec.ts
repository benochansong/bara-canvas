import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Layer Mask · five scenes, alpha transfer, selection operations, guard rails and native PNG round trips', async ({
  page,
}) => {
  test.setTimeout(150000)
  await page.goto('/')
  const rows = await page.evaluate(async () => {
    const load = (k: string) => import('/src/' + k + '.ts'),
      { useWorkspace } = await load('stores/workspace'),
      w = useWorkspace.getState()
    const { getTab, record } = await load('services/selection'),
      tab = (): Tab => getTab(),
      { layer } = await load('services/layerMask'),
      l = () => layer(tab()),
      m = () => l().pasteMask
    const { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model'),
      { surface } = await load('engines/blend/renderer'),
      { render, output } = await load('engines/file/output'),
      reg = await load('engines/file/registry')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { begin, target } = await load('services/brush'),
      { point } = await load('engines/brush/input'),
      { modify } = await load('stores/drawing'),
      { choose, maskActive } = await load('stores/brush')
    const { addMask, fillMask, changeMask, moveMask, bake, loadMask } = await load('services/masks')
    const { at, build, combine } = await load('engines/selection/mask'),
      { shape } = await load('engines/selection/shapes'),
      { feather } = await load('engines/selection/filters')
    const { same } = await load('engines/lasso/raster'),
      { maskView } = await load('services/maskSession')
    const { transparency } = await load('services/selectedPixels')
    const check = (ok: unknown, k: string) => {
      if (!ok) throw Error(tab().doc.name + ' ' + k)
    }
    const sig = new AbortController().signal,
      size = { width: 512, height: 320 }
    const rgba = () => {
      const g = render(tab().doc),
        bytes: Uint8ClampedArray = g.getImageData(0, 0, 512, 320).data
      g.canvas.width = 0
      return bytes
    }
    const pixel = (x: number, y: number) => rgba().slice(4 * (y * 512 + x), 4 * (y * 512 + x) + 4)
    const alpha = (x = 256, y = 160) => pixel(x, y)[3]!
    const circle = shape(size, { x: 170, y: 74, width: 172, height: 172 }, true)
    const results: string[] = []
    const stroke = (hex: string, x: number, y: number, hardness = 100) => {
      w.selectTool('brush')
      choose('foreground', { hex, alpha: 100 })
      modify({ size: 52, opacity: 100, flow: 100, smoothing: 0, hardness })
      const source = l().resourceId,
        op = begin(tab())
      op.engine.path.add(point({ x: x + 0.5, y: y + 0.5 }))
      op.engine.path.finish()
      op.flush()
      check(op.commit() && l().resourceId === source, 'stroke ' + hex)
    }
    for (const name of [
      'A portrait',
      'B blend',
      'C icon',
      'D architecture',
      'E ring',
      'Transfer',
    ]) {
      const g = surface(512, 320)
      g.fillStyle = '#be7552'
      g.fillRect(0, 0, 512, 320)
      if (name === 'Transfer') {
        g.clearRect(0, 0, 128, 320)
        g.clearRect(128, 0, 300, 320)
        g.fillStyle = 'rgba(122,66,88,0.5)'
        g.fillRect(128, 0, 300, 320)
      } else if (name.startsWith('D')) {
        g.fillStyle = '#79acde'
        g.fillRect(0, 0, 512, 110)
        g.fillStyle = '#24426a'
        for (let j = 10; j < 512; j += 50) g.fillRect(j, 130, 22, 60)
      } else {
        g.fillStyle = '#efca83'
        g.beginPath()
        g.arc(256, 160, 86, 0, 2 * Math.PI)
        g.fill()
      }
      const id = resources.add(await createImageBitmap(g.canvas))
      const doc = createDocument({ ...size, name, background: 'transparent' }, id)
      if (name.startsWith('B') || name.startsWith('D')) {
        g.fillStyle = '#284e99'
        g.fillRect(0, 0, 512, 320)
        doc.layers.splice(1, 0, {
          ...doc.layers[1],
          id: crypto.randomUUID(),
          resourceId: resources.add(await createImageBitmap(g.canvas)),
          name: 'Blue',
        })
      }
      w.add(doc)
      const initial = rgba()
      if (name.startsWith('A')) {
        record(tab(), 'selNew', { active: circle })
        addMask(tab(), 'lmShowSelection')
        check(alpha() === 255 && alpha(5, 5) === 0, 'isolation')
        record(tab(), 'selClear', { active: undefined })
        stroke('#ffffff', 120, 160)
        check(alpha(120, 160) === 255, 'restore')
      } else if (name.startsWith('B')) {
        addMask(tab(), 'lmReveal')
        stroke('#000000', 256, 160, 0)
        check(pixel(256, 160)[2]! > pixel(278, 160)[2]!, 'soft lower image')
        changeMask(tab(), 'invert')
        const inverted = rgba()
        w.history('undo')
        w.history('redo')
        check(
          rgba().every((v, i) => v === inverted[i]),
          'history',
        )
      } else if (name.startsWith('C')) {
        record(tab(), 'selNew', { active: circle })
        addMask(tab(), 'lmShowSelection')
        const ref = rgba()
        await bake(tab())
        check(
          !m() && alpha(0, 0) === 0 && alpha() === 255 && rgba().every((v, i) => v === ref[i]),
          'baked icon',
        )
        w.history('undo')
        check(m() && maskActive(tab()), 'undo bake')
        w.history('redo')
      } else if (name.startsWith('D')) {
        record(tab(), 'selNew', { active: shape(size, { x: 0, y: 0, width: 512, height: 110 }) })
        addMask(tab(), 'lmHideSelection')
        record(tab(), 'selClear', { active: undefined })
        stroke('#808080', 125, 111)
        check(pixel(15, 12)[2] === 153, 'new sky')
        changeMask(tab(), 'toggle')
        check(
          rgba().every((v, i) => v === initial[i]),
          'disabled',
        )
        changeMask(tab(), 'toggle')
      } else if (name.startsWith('E')) {
        const ring = feather(
          combine(
            circle,
            shape(size, { x: 186, y: 90, width: 140, height: 140 }, true),
            'subtract',
          ),
          2,
        )
        record(tab(), 'selNew', { active: ring })
        addMask(tab(), 'lmShowSelection')
        const bytes = rgba()
        for (const bg of [0, 255]) {
          const c = surface(512, 320)
          c.fillStyle = bg ? 'white' : 'black'
          c.fillRect(0, 0, 512, 320)
          c.drawImage(render(tab().doc).canvas, 0, 0)
          const row = c.getImageData(0, 160, 512, 1).data
          for (let x = 0; x < 512; x++) {
            const i = (160 * 512 + x) * 4,
              a = bytes[i + 3]! / 255
            check(Math.abs(row[x * 4]! - Math.round(initial[i]! * a + bg * (1 - a))) <= 1, 'fringe')
          }
        }
      } else {
        transparency(tab(), l().id, false, true)
        check(at(tab().doc.marquee!.active, 256, 160) === 128 && !m(), 'load source')
        await bake(tab(), true)
        check(
          m() &&
            l().resourceId !== id &&
            tab().doc.layers.some((v) => v.resourceId === id && !v.visible),
          'original backup',
        )
        check(
          rgba().every((v, i) => v === initial[i]),
          'double alpha',
        )
        w.history('undo')
        check(!m() && l().resourceId === id, 'transfer undo')
        w.history('redo')
        record(tab(), 'selClear', { active: undefined })
        await fillMask(tab(), 255)
        check(alpha() === 255 && alpha(6, 5) === 0, 'restore recoverable only')
        await fillMask(tab(), 128)
      }

      if (m()) maskView('overlay')
      const ref = rgba(),
        file = await serialize(tab().doc, tab().view, sig),
        restored = await deserialize(file.file, sig)
      const data = render(restored.doc).getImageData(0, 0, 512, 320).data
      check(
        ref.every((v, i) => v === data[i]),
        'archive RGBA',
      )
      if (m()) {
        const back = layer({ ...tab(), doc: restored.doc }).pasteMask
        check(
          back.id === m().id &&
            same(m().pixels, back.pixels) &&
            back.linked === m().linked &&
            back.inverted === m().inverted,
          'archive mask',
        )
      }
      releaseDoc(restored.doc)
      const out = await output(tab().doc, reg.defaults('png', 72), sig),
        bitmap = await createImageBitmap(out.blob)
      g.clearRect(0, 0, 512, 320)
      g.drawImage(bitmap, 0, 0)
      bitmap.close()
      const png = g.getImageData(0, 0, 512, 320).data
      check(
        ref.every((v, i) => v === png[i]),
        'PNG RGBA',
      )
      results.push(name)
      w.close(tab().doc.id)
    }
    w.add(createDocument({ ...size, name: 'Guards', background: 'transparent' }))
    w.perform({ kind: 'newLayer' })
    w.perform({ kind: 'lock', key: 'locked', value: true })
    addMask(tab(), 'lmReveal')
    changeMask(tab(), 'invert')
    check(!m(), 'locked')
    w.perform({ kind: 'lock', key: 'locked', value: false })
    w.perform({ kind: 'lock', key: 'alphaLock', value: true })
    addMask(tab(), 'lmHide')
    check(maskActive(tab()), 'Alpha Lock')
    const first = m()
    addMask(tab(), 'lmReveal')
    check(first === m(), 'duplicate rejected')
    record(tab(), 'selNew', { active: circle })
    await fillMask(tab(), 255)
    check(same(m().pixels, circle), 'selection fill')
    const source = l()
    w.perform({ kind: 'attributes', values: { visible: false } })
    changeMask(tab(), 'invert')
    check(m() === source.pasteMask, 'hidden')
    w.history('undo')
    w.perform({ kind: 'duplicateLayer' })
    target(tab(), true)
    await fillMask(tab(), 128, true)
    check(
      m().id !== source.pasteMask.id &&
        m().pixels.peak === 128 &&
        same(source.pasteMask.pixels, circle),
      'copy isolation',
    )
    const sel = build(size, 255)
    record(tab(), 'selNew', { active: sel })
    await loadMask(tab(), 'intersect')
    check(at(tab().doc.marquee!.active, 0, 0) === 128, 'intersect')
    changeMask(tab(), 'link')
    moveMask(tab(), 18, 0)
    await loadMask(tab())
    check(
      at(tab().doc.marquee!.active, 0, 0) === 0 && at(tab().doc.marquee!.active, 18, 0) === 128,
      'offset selection',
    )
    const op = begin(tab())
    op.engine.path.add(point({ x: 60, y: 40 }))
    op.flush()
    w.history('undo')
    check(!op.commit(), 'undo cancels')
    changeMask(tab(), 'delete')
    const file = await serialize(tab().doc, tab().view, sig),
      again = await deserialize(file.file, sig)
    check(!layer({ ...tab(), doc: again.doc }).pasteMask, 'immediate save after deletion')
    releaseDoc(again.doc)
    w.close(tab().doc.id)
    const { applyMatrix, hits } = await load('engines/transform/selection')
    const { translate } = await load('engines/transform/matrix'),
      { canvasSize } = await load('engines/image/geometry')
    const { publish } = await load('services/smart')
    const sky = surface(512, 320)
    sky.fillStyle = '#3178ce'
    sky.fillRect(0, 0, 512, 320)
    w.add(
      createDocument(
        { ...size, name: 'Groups', background: 'transparent' },
        resources.add(await createImageBitmap(sky.canvas)),
      ),
    )
    w.perform({ kind: 'groupLayers' })
    check(l().type === 'group', 'group')
    record(tab(), 'selNew', { active: circle })
    addMask(tab(), 'lmShowSelection')
    check(
      alpha() === 255 &&
        alpha(14, 14) === 0 &&
        !hits(tab().doc.layers, { x: 14, y: 14 }, 1, false, () => 255).length,
      'masked hit',
    )
    const move = () => publish(tab(), 'moveLayer', applyMatrix(tab(), translate(40, 0)).doc)
    move()
    check(alpha(182) === 0 && alpha(365) === 255, 'group linked')
    w.history('undo')
    check(alpha(182) === 255, 'group undo')
    changeMask(tab(), 'link')
    move()
    check(alpha(182) === 255 && alpha(365) === 0, 'unlinked group')
    const enlarged = canvasSize(tab().doc, { width: 552, height: 360 }, 4)
    check(
      render(enlarged).getImageData(182, 180, 1, 1).data[3] === 0 &&
        render(enlarged).getImageData(198, 180, 1, 1).data[3] === 255,
      'canvas offset',
    )
    const { copy } = await load('services/clipboard')
    const protectedCut = await copy(tab(), 'clipCut', false).then(
      () => false,
      (e: Error) => e.message === 'selProtect',
    )
    check(protectedCut, 'cut guard')
    const pending = begin(tab())
    pending.engine.path.add(point({ x: 230, y: 180 }))
    pending.flush()
    w.perform({ kind: 'newLayer' })
    check(!pending.commit(), 'layer change cancels')
    w.close(tab().doc.id)
    return results
  })
  expect(rows).toHaveLength(6)
})
