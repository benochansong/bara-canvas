import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Stroke } from '../src/engines/brush/engine'
test('Local retouch · 28 clipped tip footprints including 8K and 5000 px', async ({ page: p }) => {
  test.setTimeout(360000)
  await p.goto('/')
  const rows = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { createDocument } = await load('core/document/model'),
      w = (await load('stores/workspace')).useWorkspace.getState()
    const { resources } = await load('services/resources'),
      { getTab } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { prepareRT } = await load('services/retouch'),
      { begin } = await load('services/brush'),
      { modify } = await load('stores/drawing')
    const { point } = await load('engines/brush/input'),
      { linear } = await load('engines/healing/model'),
      { transfer: encode } = await load('engines/retouch/color')
    const { cache } = await load('engines/brush/tip'),
      { statistics } = await load('engines/retouch/analysis')
    const { sample } = await load('engines/magnetic/source'),
      { initial } = await load('engines/magnetic/settings')
    const now = () => performance.now(),
      elapsed = (t: number) => +(now() - t).toFixed(2),
      rows = []
    const c = document.createElement('canvas'),
      g = c.getContext('2d', { willReadFrequently: true })!
    for (const [width, height] of [
      [512, 512],
      [1920, 1080],
      [3840, 2160],
      [7680, 4320],
    ] as const) {
      c.width = width
      c.height = height
      g.fillStyle = '#78919f'
      g.fillRect(0, 0, width, height)
      const id = resources.add(await createImageBitmap(c))
      c.width = c.height = 1
      w.add(createDocument({ name: 'Fog', width, height, background: 'transparent' }, id))
      const center = { x: width / 2, y: height / 2 }
      await new Promise(requestAnimationFrame)
      for (const size of [5, 20, 100, 500, 1000, 2500, 5000]) {
        function paint(tool: string) {
          w.selectTool(tool)
          modify({ size, hardness: 0, opacity: 100, flow: 100 })
          const t = tab(),
            p = point(center),
            start = now()
          const stroke = begin(t, false, p, undefined, undefined, prepareRT(t))
          const engine: Stroke = stroke.engine
          engine.path.add(p)
          engine.path.finish()
          const input = elapsed(start),
            a = now()
          stroke.flush(0, true)
          const first = elapsed(start)
          stroke.flush()
          const time = elapsed(a)
          if (!stroke.commit()) throw Error('no change ' + size)
          const history = engine.path.metrics.commit
          const u = now()
          w.history('undo')
          const undo = elapsed(u),
            v = now()
          w.history('redo')
          const redo = elapsed(v)
          let bytes = cache.bytes
          const conv = now()
          let sum = 0
          for (const tile of engine.tiles.values()) {
            const b = tile.original
            bytes += b.byteLength + tile.coverage.byteLength + tile.result.data.byteLength
            for (let i = 0; i < b.length; i += 4)
              sum += encode(linear[b[i]!]) + encode(linear[b[i + 1]!]) + encode(linear[b[i + 2]!])
          }
          if (!sum) throw Error('empty')
          const conversion = elapsed(conv)
          return {
            input,
            first,
            time,
            conversion,
            history,
            undo,
            redo,
            mib: +(bytes / 1048576).toFixed(2),
          }
        }
        const exposure = paint('rtDodge')
        const scale = Math.ceil(width / 512),
          a = now()
        const tile = sample(
          tab().doc,
          { ...initial, source: 'mgAll', effects: true },
          { x: width / 2 - 128, y: height / 2 - 128, width: 256, height: 256 },
          1,
        )
        if (!tile.data[3]) throw Error('tile')
        const composite = elapsed(a),
          b = now()
        const stats = statistics(
          sample(
            tab().doc,
            { ...initial, source: 'mgAll', effects: true },
            { x: 0, y: 0, width: Math.ceil(width / scale), height: Math.ceil(height / scale) },
            scale,
          ),
        )
        if (!stats.count) throw Error('histogram')
        const histogram = elapsed(b)
        w.history('undo')
        const sponge = paint('rtSponge')
        w.history('undo')
        rows.push({
          width,
          size,
          ...exposure,
          history: +exposure.history.toFixed(2),
          sponge: sponge.time,
          composite,
          histogram,
        })
      }
      w.selectTool('hand')
      w.close(tab().doc.id)
      await new Promise(requestAnimationFrame)
    }
    return rows
  })
  console.log('retouch-load', JSON.stringify(rows))
  expect(rows).toHaveLength(28)
  for (const row of rows) expect(row.mib).toBeLessThan(513)
})
