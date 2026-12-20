import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Node } from '../src/engines/lasso/path'
import type { Mode } from '../src/engines/selection/mask'
test('Lasso · product, building, figure, jewelry, complex edit and recovery', async ({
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
    const { push, select, edit, insert, compute, discard, nudge, loadPath } =
        await load('services/lasso'),
      { lp, configure, update } = await load('stores/lasso')
    const { save, command } = await load('services/selection'),
      { copy } = await load('services/clipboard'),
      { updateHistory } = await load('services/clipHistory')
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
    const { available } = await load('engines/precision/model'),
      { snap } = await load('engines/lasso/snap')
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
      c.fillStyle = '#dde4f0'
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
    async function choose(points: Node[], mode: Mode = 'replace', radius = 0) {
      discard()
      configure({ type: points[0]!.k === 'line' ? 'lpPolygon' : 'lasso', radius })
      update({ mode })
      push(points, true)
      await compute('apply')
      ensure(mask()?.count, 'apply')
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
      const figure = t.doc.name === 'Figure'
      ensure(c.getImageData(54, 49, 1, 1).data[3] === (figure ? 255 : 0), 'ear or product corner')
      ensure(c.getImageData(54, figure ? 39 : 49, 1, 1).data[3] === 0, 'transparent margin')
      c.canvas.width = 0
      return blob.size
    }
    const product = poly([50, 75], [80, 45], [240, 45], [270, 75], [270, 250], [50, 250])
    await create('Product', [product])
    await choose(product, 'replace', 1)
    ensure(at(mask(), 50, 160) > 0 && at(mask(), 50, 160) < 255, 'soft edge')
    const productBytes = await png()
    a.close(tab().doc.id)
    const house = poly([40, 275], [40, 125], [160, 40], [280, 125], [280, 275], [200, 275])
    for (let i = 0; i <= 50; i++)
      house.push({
        x: 160 + 40 * Math.cos((i * Math.PI) / 50),
        y: 275 - 80 * Math.sin((i * Math.PI) / 50),
        k: 'free',
      })
    await create('Elevation', [house])
    const tab1 = tab(),
      precision = available(tab1.doc)
    const model = {
      ...tab1,
      doc: {
        ...tab1.doc,
        precision: {
          ...precision,
          guides: [{ id: 'guide', point: { x: 100, y: 30 }, angle: 90, visible: true }],
        },
      },
    }
    const o = { ...lp().options, snap: true, tolerance: 10 }
    ensure(Math.abs(snap(model, { x: 100.1, y: 15 }, [], o, false).x - 100) < 0.001, 'guide snap')
    ensure(
      snap(tab1, { x: 110.4, y: 12.9 }, [], { ...o, snapPixel: true }, false).x === 110,
      'pixel snap',
    )
    ensure(snap(tab1, { x: 40.1, y: 125 }, house, o, false).x === 40, 'point snap')
    await choose(house)
    command(tab(), 'selInvert')
    ensure(at(mask(), 12, 10) === 255 && at(mask(), 160, 130) === 0, 'sky')
    await paintSelection(tab(), 'selFill', '#45abe0')
    a.close(tab().doc.id)
    const face = loop(110),
      ear = loop(40, 82, 72),
      eye = loop(14, 125, 133)
    await create('Figure', [face, ear, eye])
    await choose(face)
    await choose(ear, 'add')
    await choose(eye, 'subtract')
    ensure(at(mask(), 125, 133) === 0 && at(mask(), 82, 72) === 255, 'cutout')
    const characterBytes = await png()
    a.close(tab().doc.id)
    const outer = loop(115),
      inner = loop(70),
      gem = poly([118, 36], [160, 10], [202, 36], [181, 72], [139, 72])
    await create('Ring', [outer, gem, inner])
    await choose(outer)
    await choose(inner, 'subtract')
    configure({ type: 'lpPolygon', radius: 1 })
    update({ mode: 'add' })
    push(gem, true)
    select([1])
    nudge({ x: 0, y: 1 })
    await compute('save', 'Gem')
    ensure(tab().doc.marquee?.paths?.length === 1, 'path slot')
    await compute('apply')
    save(tab(), 'Ring')
    const original = mask(),
      old = tab()
    ensure(at(original, 160, 160) === 0 && at(original, 160, 20) === 255, 'gem and hole')
    const check = (d: Tab['doc']) =>
      d.marquee?.paths?.[0]?.points[1]?.y === 11 &&
      same(d.marquee?.active, original) &&
      same(d.marquee?.saved[0]?.mask, original)
    const file = (await serialize(old.doc, old.view, signal)).file,
      loaded = await deserialize(file, signal)
    ensure(check(loaded.doc), 'file')
    loadPath(loaded.doc.marquee.paths[0])
    ensure(lp().path.points[1].y === 11, 'reload path')
    discard()
    releaseDoc(loaded.doc)
    ensure(await saveRecoveryCopies(), 'recovery save')
    const row = (await storage.list('recovery')).find((r: { id: string }) => r.id === old.session)
    const recover = await deserialize(row.file, signal)
    ensure(check(recover.doc), 'recovery paths')
    releaseDoc(recover.doc)
    const complex = loop(107, 160, 160, 500)
    update({ mode: 'replace' })
    push(complex, true)
    select([4, 6, 8])
    edit('delete')
    ensure(lp().path.points.length === 497, 'remove')
    insert(19, { x: 265, y: 186 })
    select([30, 31], 30)
    edit('free')
    ensure(lp().path.points.length === 505, 'replace')
    await compute('simplify')
    ensure(lp().path.points.length < 500, 'reduce')
    a.pan({ x: 20, y: 20 })
    a.zoom(4)
    await compute('apply')
    const final = mask()
    ensure(final.count > 30000, 'complex apply')
    for (let n = 0; n < 25; n++) {
      a.history('undo')
      ensure(mask().id === original.id, 'undo')
      a.history('redo')
      ensure(same(mask(), final), 'redo')
    }
    await paintSelection(tab(), 'selDelete')
    a.history('undo')
    a.close(tab().doc.id)
    updateHistory({ entries: [] })
    return {
      productBytes,
      characterBytes,
      area: final.sum / 255,
      bytes: file.size,
      left: resources.count,
    }
  })
  expect(results.left).toBe(0)
  console.log('DESIGN22', results)
})
