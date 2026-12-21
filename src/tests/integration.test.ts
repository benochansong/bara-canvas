import { test, expect, vi } from 'vitest'
import { Tasks } from '../engines/color/tasks'
import { at, alpha, build, combine, invert, pixels } from '../engines/selection/mask'
import { readPlane } from '../engines/selection/filters'
import { adapter, maskSchema } from '../engines/clipboard/mask'
import { selectionSchema } from '../engines/selection/persistence'

test('coverage operations retain every byte and distinguish final opacity', () => {
  const doc = { width: 256, height: 256 },
    b = { ...doc, x: 0, y: 0 }
  const a = pixels(doc, b, (x) => x),
    m = pixels(doc, b, (_, y) => y)
  const add = combine(a, m, 'add'),
    minus = combine(a, m, 'subtract'),
    intersect = combine(a, m, 'intersect'),
    inverse = invert(a)
  expect(combine(undefined, m, 'subtract').count).toBe(0)
  expect(combine(undefined, m, 'intersect').count).toBe(0)
  expect(combine(undefined, m, 'add')).toBe(m)
  expect(combine(a, m, 'replace')).toBe(m)
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      if (
        at(add, x, y) !== Math.max(x, y) ||
        at(minus, x, y) !== Math.min(x, 255 - y) ||
        at(intersect, x, y) !== Math.min(x, y) ||
        at(inverse, x, y) !== 255 - x ||
        alpha(x, y, true) !== Math.min(x, y) ||
        alpha(x, y, false) !== Math.round((x * y) / 255)
      )
        throw Error(x + ',' + y)
    }
  expect([alpha(128, 128, false), alpha(128, 128, true)]).toEqual([64, 128])
})
test('tile reads match point samples at document and partial-tile edges', () => {
  const doc = { width: 529, height: 294 }
  const m = build(doc, 77, (id, _x, _y, w, h) =>
    id === 1 ? 255 : id === 33 ? new Uint8Array(w * h).map((_, j) => j % 251) : undefined,
  )
  for (const [x, y] of [
    [-15, -2],
    [245, 249],
    [480, 238],
    [527, 290],
    [529, 294],
  ] as const) {
    const data = readPlane(m, x, y, 98, 80)
    expect(data.every((v, j) => v === at(m, x + (j % 98), y + Math.floor(j / 98)))).toBe(true)
  }
  expect(maskSchema.safeParse({ ...adapter(m), width: 528 }).success).toBe(false)
  const prev = { revision: 2, previous: m, previousAlphaSource: 'layer', saved: [] }
  expect(selectionSchema.parse(prev).previousAlphaSource).toBe('layer')
})
test('a rejected pixel read from a cancelled task cannot disconnect a replacement worker', async ({
  onTestFinished,
}) => {
  vi.stubGlobal('Worker', class {})
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
  const workers: Worker[] = []
  const tasks = new Tasks<number, number>(
    () => {
      const w = { postMessage: vi.fn(), terminate: vi.fn() } as unknown as Worker
      workers.push(w)
      return w
    },
    () => async () => -1,
  )
  const ask = (i: number, v: unknown) =>
    workers[i]!.onmessage!.call(workers[i]!, new MessageEvent('message', { data: v }))
  let fail!: (e: Error) => void
  const first = tasks
    .run(
      1,
      () =>
        new Promise((_, reject) => {
          fail = reject
        }),
    )
    .catch((e) => e.name)
  ask(0, { id: 1, ask: { x: 0, y: 0, width: 1, height: 1 } })
  const second = tasks.run(2, async () => {
    throw Error('unexpected read')
  })
  fail(Error('closed'))
  expect(await first).toBe('AbortError')
  ask(1, { id: 3, result: 73 })
  expect(await second).toBe(73)
  tasks.clear()
  expect(workers[1]!.terminate).toHaveBeenCalledTimes(1)
})
