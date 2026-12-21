import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Clone timing · synthetic source, transformed samples, five slots, 100 strokes and large brush tiles', async ({
  page,
}) => {
  test.setTimeout(240000)
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState()
    const { getTab } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { createDocument } = await load('core/document/model')
    const { begin } = await load('services/brush'),
      { prepare } = await load('services/clone'),
      cl = await load('stores/clone')
    const { point } = await load('engines/brush/input'),
      { modify } = await load('stores/drawing'),
      { thumbnail, preview } = await load('workspace/clone/preview')
    const clock = () => performance.now(),
      ms = (t: number) => Math.round((clock() - t) * 10) / 10
    function check(b: unknown, s: string) {
      if (!b) throw Error(s)
    }
    function open(width: number, height: number) {
      w.add(
        createDocument({
          width,
          height,
          name: 'Clone ' + width,
          background: 'customColor',
          color: '#3387ac',
        }),
      )
      w.selectTool('stamp')
      cl.reset()
      cl.define(tab(), { x: width / 2 + 0.5, y: height / 2 + 0.5 })
      w.perform({ kind: 'newLayer' })
    }
    function stroke(x: number, y: number, cancel = false, len = 0) {
      const start = clock(),
        p = point({ x, y }),
        c = prepare(tab(), p)
      const s = begin(tab(), false, p, undefined, c)
      s.engine.path.add(p)
      if (len)
        for (let i = 1; i <= 50; i++)
          s.engine.path.add({ ...p, x: p.x + (len * i) / 50, time: i * 10 })
      s.engine.path.finish()
      const input = ms(start)
      s.flush()
      const total = ms(start),
        stats = s.engine.path.metrics,
        bytes = s.engine.bytes
      check(
        s.engine.changed,
        'no pixels ' + tab().doc.name + ' ' + x + ' ' + len + ' ' + s.engine.path.metrics.dabs,
      )
      if (cancel) s.cancel()
      else check(s.commit(), 'commit')
      check(!c.snapshot.bytes, 'not freed')
      return {
        input,
        total,
        tiles: +stats.tiles.toFixed(1),
        commit: +stats.commit.toFixed(1),
        src: c.snapshot.peak,
        dst: bytes,
      }
    }
    open(512, 512)
    const { doc } = tab(),
      base = doc.layers[0]!
    w.selectLayer(base.id)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 48
    const set = clock()
    for (let i = 0; i < 50; i++) {
      cl.select(i % 5)
      cl.define(tab(), { x: 245 + (i % 5), y: 238 + (i % 11) })
      cl.editSlot({ rotation: i % 40, sx: 100 + i, sy: 100 + i, aligned: false })
    }
    const pick50 = ms(set)
    const t = clock()
    for (const slot of cl.clone().slots) thumbnail(slot, canvas)
    const thumbs5 = ms(t)
    w.selectLayer(doc.layers[1]!.id)
    const root = document.createElement('div')
    root.innerHTML =
      '<canvas class="cl-ghost"></canvas><div class="cl-marker"></div><div class="cl-info"></div>'
    const ghost = preview(root)
    const tt = clock()
    for (let i = 0; i < 10; i++) {
      ghost.draw(tab(), { x: 150 + i, y: 240 })
      await new Promise((ok) => requestAnimationFrame(ok))
      check(!root.querySelector('canvas')!.hidden, 'preview')
    }
    ghost.clear()
    const preview10 = ms(tt)
    modify({ size: 12, hardness: 100, opacity: 88 })
    const time = clock()
    for (let i = 0; i < 100; i++) {
      cl.select(i % 5)
      cl.editSlot({ rotation: i - 50, sx: 100 + i, sy: 100 + i })
      stroke(40.5 + (i % 10) * 45, 40.5 + Math.floor(i / 10) * 45)
    }
    const hundred = ms(time)
    check(tab().past.length >= 100, 'count')
    const hist = clock()
    for (let i = 0; i < 100; i++) w.history('undo')
    for (let i = 0; i < 100; i++) w.history('redo')
    const undoRedo = ms(hist)
    w.close(doc.id)
    const sets = []
    for (const [width, height] of [
      [64, 64],
      [512, 512],
      [1024, 1024],
      [1920, 1080],
      [3840, 2160],
      [7680, 4320],
    ] as const) {
      open(width, height)
      const x = width / 2 + 0.5,
        y = height / 2 + 0.5
      modify({ size: 30 })
      const c = prepare(tab(), { x, y }),
        rgb = [0, 0, 0]
      const sample = clock()
      for (let j = 0; j < 10000; j++) c.paint.read(x + (j % 28) + 0.25, y - (j % 28), rgb)
      const samples = ms(sample)
      c.snapshot.clear()
      cl.editSlot({ rotation: 30, sx: 120, sy: 120 })
      const rotated = stroke(x, y)
      w.history('undo')
      cl.editSlot({ rotation: 0, sx: 100, sy: 100 })
      const normal = []
      for (const size of [1, 5, 30, 100, 500, 1000, 2500, 5000]) {
        modify({ size, hardness: 100 })
        normal.push([size, stroke(x, y, true)])
      }
      modify({ size: 50, spacing: 30 })
      cl.editSlot({ dx: -width * 0.25 })
      const line = stroke(width * 0.25, y, true, width * 0.58)
      sets.push({ width, samples, rotated, normal, line })
      w.close(tab().doc.id)
    }
    return { pick50, thumbs5, preview10, hundred, undoRedo, sets }
  })
  console.log('BENCH35 ' + JSON.stringify(result))
  expect(result.sets).toHaveLength(6)
})
