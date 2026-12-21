import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Node } from '../src/engines/lasso/path'
import type { Mode } from '../src/engines/selection/mask'
test('Magnetic · A through E, edge channels, mixed paths, selection library, file recovery and PNG', async ({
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
    const { push, compute, discard, loadPath } = await load('services/lasso'),
      { lp, configure, update } = await load('stores/lasso')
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
      if (!v) throw Error(label + ' ' + lp().error)
    }
    const poly = (...pairs: [number, number][]): Node[] =>
      pairs.map(([x, y]) => ({ x, y, k: 'line' }))
    const loop = (r: number, x = 160, y = 160, n = 240): Node[] =>
      Array.from({ length: n }, (_, i) => ({
        x: x + r * Math.cos((i * 2 * Math.PI) / n),
        y: y + r * Math.sin((i * 2 * Math.PI) / n),
        k: i === 0 ? 'anchor' : 'free',
      }))
    const mask = () => tab().doc.marquee!.active!
    const create = async (name: string, shapes: Node[][]) => {
      const c = surface(320, 320)
      c.fillStyle = name === 'Product' ? '#fff' : '#dde4f0'
      c.fillRect(0, 0, 320, 320)
      for (const [i, path] of shapes.entries()) {
        c.fillStyle = ['#313369', '#feab28', '#dde4f0'][i]!
        c.beginPath()
        for (const v of path) c.lineTo(v.x, v.y)
        c.closePath()
        c.fill()
      }
      const doc = createDocument(
        { width: 320, height: 320, name, background: 'transparent' },
        resources.add(await createImageBitmap(c.canvas)),
      )
      c.canvas.width = 0
      a.add(doc)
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

    const { Client } = await load('engines/magnetic/client'),
      { sample, stamp } = await load('engines/magnetic/source'),
      { initial, presets } = await load('engines/magnetic/settings'),
      { empty } = await load('engines/magnetic/model')
    const { add, straight, correct, automatic } = await load('engines/magnetic/anchors'),
      { configureMagnet } = await load('stores/magnetic')
    const client = new Client()
    async function choose(coords: Node[], preset: number, mode: Mode = 'replace', radius = 0) {
      const t = tab(),
        o = { ...initial, ...presets[preset], frequency: 95 }
      discard()
      configureMagnet(o)
      configure({ type: 'lpMagnetic', radius })
      update({ mode })
      const run = (end: Node, start?: Node, exact = false) =>
        client.run(
          stamp(t),
          { doc: { width: 320, height: 320 }, o, radius: o.width, start, end, exact },
          async (b: DOMRect, s: number) => sample(t.doc, o, b, s),
        )
      let w = empty(o)
      for (const [i, p] of [...coords, coords[0]!].entries()) {
        const first = w.points.at(-1),
          end = i === coords.length ? w.points[0] : p
        if (i === 1 && preset === 3) {
          const a = await run({ ...p, x: 90 }, first),
            b = await run({ ...p, x: 125 }, first)
          const pin = automatic(a, b, o, 64)
          ensure(pin, 'pin')
          w = add(w, pin, 'auto', o)
        }
        const line = preset === 4 && i === 1
        const path = line
          ? straight(first, end)
          : await run(end, w.points.at(-1), i === coords.length)
        w = add(w, path, 'manual', line ? { ...o, mode: 'lpPoly' } : o, i === coords.length)
      }
      if (preset === 5)
        w = await correct(w, 2, 'move', (a: Node, b: Node) => run(b, a, true), coords[2])
      if (preset === 7) w = await correct(w, 2, 'free', run, undefined, poly([142, 53], [175, 53]))
      push(w.points, true, w.magnetic)
      if (mode === 'add') {
        await compute('preview')
        await compute('save', 'Gem')
      }
      await compute('apply')
      ensure(mask()?.count, 'mask')
    }
    const product = poly([50, 45], [270, 45], [270, 250], [50, 250])
    await create('Product', [product])
    const box = { x: 42, y: 37, width: 16, height: 16 }
    for (const source of ['mgLayer', 'mgAll', 'mgRendered', 'mgGroup']) {
      const pixels = sample(tab().doc, { ...initial, source }, box, 1)
      ensure(pixels.data[0] === 255 && pixels.data.at(-4) === 49, source)
    }
    await choose(product, 3)
    const productBytes = await png()
    a.close(tab().doc.id)
    const house = poly(
      [40, 275],
      [40, 125],
      [148, 45],
      [165, 64],
      [197, 52],
      [280, 125],
      [280, 275],
    )
    await create('Elevation', [house])
    await choose(house, 4)
    command(tab(), 'selInvert')
    ensure(at(mask(), 12, 10) === 255 && at(mask(), 160, 130) === 0, 'sky')
    await paintSelection(tab(), 'selFill', '#45abe0')
    a.close(tab().doc.id)
    const shape = poly([52, 247], [79, 54], [228, 54], [271, 76], [251, 90], [268, 250], [160, 227])
    await create('Figure', [shape])
    await choose(shape, 7, 'replace', 2)
    const figureBytes = await png()
    a.close(tab().doc.id)
    const outer = loop(115, 160, 160, 16),
      inner = loop(70, 160, 160, 14)
    const gem = poly([118, 36], [160, 10], [202, 36], [181, 72], [139, 72])
    await create('Ring', [outer, gem, inner])
    await choose(outer, 5)
    await choose(inner, 5, 'subtract')
    await choose(gem, 5, 'add')
    save(tab(), 'Ring')
    const original = mask(),
      old = tab()
    ensure(at(original, 160, 160) === 0 && at(original, 160, 20) === 255, 'gem')
    const check = (d: Tab['doc']) =>
      d.marquee?.paths?.[0]?.magnetic?.anchors[2]?.kind === 'corrected' &&
      same(d.marquee?.active, original) &&
      same(d.marquee?.saved[0]?.mask, original)
    const file = (await serialize(old.doc, old.view, signal)).file,
      loaded = await deserialize(file, signal)
    ensure(check(loaded.doc), 'file')
    loadPath(loaded.doc.marquee.paths[0])
    ensure(lp().path.magnetic.anchors.length === 5, 'reload path')
    discard()
    releaseDoc(loaded.doc)
    ensure(await saveRecoveryCopies(), 'recovery save')
    const row = (await storage.list('recovery')).find((r: { id: string }) => r.id === old.session)
    const recover = await deserialize(row.file, signal)
    ensure(check(recover.doc), 'recovery paths')
    releaseDoc(recover.doc)

    const low = async (method: string) =>
      client.run(
        'flat',
        {
          doc: { width: 128, height: 128 },
          o: { ...initial, method, contrast: 3, sensitivity: 88 },
          radius: 12,
          end: { x: 61, y: 30 },
        },
        async (b: DOMRect) => {
          const data = new Uint8ClampedArray(4 * b.width * b.height)
          for (let i = 0; i < data.length / 4; i++)
            data.set((i % b.width) + b.x < 64 ? [255, 0, 0, 255] : [0, 76, 0, 255], 4 * i)
          return { width: b.width, height: b.height, data }
        },
      )
    const light = await low('mgLight'),
      color = await low('mgColor')
    const aborted = low('mgColor')
    client.clear()
    const cancelled = await aborted.then(
      () => false,
      (e: Error) => e.name === 'AbortError',
    )
    return { productBytes, figureBytes, light: light.target.x, color: color.target.x, cancelled }
  })
  expect(results.light).toBe(61)
  expect(results.color).toBeCloseTo(64)
  expect(results.cancelled).toBe(true)
  expect(results.productBytes).toBeGreaterThan(100)
  expect(results.figureBytes).toBeGreaterThan(100)
})
