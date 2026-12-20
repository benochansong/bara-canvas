import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Selection · sparse through 8192, worker feather, clipboard, release', async ({ page: p }) => {
  test.setTimeout(180000)
  await p.goto('/')
  const rows = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { current, useWorkspace: w } = await load('stores/workspace'),
      state = w.getState(),
      tab = (): Tab => current(w.getState())
    const { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model')
    const { apply, command, soften, nudge } = await load('services/selection')
    const { shape } = await load('engines/selection/shapes'),
      { combine } = await load('engines/selection/mask'),
      { contours } = await load('engines/selection/contours')
    const { copy } = await load('services/clipboard'),
      { updateHistory } = await load('services/clipHistory')
    const mask = () => tab().doc.marquee!.active!,
      now = () => performance.now()
    const results = []
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [4096, 4096],
      [7680, 4320],
      [8192, 8192],
    ] as const) {
      const doc = createDocument({ name: 'Sparse', width, height, background: 'white' })
      state.add(doc)
      const row: Record<string, number> = { width, height }
      let time = now()
      const log = (k: string) => {
        row[k] = +(now() - time).toFixed(2)
        time = now()
      }
      command(tab(), 'selAll')
      log('all')
      if (mask().bytes) throw Error('dense mask')
      const a = shape(doc, { x: 150, y: 96, width: 800, height: 620 })
      apply(tab(), a, 'subtract')
      apply(tab(), shape(doc, { x: width - 350, y: 300, width: 260, height: 425 }), 'subtract')
      log('subtract')
      const b = shape(doc, { x: 180, y: 155, width: 665, height: 666 }, true, true)
      apply(tab(), b, 'add')
      log('ellipseAdd')
      if (!combine(a, b, 'intersect').count) throw Error('intersection')
      log('intersection')
      await soften(tab(), 3, true)
      log('blur')
      command(tab(), 'selInvert')
      log('invert')
      row.lines = contours(mask()).length
      log('contours')
      await nudge(tab(), 1, 1)
      log('move')
      const id = mask().id
      for (let i = 0; i < 20; i++) {
        state.history('undo')
        state.history('redo')
      }
      if (mask().id !== id) throw Error('drift')
      log('travel40')
      const result = await copy(tab(), 'clipCopy', false)
      if (!result) throw Error('clipboard')
      log('copy')
      row.bytes = mask().bytes
      row.cost = tab().past.reduce((n, s) => n + s.cost, 0)
      state.close(doc.id)
      updateHistory({ entries: [] })
      row.left = resources.count
      results.push(row)
    }
    return results
  })
  expect(rows.every((v) => v.left === 0)).toBe(true)
  console.log('LOAD21', JSON.stringify(rows))
})
