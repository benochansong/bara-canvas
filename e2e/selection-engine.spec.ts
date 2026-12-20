import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Mask } from '../src/engines/selection/mask'
test('Selection · empty masks, alpha edit, layer commands, project, recovery and crop', async ({
  page: p,
}) => {
  test.setTimeout(120000)
  await p.goto('/')
  const result = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { current, useWorkspace: w } = await load('stores/workspace'),
      state = w.getState(),
      tab = (): Tab => current(w.getState())
    const { surface } = await load('engines/blend/renderer'),
      { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model')
    const { paintSelection, transparency, cropSelection, maskPng, importMask } =
      await load('services/selectedPixels')
    const { apply, save, command } = await load('services/selection'),
      { build, at, full } = await load('engines/selection/mask'),
      { shape } = await load('engines/selection/shapes')
    const { copy, paste } = await load('services/clipboard'),
      { updateHistory } = await load('services/clipHistory')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer'),
      { render } = await load('engines/file/output')
    const { saveRecoveryCopies } = await load('services/autosave'),
      { storage } = await load('services/storage/database')
    const { convert } = await load('services/smart')
    const signal = new AbortController().signal
    const ensure = (ok: unknown, name: string) => {
      if (!ok) throw Error(name)
    }
    const g = surface(128, 96)
    g.fillStyle = '#fa5030'
    g.fillRect(0, 0, 80, 96)
    g.fillStyle = '#ffffff80'
    g.fillRect(80, 0, 48, 96)
    const src = resources.add(await createImageBitmap(g.canvas))
    state.add(
      createDocument({ name: 'Test', width: 128, height: 96, background: 'transparent' }, src),
    )
    const pixel = (x = 35) => {
      const c = render(tab().doc),
        v = c.getImageData(x, 15, 1, 1).data
      c.canvas.width = 0
      return v
    }
    const d = tab().doc
    apply(tab(), build(d))
    const id = tab().stateId
    await paintSelection(tab(), 'selDelete')
    ensure(tab().stateId === id && pixel()[3] === 255, 'empty')
    await copy(tab(), 'clipCut', false).then(
      () => {
        throw Error('unsafe cut')
      },
      () => {},
    )
    apply(tab(), build(d, 128))
    await paintSelection(tab(), 'selDelete')
    ensure(pixel()[3] === 127, 'alpha delete')
    state.history('undo')
    await paintSelection(tab(), 'selFill', '#0000ff')
    ensure(Math.abs(pixel()[2]! - 152) <= 1, 'premultiplied')
    state.history('undo')
    await paintSelection(tab(), 'invert')
    ensure(Math.abs(pixel()[0]! - 127) <= 1, 'filter')
    state.history('undo')
    await copy(tab(), 'layerCut', false)
    ensure(pixel()[3] === 255 && Math.abs(pixel(100)[3]! - 128) <= 1, 'split composition')
    state.history('undo')
    await copy(tab(), 'clipCut', false)
    ensure(pixel()[3] === 127, 'cut')
    state.history('undo')
    transparency(tab())
    const mask = () => tab().doc.marquee!.active!
    ensure(at(mask(), 90, 50) === 128, 'partial alpha')
    const rect = shape(d, { x: 10, y: 15, width: 64, height: 48 })
    apply(tab(), rect)
    const entry = await copy(tab(), 'clipCopy', false)
    ensure(
      entry.part.box.x === 10 && entry.part.box.y === 15 && entry.part.box.width === 64,
      'bounds',
    )
    await paste(tab(), { entry }, 'pasteAt')
    ensure(tab().doc.layers.at(-1)!.x === 10, 'paste at')
    state.history('undo')
    await paste(tab(), { entry }, 'pasteOutside')
    ensure(
      tab().doc.layers.some((l) => l.pasteMask?.inverted),
      'outside',
    )
    state.history('undo')
    await paste(tab(), { entry }, 'pasteInto')
    ensure(
      tab().doc.layers.some((l) => !!l.pasteMask?.pixels),
      'inside',
    )
    save(tab(), 'Button')
    command(tab(), 'selClear')
    command(tab(), 'selBack')
    const old = tab(),
      file = (await serialize(old.doc, old.view, signal)).file
    const loaded = await deserialize(file, signal)
    ensure(
      loaded.doc.marquee.saved[0].mask.sum === rect.sum &&
        loaded.doc.layers.some(
          (l: { pasteMask?: { pixels?: Mask } }) => l.pasteMask?.pixels?.id === rect.id,
        ),
      'persist',
    )
    releaseDoc(loaded.doc)
    ensure(await saveRecoveryCopies(), 'recovery')
    const row = (await storage.list('recovery')).find((r: { id: string }) => r.id === old.session)
    const recovery = await deserialize(row.file, signal)
    ensure(recovery.doc.marquee.active.sum === rect.sum, 'recovery mask')
    releaseDoc(recovery.doc)
    await cropSelection(tab(), true, true)
    ensure(
      tab().doc.width === 64 && mask().box.x === 0 && tab().doc.marquee!.saved[0]!.mask.box.y === 0,
      'crop',
    )
    state.history('undo')
    ensure(tab().doc.width === 128 && mask().id === rect.id, 'undo crop')
    const m = await importMask(await maskPng(mask()))
    ensure(m.sum === mask().sum, 'png')
    apply(tab(), full(d))
    state.add(createDocument({ name: 't2', width: 64, height: 64, background: 'transparent' }))
    ensure(!tab().selectionMask, 'isolation')
    state.close(tab().doc.id)
    ensure(mask().count === 128 * 96, 'preserve')
    state.close(d.id)
    state.add(
      createDocument(
        { name: 'Smart', width: 128, height: 96, background: 'transparent' },
        resources.add(await createImageBitmap(g.canvas)),
      ),
    )
    await convert(tab(), signal)
    transparency(tab())
    ensure(at(mask(), 90, 20) === 128, 'smart alpha')
    await paintSelection(tab(), 'selDelete').then(
      () => {
        throw Error('smart write')
      },
      () => {},
    )
    state.perform({ kind: 'groupLayers' })
    transparency(tab())
    ensure(at(mask(), 90, 20) === 128, 'group alpha')
    state.close(tab().doc.id)
    updateHistory({ entries: [] })
    return { left: resources.count }
  })
  expect(result.left).toBe(0)
})
test('Selection · photo, antialiased profile, ring, composite transforms, history and stale jobs', async ({
  page: p,
}) => {
  test.setTimeout(140000)
  await p.goto('/')
  const result = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { current, useWorkspace: w } = await load('stores/workspace'),
      state = w.getState(),
      tab = (): Tab => current(w.getState())
    const { surface } = await load('engines/blend/renderer'),
      { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model')
    const { paintSelection } = await load('services/selectedPixels'),
      { apply, save, compute, transform, marquee, soften, stop } = await load('services/selection')
    const { shape, options, geometry } = await load('engines/selection/shapes'),
      { at } = await load('engines/selection/mask')
    const { copy, paste } = await load('services/clipboard'),
      { updateHistory } = await load('services/clipHistory')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer'),
      { output } = await load('engines/file/output')
    const { defaults } = await load('engines/file/registry'),
      { pt, rotate, around, scale, mul, translate } = await load('engines/transform/matrix')
    const { makeFx, makeStyle } = await load('engines/styles/model'),
      { publish } = await load('services/smart'),
      { defaults: precision } = await load('engines/precision/model')
    const signal = new AbortController().signal,
      mask = () => tab().doc.marquee!.active!
    const ensure = (ok: unknown, name: string) => {
      if (!ok) throw Error(name)
    }
    const doc = (width: number, height: number) =>
      createDocument({ name: 'Ring', width, height, background: 'transparent' })
    const g = surface(4000, 3000),
      r = g.createLinearGradient(0, 0, 4000, 3000)
    r.addColorStop(0, '#0985ee')
    r.addColorStop(1, '#dd8255')
    g.fillStyle = r
    g.fillRect(0, 0, 4000, 3000)
    const s = createDocument(
      { name: 'Photo', width: 4000, height: 3000, background: 'transparent' },
      resources.add(await createImageBitmap(g.canvas)),
    )
    g.canvas.width = 0
    state.add(s)
    const o = { ...options, style: 'selRatio', w: 16, h: 9 }
    await marquee(tab(), geometry(s, pt(100, 100), pt(1700, 1000), o), o)
    ensure(mask().count === 1440000, 'ratio')
    const exportMask = async () => {
      const entry = await copy(tab(), 'clipCopy', false)
      await paste(undefined, { entry }, 'pasteDocument')
      const d = tab().doc,
        out = await output(d, defaults('png'), signal),
        im = await createImageBitmap(out.blob)
      ensure(d.width === im.width && d.height === im.height, 'png')
      const stamp = surface(1, 1)
      stamp.drawImage(im, 0, 0)
      const corner = stamp.getImageData(0, 0, 1, 1).data[3]
      im.close()
      state.close(d.id)
      return [d.width, d.height, corner]
    }
    const photo = await exportMask()
    await marquee(tab(), geometry(s, pt(100, 100), pt(480, 500), options, true), {
      ...options,
      shape: 'selEllipse',
      feather: 2,
    })
    const profile = await exportMask()
    ensure(profile[2] === 0 && profile[0] === profile[1], 'circle')
    state.close(s.id)
    updateHistory({ entries: [] })
    const d = doc(2000, 2000)
    d.precision = precision(d)
    d.precision.grid.type = 'polar'
    d.precision.grid.origin = pt(1000, 1000)
    state.add(d)
    const round = (r: number) =>
      shape(d, { x: 1000 - r, y: 1000 - r, width: 2 * r, height: 2 * r }, true, true)
    apply(tab(), round(800))
    apply(tab(), round(550), 'subtract')
    ensure(!at(mask(), 1000, 1000) && at(mask(), 1000, 300) === 255, 'ring')
    await paintSelection(tab(), 'selFill', '#e8b335')
    const t = tab()
    publish(t, 'layerStyle', {
      ...t.doc,
      layers: t.doc.layers.map((l) =>
        l.resourceId ? { ...l, style: makeStyle(makeFx('stroke')) } : l,
      ),
    })
    save(tab(), 'Ring Selection')
    const file = (await serialize(tab().doc, tab().view, signal)).file,
      loaded = await deserialize(file, signal)
    apply(tab(), loaded.doc.marquee.saved[0].mask)
    ensure(!at(mask(), 1000, 1000), 'restored hole')
    releaseDoc(loaded.doc)
    const first = tab().past.length
    const rect = shape(d, { x: 200, y: 200, width: 1000, height: 900 })
    apply(tab(), rect)
    apply(tab(), round(300), 'add')
    apply(tab(), round(200), 'subtract')
    apply(tab(), rect, 'intersect')
    await soften(tab(), 3, true)
    await transform(tab(), translate(50, 50), true)
    await transform(tab(), around(pt(1000, 1000), mul(rotate(21), scale(0.81))))
    const last = tab().past.length,
      id = mask().id
    state.jumpTo(first)
    state.jumpTo(last)
    ensure(mask().id === id, 'history')
    let stale = false
    const job = compute(tab(), { mask: mask(), radius: 6 }, () => {
      stale = true
    })
    stop()
    await job
    const old = compute(tab(), { mask: mask(), radius: 6 }, () => {
      stale = true
    })
    state.history('undo')
    await old
    ensure(!stale, 'stale result')
    state.close(d.id)
    return { photo, profile, left: resources.count }
  })
  expect(result.photo).toEqual([1600, 900, 255])
  expect(result.left).toBe(0)
  console.log('SELECTION21', result)
})
