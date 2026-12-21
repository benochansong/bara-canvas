import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Layer } from '../src/core/layer/model'
test('Integration · graded PNG, alpha origin, masks and saved selection through copy and reselect', async ({
  page,
}) => {
  await page.goto('/')
  const levels = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts'),
      w = (await load('stores/workspace')).useWorkspace.getState(),
      { surface } = await load('engines/blend/renderer'),
      { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model'),
      { getTab: t, apply, command, save, soften } = await load('services/selection'),
      { transparency } = await load('services/selectedPixels'),
      { copy } = await load('services/clipboard'),
      { build, at } = await load('engines/selection/mask'),
      { maskCommand, session } = await load('services/refine'),
      { install } = await load('engines/refine/output'),
      { serialize, deserialize } = await load('engines/file/project/io'),
      { render, output } = await load('engines/file/output'),
      { defaults } = await load('engines/file/registry'),
      { decode, inspect } = await load('engines/file/pipeline')
    const values = [0, 1, 16, 32, 64, 127, 128, 192, 254, 255],
      sig = new AbortController().signal
    const g = surface(200, 100),
      im = g.createImageData(200, 100)
    for (let i = 0; i < 20000; i++) {
      const x = i % 200,
        y = Math.floor(i / 200),
        d = Math.hypot(x - 105, y - 65)
      const a =
        y < 15
          ? values[Math.floor(x / 20)]!
          : y < 30
            ? Math.round((x * 255) / 199)
            : x === 10 || Math.round(d) === 12
              ? 255
              : Math.max(0, 130 - 5 * d + 12 * Math.sin(x * 0.8 + y))
      im.data.set([247, 98, 130, a], i * 4)
    }
    g.putImageData(im, 0, 0)
    w.add(
      createDocument(
        { width: 200, height: 100, name: 'Coverage', background: 'transparent' },
        resources.add(await createImageBitmap(g.canvas)),
      ),
    )
    const check = (v: unknown, k: string) => {
      if (!v) throw Error(k)
    }
    const out = await output(t().doc, defaults('png'), sig),
      file = new File([out.blob], 'alpha.png', { type: out.blob.type })
    const bm = await decode(file, await inspect(file, sig), sig)
    g.clearRect(0, 0, 200, 100)
    g.drawImage(bm, 0, 0)
    bm.close()
    const a: Uint8ClampedArray = g.getImageData(0, 0, 200, 100).data
    check(
      a.every((v, i) => i % 4 !== 3 || v === im.data[i]),
      'png precision',
    )
    transparency(t())
    save(t(), 'Origin')
    command(t(), 'selClear')
    const archive = await serialize(t().doc, t().view, sig)
    w.close(t().doc.id)
    const opened = await deserialize(archive.file, sig)
    w.add(opened.doc)
    command(t(), 'selBack')
    check(session(t()).output.finalAlpha, 'reselect')
    w.duplicate('copy')
    check(
      session(t()).output.finalAlpha &&
        t().doc.marquee.saved[0].alphaSource === t().doc.activeLayerId,
      'remap',
    )
    await soften(t(), 0, true)
    const copied = async () => {
      const { part } = await copy(t(), 'clipCopy', false),
        r = render(part.doc)
      const value = r.getImageData(130, 5, 1, 1).data[3]
      r.canvas.width = 0
      return value
    }
    check((await copied()) === 128, 'already includes alpha')
    apply(t(), build(t().doc, 128))
    check((await copied()) === 64, 'independent coverage')
    const original = t().doc.layers[1],
      resource = original.resourceId
    install(t(), original, t().doc.marquee.active)
    const alpha = () => {
      const c = render(t().doc)
      const n = c.getImageData(130, 5, 1, 1).data[3]
      c.canvas.width = 0
      return n
    }
    check(alpha() === 64, 'attached')
    maskCommand(t(), 'smToggle')
    check(alpha() === 128, 'toggle')
    maskCommand(t(), 'smInvertMask')
    maskCommand(t(), 'smLoadMask')
    check(at(t().doc.marquee.active, 130, 5) === 127 && !session(t()).output.finalAlpha, 'loaded')
    maskCommand(t(), 'smRemoveMask')
    check(!t().doc.layers[1].pasteMask, 'removed')
    w.history('undo')
    check(
      t().doc.layers[1].pasteMask.inverted && t().doc.layers[1].resourceId === resource,
      'undo mask',
    )
    w.history('redo')
    check(!t().doc.layers[1].pasteMask, 'redo mask')
    return values.map((_, i) => a[4 * i * 20 + 3])
  })
  expect(levels).toEqual([0, 1, 16, 32, 64, 127, 128, 192, 254, 255])
})
test('Integration · ten cancel/apply cycles, rapid strokes, full timeline, archive and resource release', async ({
  page,
}) => {
  test.setTimeout(180000)
  await page.goto('/')
  const report = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts'),
      { useWorkspace } = await load('stores/workspace'),
      w = useWorkspace.getState(),
      { surface } = await load('engines/blend/renderer'),
      { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model'),
      { getTab, apply, command, save, soften } = await load('services/selection'),
      { shape } = await load('engines/selection/shapes'),
      { at } = await load('engines/selection/mask'),
      { serialize, deserialize } = await load('engines/file/project/io'),
      { render } = await load('engines/file/output'),
      { markSaved } = await load('core/history/timeline'),
      { publish } = await load('services/smart'),
      { translate, scale, transformed } = await load('engines/transform/matrix'),
      { makeStyle, makeFx } = await load('engines/styles/model'),
      { mark, brushDefaults } = await load('engines/refine/model'),
      ref = await load('services/refine'),
      { get } = await load('stores/refine'),
      mt = await load('services/matting')
    const sig = new AbortController().signal,
      t = (): Tab => getTab(),
      check = (v: unknown, k: string) => {
        if (!v) throw Error(k)
      }
    const frame = () =>
      new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
    const ready = async () => {
      while (get()?.busy) await new Promise((r) => setTimeout(r, 8))
      if (!get() || get().error) throw Error(get()?.error ?? 'no session')
      await frame()
    }
    const hash = (a: Uint8ClampedArray) =>
      a.reduce((n, b) => Math.imul(n ^ b, 16777619), 2166136261)
    const inspect = () => {
      const { doc: d, selected } = t(),
        r = render(d),
        rgba = hash(r.getImageData(0, 0, d.width, d.height).data)
      r.canvas.width = 0
      return JSON.stringify(
        [
          rgba,
          d.activeLayerId,
          selected,
          d.marquee?.active,
          d.marquee?.saved,
          d.layers.map((l) => [l.id, l.visible, l.x, l.y, l.transform, l.pasteMask, l.style]),
        ],
        (_k, value) =>
          value && typeof value === 'object' && !Array.isArray(value) && !ArrayBuffer.isView(value)
            ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
            : value,
      )
    }
    const g = surface(220, 144)
    g.fillStyle = '#3591cc'
    g.fillRect(0, 0, 220, 144)
    g.fillStyle = '#f8a128'
    g.fillRect(40, 26, 139, 92)
    const start = resources.count,
      cycles = []
    for (let i = 0; i < 10; i++) {
      const doc = createDocument(
        { width: 220, height: 144, name: 'Cycle ' + i, background: 'transparent' },
        resources.add(await createImageBitmap(g.canvas)),
      )
      w.add(doc)
      const states: string[] = []
      const step = () => {
        if (!i) states.push(inspect())
      }
      step()
      w.perform({ kind: 'duplicateLayer' })
      step()
      const rect = shape(doc, { x: 42, y: 27, width: 136, height: 90 })
      apply(t(), rect)
      step()
      if (!i) {
        apply(t(), shape(doc, { x: 28, y: 45, width: 28, height: 30 }), 'add')
        step()
        apply(t(), shape(doc, { x: 33, y: 48, width: 12, height: 18 }), 'subtract')
        step()
        await soften(t(), 3, true)
        step()
        command(t(), 'selInvert')
        step()
        save(t(), 'Subject')
        step()
      }
      const id = t().stateId,
        length = t().past.length
      ref.open(t())
      mt.refineHair()
      await ready()
      if (!i) {
        const result = get().preview
        ref.display({ mode: 'mtAlpha', diagnostic: 'smOff' })
        ref.display({ mode: 'mtTri' })
        check(!get().busy && get().preview === result, 'unnecessary solve')
        for (const x of [50, 100, 150])
          ref.draw({
            tool: 'smBrush',
            brush: { ...brushDefaults, size: 8, mode: 'smFG' },
            points: [mark({ x, y: 70 })],
          })
        ref.display({ mode: 'mtTrust' })
        await ready()
        check(
          [50, 100, 150].every((x) => at(get().frame.fg, x, 70) === 255),
          'rapid inputs',
        )
        ref.travel(true)
        await ready()
        check(at(get().frame.fg, 150, 70) === 0, 'stroke history')
        const { saveRecoveryCopies } = await load('services/autosave')
        const { storage } = await load('services/storage/database')
        const { releaseDoc } = await load('engines/file/importer')
        check(await saveRecoveryCopies(), 'backup during preview')
        const entry = (await storage.list('recovery')).find(
          (r: { id: string }) => r.id === t().session,
        )
        const recovered = await deserialize(entry.file, sig)
        check(
          recovered.doc.marquee.active.id === t().doc.marquee!.active!.id &&
            recovered.doc.layers.length === t().doc.layers.length &&
            !recovered.doc.layers.at(-1).pasteMask,
          'preview leaked into recovery',
        )
        releaseDoc(recovered.doc)
      }
      ref.close()
      check(t().stateId === id && t().past.length === length, 'cancel')
      ref.open(t())
      mt.refineHair()
      mt.configure({ quality: 'mtFast', final: 'mtHigh' })
      await ready()
      ref.output({ target: 'smNewMask' })
      const commit = ref.apply()
      ref.display({ mode: 'mtBack' })
      ref.output({ target: 'smSelection' })
      await commit
      check(
        !get() && t().past.length === length + 1 && t().doc.layers.at(-1)?.pasteMask?.pixels,
        'one apply',
      )
      step()
      if (!i) {
        const change = (action: string, fn: (l: Layer) => Layer) => {
          const d = t().doc
          publish(t(), action, {
            ...d,
            layers: d.layers.map((l) => (l.id === d.activeLayerId ? fn(l) : l)),
          })
          step()
        }
        change('moveLayer', (l) => transformed(l, translate(-7, 2)))
        change('freeTransform', (l) => transformed(l, scale(0.92, 0.95)))
        change('layerStyle', (l) => ({
          ...l,
          style: makeStyle(makeFx('stroke'), makeFx('dropShadow')),
        }))
      }
      const before = inspect(),
        snap = t(),
        { file } = await serialize(snap.doc, snap.view, sig)
      w.patch(snap.session, (v: Tab) => markSaved(v, snap, Date.now()))
      check(!t().doc.dirty, 'saved')
      if (!i) {
        check(states.length === t().past.length + 1, 'steps ' + t().past.length)
        for (let j = states.length - 2; j >= 0; j--) {
          w.history('undo')
          check(inspect() === states[j] && t().doc.dirty, 'undo ' + j)
        }
        for (let j = 1; j < states.length; j++) {
          w.history('redo')
          check(inspect() === states[j], 'redo ' + j)
        }
        check(!t().doc.dirty, 'clean at save point')
        w.history('undo')
        command(t(), 'selAll')
        check(t().future.length === 0, 'branch')
      } else {
        w.history('undo')
        w.history('redo')
        check(inspect() === before, 'cycle redo')
      }
      w.close(doc.id)
      const opened = await deserialize(file, sig)
      w.add(opened.doc)
      const after = inspect()
      if (after !== before) {
        let j = 0
        while (before[j] === after[j]) j++
        throw Error(
          'native round trip ' +
            i +
            ' at ' +
            j +
            ' ' +
            before.slice(Math.max(0, j - 35), j + 80) +
            ' vs ' +
            after.slice(Math.max(0, j - 35), j + 80),
        )
      }
      ref.open(t(), true)
      await ready()
      ref.close()
      w.close(t().doc.id)
      await frame()
      check(
        !get() && resources.count === start && !useWorkspace.getState().tabs.length,
        'release ' + resources.count,
      )
      cycles.push({
        resources: resources.count,
        heap: Math.round(
          ((performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
            ?.usedJSHeapSize ?? 0) / 1048576,
        ),
      })
    }
    return cycles
  })
  console.log('CYCLES30', JSON.stringify(report))
  expect(report).toHaveLength(10)
  await expect
    .poll(() => page.workers().filter((w) => /refine.worker|project.worker/.test(w.url())).length)
    .toBe(0)
})
