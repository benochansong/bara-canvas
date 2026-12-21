import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Wand · product, blueprint, game controls, jewelry, alpha, save and recovery', async ({
  page: p,
}) => {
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
    const { save, command } = await load('services/selection'),
      { copy } = await load('services/clipboard')
    const { at } = await load('engines/selection/mask'),
      { same } = await load('engines/lasso/raster'),
      { output } = await load('engines/file/output'),
      { defaults } = await load('engines/file/registry')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { saveRecoveryCopies } = await load('services/autosave'),
      { storage } = await load('services/storage/database')
    const { paintSelection } = await load('services/selectedPixels'),
      { publish } = await load('services/smart')
    const signal = new AbortController().signal
    const ensure = (v: unknown, label: string) => {
      if (!v) throw Error(label)
    }
    async function png() {
      await copy(tab(), 'layerCopy', false)
      const t = tab()
      publish(t, 'selMove', {
        ...t.doc,
        layers: t.doc.layers.map((l) => ({ ...l, visible: l.id === t.doc.activeLayerId })),
      })
      const { blob } = await output(tab().doc, defaults('png'), signal)
      const im = await createImageBitmap(blob),
        c = surface(320, 320)
      c.drawImage(im, 0, 0)
      im.close()
      ensure(
        c.getImageData(160, 160, 1, 1).data[3] === 255 && c.getImageData(0, 0, 1, 1).data[3] === 0,
        'png',
      )
      c.canvas.width = 0
      return blob.size
    }

    const { defaults: options, presets } = await load('engines/wand/settings'),
      { configure, wand } = await load('stores/wand'),
      { schedule } = await load('services/wand')
    const { reader } = await load('engines/color/source')
    const mask = () => tab().doc.marquee!.active!
    async function create(name: string, draw: (g: CanvasRenderingContext2D) => void) {
      const c = surface(320, 320)
      draw(c)
      const doc = createDocument(
        { width: 320, height: 320, name, background: 'transparent' },
        resources.add(await createImageBitmap(c.canvas)),
      )
      c.canvas.width = 0
      const previous = document.querySelector('.cw-cursor')
      a.add(doc)
      a.selectTool('wand')
      // Each document mounts a lazy, session-keyed overlay. Its cleanup cancels pending selections.
      const deadline = performance.now() + 8000
      while (performance.now() < deadline) {
        await new Promise(requestAnimationFrame)
        const cursor = document.querySelector('.cw-cursor')
        if (cursor && cursor !== previous && tab().doc.id === doc.id) {
          await new Promise(requestAnimationFrame)
          if (cursor.isConnected) return
        }
      }
      throw Error('Magic Wand overlay did not mount for ' + name)
    }
    async function select(
      x: number,
      y: number,
      patch: object = {},
      kind = 'wand',
      mode = 'replace',
    ) {
      configure({ ...options, ...patch })
      schedule({ point: { x, y }, kind, mode }, true)
      const deadline = performance.now() + 8000
      while (wand().draft && performance.now() < deadline)
        await new Promise((r) => setTimeout(r, 20))
      ensure(!wand().draft && mask(), 'commit')
      return mask()
    }
    for (const name of ['Product', 'Blueprint']) {
      await create(name, (g) => {
        g.fillStyle = 'white'
        g.fillRect(0, 0, 320, 320)
        g.fillStyle = '#0b162a'
        g.fillRect(45, 45, 230, 230)
        if (name === 'Blueprint') {
          g.fillStyle = 'white'
          g.fillRect(50, 50, 210, 90)
          g.fillRect(50, 180, 210, 90)
        }
      })
      const doc = tab().doc
      for (const source of ['mgLayer', 'mgAll', 'mgGroup', 'mgRendered']) {
        const p = await reader(doc, { source, effects: true })({ x: 0, y: 0, width: 2, height: 2 })
        ensure(p.data[0] === 255, source)
      }
      const transformed = {
        ...doc,
        layers: doc.layers.map((l) => (l.resourceId ? { ...l, x: 45 } : l)),
      }
      const px = await reader(transformed, options)({ x: 20, y: 20, width: 1, height: 1 })
      ensure(px.data[3] === 0, 'mapped')
      await select(5, 5, name === 'Product' ? {} : presets[9])
      if (name === 'Blueprint') ensure(at(mask(), 90, 90) === 255, 'inside')
      command(tab(), 'selInvert')
      if (name === 'Blueprint') await paintSelection(tab(), 'selFill', '#126ac2')
      ensure((await png()) > 100, 'png')
      a.close(tab().doc.id)
    }
    await create('Game UI', (g) => {
      g.fillStyle = 'white'
      g.fillRect(0, 0, 320, 320)
      for (const k of [10, 100, 200]) {
        g.fillStyle = '#b51729'
        g.fillRect(k, 15, 42, 42)
        g.fillStyle = '#255bea'
        g.fillRect(k, 120, 42, 42)
      }
    })
    const first = await select(20, 25)
    ensure(first.count === 42 ** 2, 'contiguous')
    ensure((await select(20, 25, { contiguous: false })).count === 3 * 42 ** 2, 'global')
    await select(20, 130)
    const all = await select(20, 130, { tolerance: 14 }, 'cwSimilar')
    ensure(all.count === 3 * 42 ** 2, 'similar')
    await paintSelection(tab(), 'selFill', '#aa5500')
    const changed = tab().stateId
    a.history('undo')
    ensure(changed !== tab().stateId, 'undo')
    a.history('redo')
    ensure(tab().stateId === changed, 'redo')
    await select(20, 25, { ...presets[14], metric: 'cwMax' })
    await select(20, 25, { ...presets[14], de00: 6 })
    const old = tab(),
      original = mask()
    save(old, 'Gems')
    const saved = tab()
    const file = (await serialize(saved.doc, saved.view, signal)).file
    const check = (d: Tab['doc']) =>
      same(d.marquee?.saved[0]?.mask, original) && d.marquee?.saved[0]?.recipe?.kind === 'wand'
    const loaded = await deserialize(file, signal)
    ensure(check(loaded.doc), 'project')
    releaseDoc(loaded.doc)
    ensure(await saveRecoveryCopies(), 'recovery save')
    const row = (await storage.list('recovery')).find((r: { id: string }) => r.id === saved.session)
    const recovered = await deserialize(row.file, signal)
    ensure(check(recovered.doc), 'recovered')
    releaseDoc(recovered.doc)
    a.close(tab().doc.id)
    await create('Jewelry', (g) => {
      g.strokeStyle = '#e9ae39'
      g.lineWidth = 24
      g.beginPath()
      g.arc(160, 160, 100, 0, Math.PI * 2)
      g.stroke()
      g.fillStyle = '#b51729'
      g.fillRect(127, 40, 66, 39)
      g.fillRect(155, 244, 10, 6)
      g.fillStyle = '#ff000077'
      g.fillRect(155, 80, 10, 3)
    })
    const clear = await select(1, 1, { metric: 'cwAlpha', contiguous: false, alphaTolerance: 0 })
    ensure(!at(clear, 158, 81) && at(clear, 0, 0), 'alpha')
    command(tab(), 'selInvert')
    ensure(at(mask(), 158, 81) === 255, 'alpha invert')
    const rgb = await select(160, 58, { ...presets[14], metric: 'cwMax' })
    const lab = await select(160, 58, { ...presets[14], de00: 10 })
    ensure(lab.count === rgb.count && at(lab, 160, 58) === 255 && !at(lab, 60, 160), 'gem')
    const fixed = await select(158, 247, {}, 'wand', 'subtract')
    ensure(fixed.count < lab.count, 'subtract')
    await copy(tab(), 'layerCopy', false)
    return tab().doc.layers.length
  })
  expect(results).toBeGreaterThan(2)
})
