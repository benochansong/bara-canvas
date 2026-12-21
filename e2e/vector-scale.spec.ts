import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Path } from '../src/engines/vector/model'
test('Vector F · 10–10000 anchors, 1080p–8K coverage, edits, cancellation and lossless project', async ({
  page,
}) => {
  test.setTimeout(150000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const metrics = await page.evaluate(async () => {
    const load = (k: string) => import('/src/' + k + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState(),
      { getTab } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { createDocument } = await load('core/document/model'),
      { resources } = await load('services/resources'),
      { surface } = await load('engines/blend/renderer')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { pack, unpack } = await load('engines/file/project/compression'),
      { checksums, json } = await load('engines/file/project/validation')
    const { anchor, component, path, shape, count } = await load('engines/vector/model'),
      { handle } = await load('engines/vector/bezier'),
      { pt, identity, scale, translate } = await load('engines/transform/matrix')
    const { scan } = await load('engines/vector/raster'),
      { hit } = await load('engines/vector/hit')
    const { work, create, documentPath, edit, transform, commit, cancel, vx, setVector } =
      await load('services/vectorEditor')
    const { mergeParts, makeSelection } = await load('services/vectorJobs')
    const { layer } = await load('services/layerMask'),
      m = () => layer(tab()).vectorMask
    const sig = new AbortController().signal,
      stats = [],
      memory = () =>
        Math.round(
          ((performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
            ?.usedJSHeapSize ?? 0) / 1048576,
        )
    const now = () => performance.now(),
      elapsed = (t: number) => Math.round((now() - t) * 100) / 100
    const check = (pass: unknown, name: string) => {
      if (!pass) throw Error(name)
    }
    const size = { width: 1920, height: 1080 },
      g = surface(1920, 1080)
    g.fillStyle = '#bcdeff'
    g.fillRect(0, 0, 1920, 1080)
    for (const n of [10, 100, 1000, 10000]) {
      const before = memory()
      const anchors = Array.from({ length: n }, (_, i) => {
        const a = (2 * Math.PI * i) / n
        return anchor(pt(960 + 720 * Math.cos(a), 540 + 440 * Math.sin(a)))
      })
      const p: Path = path('Curve', [
        component(anchors, true),
        shape({ x: 810, y: 390, width: 300, height: 300 }, true, 'subtract'),
      ])
      let t = now()
      check(hit(p, pt(1680, 540), 2)?.anchor === anchors[0].id, 'hit')
      for (let i = 0; i < 20; i++) hit(p, pt(960 + i, 302), 2)
      const hitMs = elapsed(t) / 21,
        coverage = []
      for (const k of n === 10000 ? [1, 2, 4] : [1]) {
        t = now()
        const result = scan(p, k === 1 ? identity : scale(k), k * 1920, k * 1080)
        coverage.push([k * 1920, elapsed(t), result.byteLength])
        check(
          result[k * k * 540 * 1920 + 960 * k] === 0 &&
            result[k * k * 540 * 1920 + 660 * k] === 255,
          'compound',
        )
      }
      const doc = createDocument(
        { ...size, name: 'Vector ' + n, background: 'transparent' },
        resources.add(await createImageBitmap(g.canvas)),
      )
      w.add(doc)
      work(tab(), p)
      create(tab(), 'work', 'Mask')
      check(count(m().path) === n + 4, 'mask')
      setVector({ tool: 'vxPick' })
      for (const zoom of [0.125, 1, 4, 16, 32, 2, 0.25]) {
        w.zoom(zoom)
        await new Promise<void>((r) => requestAnimationFrame(() => r()))
      }
      const old = tab(),
        a: Path = documentPath(tab()),
        part = a.parts[0]!,
        first = part.anchors[0]!
      setVector({ points: [first.id] })
      t = now()
      transform(tab(), translate(1.25, -0.5))
      commit()
      const moveMs = elapsed(t)
      const b: Path = documentPath(tab()),
        q = b.parts[0]!,
        u = q.anchors[0]!
      check(Math.abs(u.x - first.x - 1.25) < 1e-8, 'move')
      const next = handle({ ...u, kind: 'symmetric' }, 'out', pt(u.x, u.y + 1))
      edit(
        tab(),
        { ...b, parts: [{ ...q, anchors: [next, ...q.anchors.slice(1)] }, b.parts[1]] },
        'vxHandle',
      )
      setVector({ points: [], parts: [] })
      transform(tab(), translate(2.75, -1.25))
      commit()
      check(m().transform[2] === 2.75, 'transform')
      const history = tab().past.length
      mergeParts(tab())
      check(vx().busy, 'merge')
      cancel()
      check(!vx().busy && tab().past.length === history, 'cancel')
      for (let i = 0; i < 3; i++) w.history('undo')
      check(tab().stateId === old.stateId, 'undo')
      for (let i = 0; i < 3; i++) w.history('redo')
      t = now()
      const file = (await serialize(tab().doc, tab().view, sig)).file,
        saveMs = elapsed(t)
      t = now()
      const restored = await deserialize(file, sig),
        openMs = elapsed(t)
      const back = layer({ ...tab(), doc: restored.doc }).vectorMask
      check(
        back.path.parts[0].anchors.length === n &&
          back.path.parts[0].anchors[0].out.y === u.y + 1 &&
          back.transform[2] === 2.75,
        'reopen',
      )
      releaseDoc(restored.doc)
      if (n === 10) {
        const files = await unpack(await file.arrayBuffer()),
          layers = JSON.parse(new TextDecoder().decode(files['layers.json']))
        layers[1].vectorMask.transform = Array(9).fill(0)
        files['layers.json'] = json(layers)
        files['checksums.json'] = json(await checksums(files))
        let refused = false
        try {
          await deserialize(new Blob([pack(files)]), sig)
        } catch {
          refused = true
        }
        check(refused && tab().doc.id === doc.id, 'corrupt matrix')
      }
      stats.push({
        n,
        hitMs,
        moveMs,
        coverage,
        saveMs,
        openMs,
        bytes: file.size,
        before,
        after: memory(),
      })
      makeSelection(tab())
      check(vx().busy, 'selection')
      w.close(doc.id)
      check(!vx().busy, 'close')
    }
    g.canvas.width = 0
    return stats
  })
  console.log('VECTOR43', JSON.stringify(metrics))
  expect(metrics).toHaveLength(4)
  expect(errors).toEqual([])
})
