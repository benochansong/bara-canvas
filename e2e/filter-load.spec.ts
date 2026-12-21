import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Stroke } from '../src/engines/brush/engine'
test('Local filters · 32 clipped tip footprints including 8K and 5000 px', async ({ page: p }) => {
  test.setTimeout(720000)
  await p.goto('/')
  const rows = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { createDocument } = await load('core/document/model'),
      w = (await load('stores/workspace')).useWorkspace.getState()
    const { resources } = await load('services/resources'),
      { getTab } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { prepareFB } = await load('services/local'),
      { configureFB } = await load('stores/local'),
      { begin } = await load('services/brush'),
      { modify } = await load('stores/drawing')
    const { point } = await load('engines/brush/input')
    const { cache } = await load('engines/brush/tip')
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
      g.fillStyle = '#c17c42'
      for (let x = 0; x < width; x += 5) g.fillRect(x, 0, 2, height)
      g.fillStyle = '#395356'
      g.fillRect(width / 2, height / 2, 1, 1)
      const id = resources.add(await createImageBitmap(c))
      c.width = c.height = 1
      w.add(createDocument({ name: 'Fog', width, height, background: 'transparent' }, id))
      const center = { x: width / 2 + 0.5, y: height / 2 + 0.5 }
      await new Promise(requestAnimationFrame)
      for (const size of [1, 5, 30, 100, 500, 1000, 2500, 5000]) {
        function paint(tool: string, surface = false) {
          w.selectTool(tool)
          configureFB({
            strength: 100,
            threshold: 0,
            blur: surface ? 'fbSurface' : 'fbGaussian',
            lumaThreshold: 140,
            ...(surface ? { threshold: 160 } : {}),
          })
          modify({ size, smoothing: 0, spacing: 25, hardness: 70, opacity: 100, flow: 100 })
          const t = tab(),
            p = point(center),
            start = now()
          const stroke = begin(t, false, p, undefined, undefined, prepareFB(t))
          const engine: Stroke = stroke.engine
          engine.path.add(p)
          if (tool === 'fbSmudge')
            engine.path.add(
              point({
                x: center.x + Math.min(128, Math.max(1, Math.floor(size * 0.23))),
                y: center.y,
              }),
            )
          engine.path.finish()
          const input = elapsed(start),
            a = now()
          stroke.flush(0, true)
          const first = elapsed(start)
          stroke.flush()
          const time = elapsed(a)
          const effect = engine.target.effect as unknown as {
            source: { peak: number }
            field?: { peak: number }
            bytes?: number
          }
          const reservoir = effect.bytes ?? 0
          const changed = stroke.commit()
          if (!changed) throw Error('no change ' + tool + ' ' + size + ' ' + width + ' ' + surface)
          const history = engine.path.metrics.commit
          const u = now()
          w.history('undo')
          const undo = elapsed(u),
            v = now()
          w.history('redo')
          const redo = elapsed(v)
          let bytes = cache.bytes + reservoir + effect.source.peak + (effect.field?.peak ?? 0)
          for (const tile of engine.tiles.values())
            bytes +=
              tile.original.byteLength +
              tile.coverage.byteLength +
              tile.result.data.byteLength +
              tile.coverage.length
          w.history('undo')
          return {
            input,
            reservoir: +(reservoir / 1048576).toFixed(2),
            first,
            time,

            history,
            undo,
            redo,
            mib: +(bytes / 1048576).toFixed(2),
          }
        }
        const blur = paint('fbBlur'),
          surface = paint('fbBlur', true),
          sharp = paint('fbSharpen'),
          smudge = paint('fbSmudge')
        const a = now()
        const tile = sample(
          tab().doc,
          { ...initial, source: 'mgAll', effects: true },
          { x: width / 2 - 128, y: height / 2 - 128, width: 256, height: 256 },
          1,
        )
        if (!tile.data[3]) throw Error('tile')
        const composite = elapsed(a)
        const row = {
          width,
          size,
          blur: blur.time,
          surface: surface.time,
          sharp: sharp.time,
          smudge: smudge.time,
          first: blur.first,
          input: blur.input,
          history: +blur.history.toFixed(2),
          undo: blur.undo,
          redo: blur.redo,
          composite,
          mib: Math.max(blur.mib, surface.mib, sharp.mib, smudge.mib),
          reservoir: smudge.reservoir,
          heap: Math.round(
            ((performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
              ?.usedJSHeapSize ?? 0) / 1048576,
          ),
        }
        rows.push(row)
        await new Promise(requestAnimationFrame)
      }
      w.selectTool('hand')
      w.close(tab().doc.id)
      await new Promise(requestAnimationFrame)
    }
    return rows
  })
  console.log('filter-load', JSON.stringify(rows))
  expect(rows).toHaveLength(32)
  for (const row of rows) expect(row.mib).toBeLessThan(513)
})
