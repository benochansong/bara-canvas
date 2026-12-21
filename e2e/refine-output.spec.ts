import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Refine · all output targets, masks, transforms and layer alpha', async ({ page: p }) => {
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
    const { reader } = await load('engines/color/source')

    async function create(name: string, draw: (g: CanvasRenderingContext2D) => void) {
      const c = surface(320, 320)
      draw(c)
      const doc = createDocument(
        { width: 320, height: 320, name, background: 'transparent' },
        resources.add(await createImageBitmap(c.canvas)),
      )
      c.canvas.width = 0
      a.add(doc)
      a.selectTool('hand')
      await new Promise((r) => setTimeout(r, 120))
    }

    const { apply } = await load('services/selection'),
      {
        open,
        draw,
        settings,
        output,
        apply: commit,
        close,
        toggle,
        travel,
      } = await load('services/refine')
    const { get } = await load('stores/refine'),
      { mark, brushDefaults } = await load('engines/refine/model')
    const { build, pixels } = await load('engines/selection/mask')
    const ensure = (ok: unknown, msg: string) => {
      if (!ok) throw Error(msg + ' ' + (get()?.error ?? ''))
    }
    const wait = async () => {
      const deadline = performance.now() + 30000
      while (get()?.busy && performance.now() < deadline)
        await new Promise((r) => setTimeout(r, 10))
      ensure(get() && !get().error && !get().busy, 'ready')
      return get().preview
    }
    const box = (x: number, y: number, width: number, height: number) =>
      pixels(tab().doc, { x, y, width, height }, (u: number, v: number) =>
        u >= x && v >= y && u < x + width && v < y + height ? 255 : 0,
      )
    const edit = async (t: string, points: number[][], opts = {}) => {
      draw({
        tool: t,
        points: points.map(([x, y]) => mark({ x, y })),
        brush: { ...brushDefaults, ...opts },
      })
      return wait()
    }
    const read = async (t: Tab, x: number, y: number) =>
      (await reader(t.doc, { source: 'mgRendered', effects: true })({ x, y, width: 1, height: 1 }))
        .data[3]
    const finish = async (target: string, opts = {}) => {
      output({ target, ...opts })
      await wait()
      await commit()
      ensure(!get(), 'commit ' + target)
    }

    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { transparency } = await load('services/selectedPixels'),
      { publish } = await load('services/smart')
    const { blocked, layer } = await load('engines/refine/output'),
      { same } = await load('engines/lasso/raster')
    const signal = new AbortController().signal
    await create('Output', (g) => {
      g.fillStyle = 'rgba(200,120,60,0.5)'
      g.fillRect(0, 0, 320, 320)
    })
    const src = layer(tab()).resourceId
    transparency(tab())
    open(tab())
    await finish('smNew')
    ensure((await read(tab(), 150, 150)) === 128, 'source alpha applied once')
    a.history('undo')
    const half = build(tab().doc, 128)
    apply(tab(), half)
    open(tab())
    await wait()
    settings({ decontaminate: true })
    ensure(blocked(get(), 'smMask') && blocked(get(), 'smSelection'), 'color output guard')
    settings({ decontaminate: false })
    await wait()
    await finish('smMask')
    ensure(
      layer(tab()).resourceId === src && (await read(tab(), 150, 150)) === 64,
      'attached alpha',
    )
    transparency(tab())
    open(tab())
    await finish('smNew')
    ensure((await read(tab(), 150, 150)) === 64, 'source transparency includes installed mask once')
    a.history('undo')
    a.history('undo')
    const before = tab()
    toggle(tab())
    ensure((await read(tab(), 150, 150)) === 128, 'disabled')
    const saved = tab(),
      file = (await serialize(saved.doc, saved.view, signal)).file
    const loaded = await deserialize(file, signal)
    ensure(
      layer(loaded).pasteMask.enabled === false && same(layer(loaded).pasteMask.pixels, half),
      'disabled persistence',
    )
    releaseDoc(loaded.doc)
    a.history('undo')
    ensure((await read(tab(), 150, 150)) === 64, 'toggle undo')
    const snap = await serialize(before.doc, before.view, signal)
    const reopened = await deserialize(snap.file, signal)
    ensure((await read(reopened, 150, 150)) === 64, 'reopen')
    releaseDoc(reopened.doc)
    open(tab())
    await finish('smMask', { replace: false })
    ensure((await read(tab(), 150, 150)) === 32, 'multiply')
    open(tab(), true)
    await wait()
    await edit('smBrush', [[160, 160]], { mode: 'smAdd' })
    await finish('smMask', { replace: true })
    ensure((await read(tab(), 160, 160)) === 128, 'replace')
    a.history('undo')
    a.history('undo')
    a.history('undo')
    ensure(!layer(tab()).pasteMask, 'undo attachment')
    apply(tab(), box(64, 80, 120, 140))
    const base = tab()
    for (const target of ['smNew', 'smNewMask', 'smDoc', 'smDocMask']) {
      open(tab())
      await finish(target, { trim: true, padding: 4 })
      const fresh = tab(),
        out = layer(fresh),
        document = target.startsWith('smDoc')
      ensure(
        out.resourceId !== src && !!out.pasteMask === target.endsWith('Mask'),
        'new pixels ' + target,
      )
      ensure(fresh.doc.width === (document ? 128 : 320), 'width ' + target)
      ensure(
        (await read(fresh, document ? 4 : 65, document ? 4 : 81)) === 128 &&
          !(await read(fresh, 0, 0)),
        'alpha ' + target,
      )
      if (document) a.close(fresh.doc.id)
      else {
        a.history('undo')
        a.history('redo')
        ensure(layer(tab()).id === out.id, 'redo')
        a.history('undo')
      }
      ensure(tab().stateId === base.stateId && layer(tab()).resourceId === src, 'source history')
    }
    const l = layer(tab())
    const { layerDefaults } = await load('core/layer/model')
    const { setClip } = await load('core/layer/clipping')
    const blank = { ...layerDefaults('Clip', 320, 320), type: 'raster', resourceId: null }
    const clip = setClip(blank, l.id)
    publish(tab(), 'selMove', { ...tab().doc, layers: [...tab().doc.layers, clip] })
    open(tab())
    await finish('smNewMask', { hide: false })
    const top = layer(tab())
    ensure(
      tab().doc.layers.at(-2)?.id === clip.id && tab().doc.layers.at(-1)?.id === top.id,
      'chain order',
    )
    const chainFile = await serialize(tab().doc, tab().view, signal)
    const restored = await deserialize(chainFile.file, signal)
    ensure(
      restored.doc.layers.at(-2).clip.base === l.id && layer(restored).pasteMask.enabled,
      'chain reopened',
    )
    releaseDoc(restored.doc)
    a.history('undo')
    a.history('undo')
    const group = { ...layerDefaults('Group', 320, 320), type: 'group', resourceId: null }
    publish(
      tab(),
      'selMove',
      {
        ...tab().doc,
        layers: [
          ...tab().doc.layers.map((p) => (p.id === l.id ? { ...p, parentId: group.id } : p)),
          group,
        ],
        activeLayerId: group.id,
      },
      [group.id],
    )
    open(tab())
    await finish('smMask')
    ensure((await read(tab(), 85, 100)) === 128 && !(await read(tab(), 42, 110)), 'group mask')
    a.history('undo')
    a.history('undo')
    for (const [transform, x, projection] of [
      [[0, 1, -1, 0, 0, 0], 320],
      [[-1.2, 0, 0, 1.2, 0, 0], 320],
      [[1, 0, 0, 1, 0, 0], 0, [0.0002, 0.0001]],
    ]) {
      publish(tab(), 'selMove', {
        ...tab().doc,
        layers: tab().doc.layers.map((p) =>
          p.id === l.id ? { ...p, x, transform, projection, transformVersion: 1 } : p,
        ),
      })
      open(tab())
      await finish('smMask')
      ensure(
        (await read(tab(), 85, 100)) === 128 && !(await read(tab(), 42, 110)),
        'mask transform ' + transform,
      )
      a.history('undo')
      a.history('undo')
    }
    publish(tab(), 'selMove', {
      ...tab().doc,
      layers: tab().doc.layers.map((p) => (p.id === l.id ? { ...p, locked: true } : p)),
    })
    open(tab())
    await wait()
    ensure(blocked(get(), 'smMask') === 'smLocked', 'locked')
    close()
    a.history('undo')
    const { convert } = await load('services/smart')
    await convert(tab(), signal)
    const asset = layer(tab()).smart?.asset.id
    ensure(asset, 'smart')
    open(tab())
    await finish('smMask')
    ensure(
      layer(tab()).smart?.asset.id === asset && !(await read(tab(), 0, 0)),
      'mask preserves smart',
    )
    open(tab(), true)
    await wait()
    await edit('smBrush', [
      [15, 10],
      [60, 10],
    ])
    travel(true)
    await wait()
    travel(false)
    await wait()
    close()
    a.close(tab().doc.id)
    return file.size
  })
  expect(results).toBeGreaterThan(1000)
})
