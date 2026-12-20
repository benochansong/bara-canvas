import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Matrix } from '../src/engines/transform/matrix'
test('Clipboard · A–D, F · live smart arrays, inventory, close source, soft masks and repeat', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.goto('/')
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const result = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { useWorkspace: w, current } = await load('stores/workspace'),
      { resources } = await load('services/resources')
    const { createDocument } = await load('core/document/model'),
      { surface } = await load('engines/blend/renderer')
    const { copy, paste, repeat, applyArray } = await load('services/clipboard'),
      { updateHistory, useClipboard, match, marker } = await load('services/clipHistory')
    const { fragment, assemble } = await load('engines/clipboard/transfer'),
      { defaults, power } = await load('engines/clipboard/arrays')
    const { convert, saveContents, openContents, publish } = await load('services/smart'),
      { effect } = await load('services/advanced')
    const { translate, rotate, mul, matrix } = await load('engines/transform/matrix')
    const { selection } = await load('engines/clipboard/mask')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { makeStyle, makeFx } = await load('engines/styles/model'),
      { render, output } = await load('engines/file/output'),
      reg = await load('engines/file/registry')
    const { begin, preview, apply } = await load('engines/transform/session')
    const sig = new AbortController().signal,
      state = w.getState,
      tab = (): Tab => current(state()),
      last = () => tab().doc.layers.at(-1)!
    const ensure = (v: unknown, msg: string) => {
      if (!v) throw Error(msg)
    }
    const close = () => {
      for (const t of state().tabs) state().close(t.doc.id)
    }
    const make = async (n = 24) => {
      const g = surface(n, n)
      g.fillStyle = '#ee8931'
      g.fillRect(0, 0, n, n)
      const id = resources.add(await createImageBitmap(g.canvas))
      g.canvas.width = 0
      const d = createDocument(
        {
          name: 'Icon',
          width: n > 1024 ? n : 850,
          height: n > 1024 ? n : 850,
          background: 'transparent',
        },
        id,
      )
      d.layers[1].width = n
      d.layers[1].height = n
      state().add(d)
    }
    const times = []
    for (const n of [80, 24]) {
      await make()
      await convert(tab(), sig)
      const p = fragment(tab()),
        s =
          n === 24
            ? {
                ...defaults('radialArray', p.box),
                centerX: 425,
                centerY: 425,
                radius: 300,
                count: 24,
              }
            : { ...defaults('gridArray', p.box), rows: 8, columns: 10 }
      const out = assemble(tab(), p, { settings: s })
      applyArray(tab(), out, s)
      const parent = tab(),
        a = last().smart!.asset
      ensure(parent.doc.layers.length === n + 1, 'count')
      const locations = parent.doc.layers.slice(1).map((l) => JSON.stringify(matrix(l)))
      ensure(new Set(locations).size === n, 'unique')
      if (n === 24)
        for (let i = 0; i < n; i++) {
          const m = matrix(parent.doc.layers[i + 1])
          ensure(Math.abs(m[0] - Math.cos((i * Math.PI) / 12)) < 1e-8, 'angle')
        }
      await openContents(parent, a, sig)
      effect(tab(), { op: 'addEffect', type: 'invert' })
      await saveContents(tab(), sig)
      state().activate(parent.doc.id)
      ensure(
        tab()
          .doc.layers.slice(1)
          .every(
            (l, i) => l.smart?.asset.revision === 2 && JSON.stringify(matrix(l)) === locations[i],
          ),
        'shared',
      )
      state().history('undo')
      ensure(last().smart?.asset.revision === 1, 'undo')
      state().history('redo')
      ensure(last().smart?.asset.revision === 2, 'redo')
      close()
    }
    await make()
    const style = makeStyle(makeFx('stroke'), makeFx('innerShadow'))
    publish(tab(), 'smartFilters', {
      ...tab().doc,
      layers: tab().doc.layers.map((l, i) => (i ? { ...l, style } : l)),
    })
    const p = fragment(tab()),
      s = { ...defaults('gridArray', p.box), columns: 8, rows: 5, group: true }
    applyArray(tab(), assemble(tab(), p, { settings: s }), s)
    ensure(tab().doc.layers.filter((l) => l.style).length === 40, 'slots')
    const png = await output(tab().doc, reg.defaults('png'), sig)
    ensure(png.blob.size > 1000, 'PNG')
    const entry = await copy(tab(), 'clipCopy', false)
    ensure(match(marker(entry.id)) === entry, 'marker')
    const source = tab()
    state().add(
      createDocument({ name: 'Poster', background: 'transparent', width: 900, height: 700 }),
    )
    await paste(tab(), { entry }, 'pasteAt')
    state().close(source.doc.id)
    updateHistory({ entries: [] })
    const file = await serialize(tab().doc, tab().view, sig)
    const reopen = await deserialize(file.file, sig)
    ensure(
      reopen.doc.layers.length === 42 && reopen.doc.layers[2].style.effects.length === 2,
      'roundtrip',
    )
    releaseDoc(reopen.doc)
    close()
    await make()
    const delta = mul(translate(100, 0), rotate(15))
    apply(preview(begin(tab()), delta, 'freeTransform'))
    for (let i = 0; i < 10; i++) repeat(tab(), true)
    ensure(
      (matrix(last()) as Matrix).every((x, i) => Math.abs(x - power(delta, 11)[i]) < 1e-8),
      'repeat',
    )
    state().history('undo')
    state().history('redo')
    ensure(tab().doc.layers.length === 12, 'travel')
    close()
    await make()
    const mask = { ...selection(24, 24), shape: 'ellipse', feather: 4, density: 0.75 }
    state().patch(tab().session, (v: Tab) => ({ ...v, selectionMask: mask }))
    const bytes = () => render(tab().doc).getImageData(0, 0, 24, 24).data as Uint8ClampedArray
    const before = bytes()
    await copy(tab(), 'layerCut', false)
    ensure(
      bytes().every((v, i) => Math.abs(v - before[i]!) <= 1),
      'soft split',
    )
    state().history('undo')
    const selected = await copy(tab(), 'clipMerged', false)
    for (const op of ['pasteInto', 'pasteOutside']) {
      await paste(tab(), { entry: selected }, op)
      const layer = last()
      ensure(layer.pasteMask?.inverted === (op === 'pasteOutside'), 'mask mode')
      const archived = await serialize(tab().doc, tab().view, sig)
      const opened = await deserialize(archived.file, sig)
      ensure(opened.doc.layers.at(-1).pasteMask.shape === 'ellipse', 'mask file')
      releaseDoc(opened.doc)
      state().history('undo')
    }
    state().perform({ kind: 'lock', key: 'locked', value: true })
    const original = tab().stateId
    let blocked = false
    try {
      await copy(tab(), 'clipCut', false)
    } catch {
      blocked = true
    }
    ensure(blocked && tab().stateId === original, 'lock')
    close()
    updateHistory({ entries: [] })
    for (const smart of [false, true]) {
      await make()
      if (smart) await convert(tab(), sig)
      const p = fragment(tab())
      for (const count of smart ? [100, 500, 1000] : [10, 100]) {
        const t = performance.now()
        const s = { ...defaults('linearArray', p.box), count, dx: 27 }
        applyArray(tab(), assemble(tab(), p, { settings: s }), s)
        times.push({
          smart,
          count,
          ms: +(performance.now() - t).toFixed(2),
          bytes: resources.bytes(tab().doc),
        })
        if (count === 100) {
          const entry = await copy(tab(), 'clipCopy', false),
            origin = tab()
          state().add(
            createDocument({
              name: 'Destination',
              background: 'transparent',
              width: 900,
              height: 900,
            }),
          )
          const start = performance.now()
          await paste(tab(), { entry }, 'pasteAt')
          times.push({ smart, paste: 100, ms: +(performance.now() - start).toFixed(2) })
          ensure(tab().doc.layers.length === 101, '100 paste')
          state().close(tab().doc.id)
          state().activate(origin.doc.id)
          updateHistory({ entries: [] })
        }
        state().history('undo')
      }
      close()
    }
    for (const side of [4096, 8192]) {
      await make(side)
      const t = performance.now()
      await copy(tab(), 'clipCopy', false)
      times.push({
        side,
        copyMs: +(performance.now() - t).toFixed(2),
        bytes: resources.bytes(tab().doc),
      })
      close()
      updateHistory({ entries: [] })
    }
    return { times, left: resources.count, records: useClipboard.getState().entries.length }
  })
  console.log('CLIP17 ' + JSON.stringify(result))
  expect(result.left).toBe(0)
  expect(result.records).toBe(0)
  expect(errors).toEqual([])
})
