import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Lasso · 100 to 100000 points at 1080p to 8192, worker, feather, alpha seams and cleanup', async ({
  page: p,
}) => {
  test.setTimeout(200000)
  await p.goto('/')
  const data = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { calculate } = await load('engines/lasso/worker'),
      { defaults } = await load('engines/lasso/settings'),
      { processPath } = await load('engines/lasso/sampling')
    const { current, useWorkspace: w } = await load('stores/workspace'),
      a = w.getState(),
      tab = (): Tab => current(w.getState())
    const { createDocument } = await load('core/document/model'),
      { apply } = await load('services/selection'),
      { resources } = await load('services/resources')
    const { at } = await load('engines/selection/mask'),
      rows = []
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [4096, 4096],
      [7680, 4320],
      [8192, 8192],
    ] as const) {
      a.add(createDocument({ width, height, name: 'Load', background: 'white' }))
      for (const n of [100, 1000, 5000, 10000, 50000, 100000]) {
        const now = () => performance.now()
        const points = Array.from({ length: n }, (_, i) => {
          const t = (i * 2 * Math.PI) / n
          return {
            x: width * (0.5 + 0.375 * Math.cos(t)),
            y: height * (0.5 + 0.375 * Math.sin(t)),
            k: i % 500 === 0 ? 'anchor' : 'free',
          }
        })
        const start = now()
        const reduced = processPath(points, { ...defaults, smooth: 20, simplify: 0.15 })
        const path = now()
        const job = { points, width, height, settings: defaults, mode: 'replace' }
        const { mask, lines } = await calculate(job)
        const end = now()
        if (
          !mask ||
          !lines.length ||
          Math.abs(mask.sum / 255 - width * height * Math.PI * 0.375 ** 2) > width * height * 0.0004
        )
          throw Error('area')
        let blur = 0,
          history = 0
        if (n === 100000) {
          const then = now(),
            result = await calculate({
              ...job,
              settings: { ...defaults, radius: 3 },
              old: mask,
              mode: 'intersect',
            })
          blur = Math.round(now() - then)
          if (!result.mask.count || result.mask.sum > mask.sum) throw Error('feather')
          const y = height / 2,
            x = Math.floor(width / 8)
          if (
            at(result.mask, x, y) <= 0 ||
            at(result.mask, x + 8, y) !== 255 ||
            at(result.mask, x - 8, y) !== 0
          )
            throw Error('seam')
          apply(tab(), result.mask)
          const time = now()
          for (let j = 0; j < 20; j++) {
            a.history('undo')
            a.history('redo')
          }
          if (tab().doc.marquee?.active?.id !== result.mask.id) throw Error('history')
          history = +(now() - time).toFixed(1)
        }
        rows.push({
          width,
          height,
          n,
          reduced: reduced.length,
          path: +(path - start).toFixed(1),
          worker: +(end - path).toFixed(1),
          lines: lines.length,
          bytes: mask.bytes,
          blur,
          history,
        })
      }
      a.close(tab().doc.id)
    }
    return { rows, left: resources.count }
  })
  expect(data.left).toEqual(0)
  expect(data.rows).toHaveLength(30)
  console.log('LOAD22', JSON.stringify(data))
})
test('Lasso · real worker interrupted by Escape, new path and tab close', async ({ page: p }) => {
  await p.goto('/')
  await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { createDocument } = await load('core/document/model'),
      { useWorkspace: w } = await load('stores/workspace')
    w.getState().add(
      createDocument({ name: 'Cancel', width: 4096, height: 4096, background: 'white' }),
    )
  })
  await p.keyboard.press('l')
  await expect(p.locator('.lp-overlay')).toBeVisible()
  const result = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { current, useWorkspace: w } = await load('stores/workspace'),
      a = w.getState(),
      tab = (): Tab => current(w.getState())
    const { createDocument } = await load('core/document/model')
    const { push, compute } = await load('services/lasso'),
      { configure, update, lp } = await load('stores/lasso')
    const { apply } = await load('services/selection'),
      { full } = await load('engines/selection/mask')
    const large = Array.from({ length: 50000 }, (_, i) => ({
      x: 2048 + 1900 * Math.cos((i * Math.PI) / 25000),
      y: 2048 + 1900 * Math.sin((i * Math.PI) / 25000),
      k: 'free',
    }))
    const original = full(tab().doc)
    apply(tab(), original)
    function begin() {
      configure({ radius: 100 })
      update({ mode: 'replace' })
      push(large, true)
      return compute('apply')
    }
    const late = begin()
    if (!lp().busy) throw Error('worker not started')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    if (lp().busy || tab().doc.marquee!.active!.id !== original.id) throw Error('escape')
    configure({ radius: 0 })
    update({ mode: 'replace' })
    push(
      [
        { x: 0, y: 0, k: 'line' },
        { x: 30, y: 0, k: 'line' },
        { x: 30, y: 30, k: 'line' },
      ],
      true,
    )
    await compute('apply')
    await late
    if (tab().doc.marquee!.active!.count !== 465) throw Error('stale result')
    const old = tab().doc.id,
      work = begin()
    a.add(createDocument({ name: 'Clean', width: 72, height: 80, background: 'transparent' }))
    a.close(old)
    await work
    return { mask: !!tab().doc.marquee, history: tab().past.length, name: tab().doc.name }
  })
  expect(result).toEqual({ mask: false, history: 0, name: 'Clean' })
})
