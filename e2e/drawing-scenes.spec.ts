import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Mask } from '../src/engines/selection/mask'
test('Drawing · seven synthetic design and mask round trips', async ({ page }) => {
  test.setTimeout(300000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const data = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { useWorkspace: w } = await load('stores/workspace'),
      a = w.getState()
    const { getTab, apply } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { createDocument } = await load('core/document/model'),
      { resources } = await load('services/resources')
    const { surface } = await load('engines/blend/renderer')
    const { render, output } = await load('engines/file/output'),
      reg = await load('engines/file/registry')
    const { layer } = await load('services/layerMask')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { point } = await load('engines/brush/path'),
      { begin, reason } = await load('services/brush'),
      { magic } = await load('services/magicEraser')
    const { choose } = await load('stores/brush'),
      { switchTool, modify, select, profile } = await load('stores/drawing')
    const { build } = await load('engines/selection/mask')
    const sig = new AbortController().signal
    const check = (ok: unknown, what: string) => {
      if (!ok) throw Error(what)
    }
    const draw = (x: number, y: number, end = x, last = y, region?: Mask, changed = true) => {
      const s = begin(tab(), false, { x, y }, region)
      s.engine.path.add(point({ x, y }))
      s.engine.path.add(point({ x: end, y: last }))
      s.engine.path.finish()
      s.flush()
      check(s.commit() === changed, 'commit ' + tab().doc.name + ' ' + x + ',' + y)
    }
    const read = (x: number, y: number): number[] =>
      Array.from(render(tab().doc).getImageData(x, y, 1, 1).data)
    const create = async (
      name: string,
      width: number,
      height: number,
      paint?: (g: CanvasRenderingContext2D) => void,
    ) => {
      const g = surface(width, height)
      paint?.(g)
      const id = paint ? resources.add(await createImageBitmap(g.canvas)) : undefined
      g.canvas.width = 0
      a.add(createDocument({ name, width, height, background: 'transparent' }, id))
      if (!paint) a.perform({ kind: 'newLayer' })
      a.selectTool('brush')
    }
    const close = () => a.close(tab().doc.id)
    const colors = (hex: string) => choose('foreground', { hex, alpha: 100 })
    async function save() {
      const t = tab(),
        { width, height } = t.doc,
        data = (g: CanvasRenderingContext2D) => g.getImageData(0, 0, width, height).data,
        src = data(render(t.doc))
      const saved = await serialize(t.doc, t.view, sig),
        fresh = await deserialize(saved.file, sig)
      const png = await output(t.doc, reg.defaults('png', 72), sig),
        bmp = await createImageBitmap(png.blob),
        g = surface(width, height)
      check(bmp.width === width && bmp.height === height, 'png dimensions')
      g.drawImage(bmp, 0, 0)
      bmp.close()
      const restored = data(render(fresh.doc)),
        exported = data(g)
      check(
        src.every((v, i) => v === restored[i]),
        'project ' + t.doc.name,
      )
      check(
        src.every((v, i) => v === exported[i]),
        'PNG ' + t.doc.name,
      )
      releaseDoc(fresh.doc)
      for (const fill of ['#000', '#fff']) {
        g.globalCompositeOperation = 'destination-over'
        g.fillStyle = fill
        g.fillRect(0, 0, width, height)
        const checkImage = render(t.doc)
        checkImage.globalCompositeOperation = 'destination-over'
        checkImage.fillStyle = fill
        checkImage.fillRect(0, 0, width, height)
        const oracle = data(checkImage)
        check(
          data(g).every((v, i) => v === oracle[i]),
          'background ' + fill,
        )
        g.globalCompositeOperation = 'copy'
        g.putImageData(new ImageData(exported, width, height), 0, 0)
      }
    }

    await create('Sprite', 32, 32)
    a.zoom(16)
    select('drOne')
    colors('#243456')
    for (const [y, x] of [
      [7, 7],
      [8, 6],
      [9, 5],
      [10, 4],
      [20, 4],
      [21, 5],
      [22, 6],
      [23, 7],
    ] as const)
      draw(x, y, 31 - x)
    for (let y = 11; y < 20; y++) draw(4, y, 27)
    colors('#56d5c2')
    for (let y = 10; y < 21; y++) draw(7, y, 24)
    colors('#253451')
    draw(11, 13, 11, 15)
    draw(20, 13, 20, 15)
    select('drPixel')
    draw(4, 10)
    check(read(4, 10)[3] === 0 && read(5, 10)[3] === 255, 'sprite')
    await save()
    close()
    await create('Icon', 64, 64)
    select('drFour')
    colors('#ec534b')
    draw(14, 30, 50)
    colors('#323980')
    draw(32, 10, 32, 54)
    select('drPixel')
    draw(32, 32)
    check(read(32, 32)[3] === 0 && read(31, 32)[3] === 255, 'icon')
    await save()
    close()
    await create('Product', 256, 180, (g) => {
      g.fillStyle = 'white'
      g.fillRect(0, 0, 256, 180)
      g.fillStyle = '#254099'
      g.fillRect(64, 28, 128, 135)
      g.fillStyle = 'white'
      g.fillRect(75, 40, 106, 111)
      g.fillStyle = '#f5f5f5'
      g.fillRect(51, 28, 13, 135)
    })
    switchTool('magicEraser')
    modify({ tolerance: 0 })
    const result = await magic(tab(), { x: 0, y: 0 }, profile()).run()
    draw(0, 0, 0, 0, result.mask)
    check(read(2, 2)[3] === 0 && read(100, 100)[3] === 255, 'island')
    select('drFine')
    modify({ tolerance: 2 })
    draw(58, 30, 58, 157)
    check(read(58, 64)[3] === 0 && read(64, 64)[3] === 255, 'border')
    select('drSoft')
    draw(64, 65)
    await save()
    close()
    await create('Portrait', 240, 200, (g) => {
      g.fillStyle = '#dea26a'
      g.beginPath()
      g.arc(120, 80, 54, 0, 2 * Math.PI)
      g.fill()
      g.fillStyle = '#402749'
      g.fillRect(64, 134, 110, 66)
    })
    const old = layer(tab()).resourceId
    const refine = await load('services/refine'),
      { get } = await load('stores/refine')
    const { shape } = await load('engines/selection/shapes')
    apply(tab(), shape(tab().doc, { x: 44, y: 20, width: 150, height: 180 }))
    refine.open(tab())
    async function wait() {
      for (let j = 0; j < 1000 && get()?.busy; j++) await new Promise((r) => setTimeout(r, 20))
      check(get() && !get().error && !get().busy, 'preview')
    }
    await wait()
    refine.output({ target: 'smMask' })
    await wait()
    await refine.apply()
    check(layer(tab()).pasteMask, 'mask')
    select('drMask')
    draw(74.5, 80.5)
    const partial = read(74, 80)[3]!
    check(partial > 0 && partial < 255, 'soft mask')
    select('drRestore')
    draw(74.5, 80.5)
    check(read(74, 80)[3] === 255 && layer(tab()).resourceId === old, 'mask restoration')
    await save()
    close()
    await create('Railing', 320, 180, (g) => {
      g.fillStyle = '#82c8fa'
      g.fillRect(0, 0, 320, 180)
      g.fillStyle = '#443332'
      g.fillRect(0, 130, 320, 50)
      g.fillRect(0, 70, 320, 2)
      for (let x = 10; x < 320; x += 15) g.fillRect(x, 70, 1, 70)
    })
    colors('#443332')
    select('drRemove')
    modify({
      size: 340,
      limit: 'drEdges',
      sampling: 'drOnce',
      protect: true,
      guard: 3,
      tolerance: 100,
    })
    draw(156, 64)
    check(
      read(10, 98)[3] === 255 && read(14, 98)[3]! > 0 && read(14, 98)[3]! < 255,
      'soft coverage',
    )
    a.history('undo')
    modify({ hardness: 100 })
    draw(156, 64)
    check(read(10, 98)[3] === 255 && read(14, 98)[3] === 0, 'thin rail')
    a.perform({ kind: 'newLayer' })
    select('drHardPencil')
    modify({ size: 420, shape: 'drSquare' })
    colors('#fa8c58')
    draw(160, 90)
    a.perform({ kind: 'moveDown' })
    check(read(14, 98)[0] === 250 && read(10, 98)[0] === 68, 'new sky')
    await save()
    close()
    await create('Shadow', 192, 192, (g) => {
      g.fillStyle = 'rgba(0,0,0,.5)'
      g.fillRect(0, 0, 192, 192)
    })
    select('drSoft')
    modify({ opacity: 30, flow: 10 })
    draw(96.5, 96.5)
    const shadow = read(96, 96)[3]!
    check(shadow === 124 && read(15, 96)[3] === 128, 'shadow')
    a.perform({ kind: 'lock', key: 'alphaLock', value: true })
    check(reason(tab()) === 'drLocked', 'alpha lock')
    modify({ target: 'drCreate' })
    draw(96.5, 96.5)
    a.history('undo')
    check(!layer(tab()).pasteMask && layer(tab()).alphaLock, 'mask creation undo')
    a.history('redo')
    await save()
    close()
    await create('Equipment', 128, 128, (g) => {
      g.fillStyle = '#146759'
      g.fillRect(20, 20, 80, 80)
    })
    a.perform({ kind: 'duplicateLayer' })
    select('drOne')
    colors('#004485')
    draw(50, 50, 118, 5)
    select('drPixel')
    draw(118, 5)
    check(read(118, 5)[3] === 0 && read(117, 6)[3] === 255, 'tip')
    apply(tab(), build(tab().doc, 128))
    draw(117, 6)
    check(read(117, 6)[3] === 127, 'partial selection')
    await save()
    close()
    return { partial, shadow, remaining: resources.count }
  })
  console.log('SCENES32', data)
  expect(data.remaining).toBe(0)
  expect(errors).toEqual([])
})
