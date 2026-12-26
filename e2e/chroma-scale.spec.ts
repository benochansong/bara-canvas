import { expect, test } from '@playwright/test'
import { button } from './helpers'
test('I · tiled worker, cancellation, live version, data and working transfers', async ({
  page: p,
}) => {
  test.setTimeout(190000)
  await p.goto('/')
  await button(p, 'File').waitFor()
  const report = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { roundTrip, statistics } = await load('core/chroma/batch'),
      { processRGB, base, changeSpace } = await load('core/chroma/profile')
    const { useWorkspace, current } = await load('stores/workspace'),
      { createDocument } = await load('core/document/model')
    const { publish } = await load('services/smart')
    const path = 'workspace/chroma/Analysis'
    const { analyze } = await import('/src/' + path + '.tsx')
    const w = useWorkspace.getState(),
      tab = () => current(useWorkspace.getState())
    const now = () => performance.now(),
      heap = () =>
        Math.round(
          ((performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
            ?.usedJSHeapSize ?? 0) / 1048576,
        )
    const rows = [],
      batch = []
    const temp = new Float32Array(16384)
    for (const count of [1, 1000, 100000, 1000000]) {
      const data = Uint8Array.from({ length: count * 3 }, (_, i) => i % 256),
        out = new Uint8Array(data.length)
      const t = now()
      roundTrip(data, temp, out)
      batch.push({ count, ms: now() - t })
      if (data.some((x, i) => x !== out[i])) throw Error('bytes')
    }
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [7680, 4320],
      [8192, 8192],
    ] as const) {
      const start = heap(),
        data = new Uint8Array(width * 128 * 4)
      for (let i = 0; i < data.length; i++) data[i] = i % 4 === 3 ? 0 : i % 256
      const raw = width === 8192,
        source = data.slice(),
        t = now()
      let count = 0
      for (let y = 0; y < height; y += 128) {
        data.set(source)
        const d = data.subarray(0, width * Math.min(height - y, 128) * 4)
        processRGB(d, raw ? 0 : 1)
        count += raw ? statistics(d, true).count : d.length / 4
      }
      const convert = now() - t
      if (count !== width * height || (raw && source.some((x, i) => x !== data[i])))
        throw Error('raw')
      if (raw) {
        rows.push({ width, height, convert, count, start, end: heap() })
        continue
      }
      w.add(
        createDocument({
          name: 'Chroma scale',
          width,
          height,
          background: 'customColor',
          color: '#3366cc',
        }),
      )
      const original = tab()
      const before = now(),
        stats = await analyze(original, new AbortController().signal, () => {})
      const ms = now() - before
      if (stats.count !== width * height) throw Error('count')
      const job = new AbortController()
      let cancel = false,
        stale = false
      try {
        await analyze(original, job.signal, () => job.abort())
      } catch {
        cancel = job.signal.aborted
      }
      const profile = changeSpace(base, 'linear-srgb', true)
      try {
        await analyze(original, new AbortController().signal, () =>
          publish(original, 'chromaAssign', { ...original.doc, chroma: profile }),
        )
      } catch (e) {
        stale = (e as Error).message === 'smartStale'
      }
      if (!stale || !cancel) throw Error('stale')
      const after = await analyze(tab(), new AbortController().signal, () => {})
      if (stats.sum >= after.sum) throw Error('refresh')
      w.history('undo')
      if (tab().doc.chroma) throw Error('undo')
      w.history('redo')
      if (!tab().doc.chroma) throw Error('redo')
      rows.push({
        width,
        height,
        convert,
        ms,
        mean: stats.sum / count,
        next: after.sum / count,
        count,
        cancel,
        stale,
        start,
        end: heap(),
      })
      w.close(original.doc.id)
    }
    return { batch, rows }
  })
  console.log('CHROMA_SCALE', JSON.stringify(report))
  expect(report.rows.length).toBe(4)
})
