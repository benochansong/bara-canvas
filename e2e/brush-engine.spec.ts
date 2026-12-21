import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Layer } from '../src/core/layer/model'
test('Brush · selection, transparent character, portrait mask, shading and lossless PNG/project', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.goto('/')
  const results = await page.evaluate(async () => {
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
    const { publish } = await load('services/smart'),
      { layer } = await load('services/layerMask')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { point } = await load('engines/brush/path'),
      { begin, reason } = await load('services/brush')
    const { choose, update, adjust, selectPreset, targetId } = await load('stores/brush')
    const { feather } = await load('engines/selection/filters'),
      { raster } = await load('engines/lasso/raster')
    const { at } = await load('engines/selection/mask')
    const sig = new AbortController().signal
    const check = (ok: unknown, what: string) => {
      if (!ok) throw Error(what)
    }
    const draw = (x: number, y: number, end = x, ok = true) => {
      const s = begin(tab())
      s.engine.path.add(point({ x, y }))
      s.engine.path.add(point({ x: end, y }))
      s.engine.path.finish()
      s.flush()
      check(s.commit() === ok, 'commit ' + x + ',' + y)
    }
    const read = (x = 160, y = 120): number[] =>
      Array.from(render(tab().doc).getImageData(x, y, 1, 1).data)
    const edit = (values: Partial<Layer>) => {
      const t = tab()
      publish(t, 'brush', {
        ...t.doc,
        layers: t.doc.layers.map((v) => (v.id === t.doc.activeLayerId ? { ...v, ...values } : v)),
      })
    }
    const create = async (name: string, person = false) => {
      const g = surface(320, 240)
      if (person) {
        g.fillStyle = '#e79668'
        g.beginPath()
        g.arc(160, 90, 65, 0, 2 * Math.PI)
        g.fill()
        g.fillStyle = 'rgba(0,100,255,.5)'
        g.fillRect(65, 150, 190, 90)
        g.fillStyle = '#322539'
        g.fillRect(132, 80, 9, 10)
        g.fillRect(179, 80, 9, 10)
      }
      a.add(
        createDocument(
          { name, width: 320, height: 240, background: 'transparent' },
          person ? resources.add(await createImageBitmap(g.canvas)) : undefined,
        ),
      )
      if (!person) a.perform({ kind: 'newLayer' })
    }
    const close = () => a.close(tab().doc.id)
    async function save() {
      const t = tab(),
        data = (g: CanvasRenderingContext2D) => g.getImageData(0, 0, 320, 240).data,
        src = data(render(t.doc))
      const saved = await serialize(t.doc, t.view, sig),
        fresh = await deserialize(saved.file, sig)
      const png = await output(t.doc, reg.defaults('png', 72), sig),
        bmp = await createImageBitmap(png.blob),
        g = surface(320, 240)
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
      check(
        layer(t).alphaLock === layer(fresh).alphaLock &&
          layer(t).pasteMask?.pixels?.sum === layer(fresh).pasteMask?.pixels?.sum &&
          t.doc.marquee?.active?.sum === fresh.doc.marquee?.active?.sum,
        'metadata',
      )
      releaseDoc(fresh.doc)
    }
    await create('Soft')
    selectPreset('brShading')
    draw(160.5, 120.5)
    const low = read()[3]!
    draw(160.5, 120.5)
    const high = read()[3]!
    check(high > low && low === 8, 'flow')
    await save()
    close()
    await create('Character', true)
    const source = render(tab().doc).getImageData(0, 0, 320, 240).data
    edit({ alphaLock: true, positionLock: true })
    choose('foreground', { hex: '#32c5ff', alpha: 100 })
    selectPreset('brHard')
    adjust({ size: 500 })
    draw(160, 120)
    check(read()[0] === 50, 'recolor')
    check(
      render(tab().doc)
        .getImageData(0, 0, 320, 240)
        .data.every((v: number, i: number) => i % 4 !== 3 || v === source[i]),
      'silhouette',
    )
    await save()
    for (const [option, value] of [
      ['locked', true],
      ['pixelLock', true],
      ['visible', false],
    ] as const) {
      edit({ [option]: value })
      check(reason(tab()), option)
      a.history('undo')
    }
    close()
    await create('Lasso')
    const shape = feather(
      raster(
        tab().doc,
        [
          [70, 50],
          [240, 50],
          [240, 180],
          [70, 180],
        ].map(([x, y]) => ({ x, y, k: 'line' })),
        { aa: true, rule: 'evenodd', radius: 0 },
      ),
      8,
    )
    apply(tab(), shape)
    draw(160, 120)
    const edge = read(70, 120)[3]!
    check(
      edge === at(shape, 70, 120) &&
        edge > 0 &&
        edge < 255 &&
        read(40, 120)[3] === 0 &&
        read()[3] === 255,
      'feather',
    )
    await save()
    close()
    await create('Portrait', true)
    const original = layer(tab()).resourceId
    const refine = await load('services/refine'),
      { get } = await load('stores/refine')
    apply(tab(), shape)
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
    update({ mask: targetId(tab()) })
    selectPreset('brHard')
    choose('foreground', { hex: '#000000', alpha: 100 })
    draw(160, 120)
    check(read()[3] === 0, 'hide')
    a.history('undo')
    check(read()[3] === 255, 'undo mask')
    a.history('redo')
    check(read()[3] === 0, 'redo mask')
    await save()
    choose('foreground', { hex: '#ffffff', alpha: 100 })
    draw(160, 120)
    check(read()[3] === 255 && layer(tab()).resourceId === original, 'restore mask')
    await save()
    close()
    return { low, high, edge, remaining: resources.count }
  })
  console.log('BRUSH31', results)
  expect(results.remaining).toBe(0)
})
