import { type Region, type Stage, type Result, type Repair } from './model'
import { analyze } from './context'
import { search } from './search'
import { restore } from './restore'
export function* processRegion(region: Region): Generator<Stage, Result> {
  const ms = { hlAnalyze: 0, hlSearch: 0, hlMatch: 0, hlAdapt: 0, hlBlend: 0, hlApply: 0 }
  let time = performance.now()
  function clock(stage: Stage) {
    const t = performance.now()
    ms[stage] += t - time
    time = t
  }
  yield 'hlAnalyze'
  const c = analyze(region)
  clock('hlAnalyze')
  const find = search(region, c)
  let next = find.next()
  while (!next.done) {
    clock(next.value)
    yield next.value
    next = find.next()
  }
  clock('hlMatch')
  const { matches, evaluated, evaluationMs, pool } = next.value
  const repairs: Repair[] = []
  for (const candidate of matches) {
    const solve = restore(region, c, candidate, pool)
    let step = solve.next()
    while (!step.done) {
      clock(step.value)
      yield step.value
      step = solve.next()
    }
    clock('hlBlend')
    repairs.push(step.value)
  }
  const bytes =
    region.field.data.byteLength +
    (region.manual?.data.byteLength ?? 0) +
    region.mask.byteLength +
    repairs.reduce(
      (n, r) =>
        n +
        r.coverage.byteLength +
        r.rgb.byteLength +
        r.confidence.byteLength +
        r.thumbnail.byteLength,
      0,
    )
  return { repairs, ms, samples: c.points.length, evaluated, evaluationMs, bytes }
}
export type Ticket = {
  taskId: number
  sessionId: string
  documentId: string
  sourceLayerId: string
  targetLayerId: string
  sourceRevision: string
  targetRevision: string
  strokeId: string
}
export type Work = { ticket: Ticket; region: Region }
export type Reply = { taskId: number; stage?: Stage; result?: Result; error?: string }
export async function runRegion(
  region: Region,
  progress: (s: Stage) => void,
  signal: AbortSignal,
  worker = false,
) {
  const it = processRegion(region)
  let last: Stage | undefined,
    time = performance.now()
  while (true) {
    if (signal.aborted) throw Error('hlCancelled')
    const step = it.next()
    if (step.done) return step.value
    if (last !== step.value) {
      last = step.value
      progress(last)
    }
    if (!worker && performance.now() - time >= 8) {
      await new Promise((r) => setTimeout(r, 0))
      time = performance.now()
    }
  }
}
