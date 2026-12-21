import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { FillResult } from '../src/engines/patch/model'
test('Patch · local selection, drag, search, worker, apply, history and abort', async ({
  page: p,
}) => {
  test.setTimeout(330000)
  await p.goto('/')
  const data = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState(),
      { getTab } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { createDocument } = await load('core/document/model'),
      { shape } = await load('engines/selection/shapes'),
      { capture } = await load('engines/clone/source')
    const { defaults } = await load('engines/patch/model'),
      { prepare } = await load('engines/patch/geometry'),
      { run } = await load('engines/patch/jobs'),
      { commit } = await load('services/patchOutput')
    const { ghost } = await load('workspace/patch/preview'),
      c = document.createElement('canvas')
    const rows = [],
      clock = () => performance.now(),
      dt = (t: number) => Math.round(10 * (clock() - t)) / 10,
      round = (n: number) => Math.round(10 * n) / 10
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
          name: 'Patch ' + width,
          background: 'customColor',
          color: '#7896b4',
        }),
      )
      w.selectTool('hand')
      await new Promise(requestAnimationFrame)
      for (const size of [32, 64, 128, 256, 512, 1024]) {
        if (size > Math.min(width, height)) {
          rows.push({ width, size, status: 'outside' })
          continue
        }
        const t = tab(),
          b = { x: width / 2 - size / 2, y: height / 2 - size / 2, width: size, height: size }
        const snap = capture(t.doc, t.doc.activeLayerId, 'clAll', 'clImage')
        const start = clock(),
          selection = shape(t.doc, b),
          select = dt(start),
          o = { ...defaults(), auto: true, grow: 0, scope: 'clAll', quality: 'hlHigh' },
          draft = { selection, o }
        c.width = c.height = Math.min(440, size)
        const dragStart = clock()
        ghost(c, snap, b, { ...draft, o: { ...o, auto: false, dx: 15 } })
        const drag = dt(dragStart)
        const work = () => ({
          sessionId: t.session,
          documentId: t.doc.id,
          sourceRevision: t.doc.revision,
          targetRevision: t.doc.revision,
          revision: size,
          taskId: size,
          input: prepare(snap, draft),
        })
        if (width === 3840 && size === 512) {
          const controller = new AbortController()
          let at = 0
          await run(
            work(),
            () => {
              if (!at) {
                at = clock()
                controller.abort()
              }
            },
            controller.signal,
          ).then(
            () => {
              throw Error('cancel')
            },
            (e: Error) => {
              if (e.message !== 'hlCancelled') throw e
            },
          )
          cancel = dt(at)
          if (!at || tab().doc !== t.doc) throw Error('stale')
        }
        const tick = clock()
        let r: FillResult
        try {
          r = await run(work(), () => {}, new AbortController().signal)
        } catch (e) {
          if (
            size !== width ||
            !(e instanceof Error) ||
            e.message !== 'ptInsufficient' ||
            tab().doc !== t.doc
          )
            throw e
          rows.push({ width, size, select, drag, status: 'no source', total: dt(tick) })
          continue
        }
        if (r.missing) throw Error('partial ' + width + ' ' + size + ' ' + r.missing)
        commit(t, draft, r)
        const total = dt(tick)
        if (tab().past.length !== t.past.length + 1) throw Error('commit')
        let undoAt = clock()
        w.history('undo')
        const undo = dt(undoAt)
        undoAt = clock()
        w.history('redo')
        const redo = dt(undoAt)
        w.history('undo')
        rows.push({
          width,
          size,
          select,
          drag,
          total,
          worker: round(r.time),
          search: round(r.searchMs),
          vote: round(r.voteMs),
          levels: r.levels,
          MiB: round((r.bytes + snap.peak) / 1048576),
          undo,
          redo,
        })
        snap.clear()
      }
      w.close(tab().doc.id)
    }
    return { rows, cancel }
  })
  console.log('BENCH37 ' + JSON.stringify(data))
  expect(data.rows.length).toBe(24)
  expect(data.rows.filter((r) => r.worker !== undefined).length).toBe(22)
})
