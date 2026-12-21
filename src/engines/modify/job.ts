import type { Execute } from '../color/tasks'
import type { Mask } from '../selection/mask'
import type { Plan, Seed, Matte, MatteOptions } from './settings'
import { process } from './pipeline'
import { correct } from './matte'
import { pause } from '../color/tasks'
export type Job = {
  session: string
  document: string
  selectionRevision: number
  settingsRevision: number
  mask?: Mask
  plan: Plan
  map: number
  seeds: Seed[]
  matte?: Matte
  options: MatteOptions
  width: number
  height: number
}
export type Result = { selection?: ReturnType<typeof process>; layer?: ReturnType<typeof correct> }
export const createModify = (): Execute<Job, Result> => async (q, read, progress, signal) => {
  await pause()
  signal.throwIfAborted()
  if (q.matte) {
    progress(0.05)
    const src = await read({ x: 0, y: 0, width: q.width, height: q.height })
    signal.throwIfAborted()
    progress(0.35)
    const layer = correct(src, q.matte, q.options, q.mask)
    progress(1)
    return { layer }
  }
  if (!q.mask?.count) throw Error('selError')
  return { selection: process(q.mask, q.plan, q.seeds, q.map, progress) }
}
