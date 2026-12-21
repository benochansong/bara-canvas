import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Healing · 32 local ROI sizes, worker budget and cancellation', async ({ page: p }) => {
  test.setTimeout(240000)
  await p.goto('/')
  const data = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState()
    const { getTab } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { createDocument } = await load('core/document/model')
    const { beginHealing } = await load('services/healing')
    const { configure, heal } = await load('stores/healing')
    const { point } = await load('engines/brush/input')
    const { modify } = await load('stores/drawing')
    const rows = [],
      now = () => performance.now(),
      round = (v: number) => Math.round(v * 10) / 10
    let cancel = 0
    for (const [width, height] of [
      [512, 512],
      [1920, 1080],
      [3840, 2160],
      [7680, 4320],
    ] as const) {
      w.add(
        createDocument({
          width,
          height,
          name: 'Healing ' + width,
          background: 'customColor',
          color: '#64a0ce',
        }),
      )
      w.selectTool('spotHealing')
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      configure({
        output: 'hlRetouch',
        threshold: 0,
        compare: false,
        quality: 'hlBalanced',
        method: 'hlGradient',
      })
      const pos = point({ x: width / 2 + 0.5, y: height / 2 + 0.5 })
      function click() {
        const s = beginHealing(tab(), pos)
        s.engine.path.add(pos)
        s.engine.path.finish()
        return s
      }
      for (const size of [5, 10, 25, 50, 100, 250, 500, 1000]) {
        modify({ size, opacity: 100, flow: 100, hardness: 70 })
        const original = tab(),
          start = now()
        const s = click(),
          input = round(now() - start)
        s.flush()
        const result = await s.finish(),
          total = round(now() - start)
        if (!result) {
          if (heal().message !== 'hlNone' || original.doc !== tab().doc)
            throw Error('failure ' + width + ' / ' + size + ' ' + heal().message)
          rows.push({ width, size, input, total, unavailable: true })
          continue
        }
        if (tab().past.length !== original.past.length + 1) throw Error('history ' + size)
        const { ms, repairs, workerMs, evaluated, bytes, evaluationMs } = result
        rows.push({
          width,
          size,
          input,
          total,
          worker: round(workerMs),
          search: round(ms.hlSearch + ms.hlMatch),
          evaluate: round(evaluationMs),
          adapt: round(ms.hlAdapt),
          poisson: round(repairs[0].poissonMs),
          apply: round(ms.hlApply),
          fallback: repairs[0].fallback,
          candidates: evaluated,
          MiB: Math.round(((bytes + s.engine.bytes) * 100) / 1048576) / 100,
        })
        w.history('undo')
      }
      if (width === 3840) {
        modify({ size: 500 })
        const original = tab(),
          s = click()
        s.flush()
        const pending = s.finish()
        const limit = now() + 15000
        while (heal().stage === 'hlAnalyze' && now() < limit)
          await new Promise((r) => setTimeout(r, 1))
        if (!heal().stage) throw Error('missing progress')
        const at = now()
        s.cancel()
        await pending
        cancel = round(now() - at)
        if (tab().doc !== original.doc || heal().preview || heal().stage) throw Error('cancelled')
      }
      w.close(tab().doc.id)
    }
    return { rows, cancel }
  })
  console.log('BENCH36 ' + JSON.stringify(data))
  expect(data.rows.length).toBe(32)
  expect(data.rows.filter((r) => !r.unavailable).length).toBeGreaterThanOrEqual(26)
})
