import type { Command, EditState } from '../commands/layers'
import type { RasterDocument } from '../document/model'
import { requireLayer } from '../layer/tree'
import { defaults, usage, trimHistory, type Limits } from './memory'
import type { Snapshot } from './snapshots'
import type { TransactionState } from '../commands/transaction'

export interface Step {
  command: Command
  beforeId: string
  afterId: string
  cost: number
}
export interface Timeline extends EditState {
  historyId: string
  initialId: string
  baseId: string
  stateId: string
  savedId: string | null
  past: Step[]
  future: Step[]
  limits: Limits
  overBudget: boolean
  cleanups: number
  snapshots: Snapshot[]
  barrier: boolean
  historyRevision: number
  timings: Partial<Record<'command' | 'undo' | 'redo', number>>
  transaction: TransactionState
  pending?: string
}
export function begin(doc: RasterDocument, limits = defaults): Timeline {
  const stateId = crypto.randomUUID()
  return {
    selected: [doc.activeLayerId],
    doc,
    historyId: crypto.randomUUID(),
    initialId: stateId,
    baseId: stateId,
    stateId,
    savedId: doc.dirty ? null : stateId,
    past: [],
    future: [],
    snapshots: [],
    limits,
    overBudget: false,
    cleanups: 0,
    barrier: true,
    historyRevision: 0,
    timings: {},
    transaction: 'Idle',
  }
}
function updated(t: Timeline, result: EditState, stateId: string) {
  return {
    selected: result.selected,
    stateId,
    historyRevision: t.historyRevision + 1,
    doc: {
      ...result.doc,
      revision: t.doc.revision + 1,
      modifiedAt: Date.now(),
      dirty: stateId !== t.savedId,
    },
  }
}
export function execute<T extends Timeline>(t: T, command: Command): T {
  const start = performance.now()
  const result = command.execute(t)
  const last = t.past.at(-1)
  const combine =
    last &&
    !t.barrier &&
    !t.future.length &&
    t.stateId !== t.savedId &&
    last.command.canMerge(command)
  const recorded = combine ? last.command.mergeWith(command, t) : command
  const stateId = crypto.randomUUID()
  const step: Step = {
    command: recorded,
    beforeId: combine ? last.beforeId : t.stateId,
    afterId: stateId,
    cost: recorded.estimateMemoryUsage(),
  }
  const next = trimHistory(
    {
      ...t,
      ...updated(t, result, stateId),
      past: [...(combine ? t.past.slice(0, -1) : t.past), step],
      future: [],
      barrier: false,
    },
    t.limits,
    true,
  )
  return { ...next, timings: { ...t.timings, command: performance.now() - start } }
}
export const entries = (t: Timeline) => [...t.past, ...t.future.slice().reverse()]
export function jump<T extends Timeline>(t: T, cursor: number): T {
  const start = performance.now(),
    total = t.past.length + t.future.length
  requireLayer(Number.isInteger(cursor) && cursor >= 0 && cursor <= total, 'historyError')
  if (cursor === t.past.length) return t
  const list = entries(t)
  let result: EditState = t,
    id = t.stateId
  const undo = cursor < t.past.length
  for (let i = t.past.length; i !== cursor; i += undo ? -1 : 1) {
    const step = list[undo ? i - 1 : i]!
    requireLayer(id === (undo ? step.afterId : step.beforeId), 'historyError')
    result = undo ? step.command.undo(result) : step.command.redo(result)
    id = undo ? step.beforeId : step.afterId
  }
  return {
    ...t,
    ...updated(t, result, id),
    past: list.slice(0, cursor),
    future: list.slice(cursor).reverse(),
    barrier: true,
    timings: { ...t.timings, [undo ? 'undo' : 'redo']: performance.now() - start },
  }
}
export function travel<T extends Timeline>(t: T, direction: 'undo' | 'redo'): T {
  return jump(
    t,
    direction === 'undo'
      ? Math.max(0, t.past.length - 1)
      : t.past.length + Math.min(1, t.future.length),
  )
}
export type Cleanup = 'clearHistory' | 'clearRedo' | 'clearSnapshots' | 'deleteSnapshot' | 'purge'
export function cleared<T extends Timeline>(t: T, key: Cleanup, id?: string): T {
  const all = key === 'clearHistory'
  const next = {
    ...t,
    barrier: true,
    cleanups: t.cleanups + 1,
    baseId: all ? t.stateId : t.baseId,
    past: all ? [] : t.past,
    future: all || key === 'clearRedo' ? [] : t.future,
    snapshots:
      key === 'clearSnapshots'
        ? []
        : key === 'deleteSnapshot'
          ? t.snapshots.filter((s) => s.id !== id)
          : t.snapshots,
  }
  return key === 'purge'
    ? trimHistory(next)
    : { ...next, overBudget: usage(next).bytes > next.limits.bytes }
}
export function markSaved<T extends Timeline>(current: T, snapshot: Timeline, time: number): T {
  return {
    ...current,
    savedId: snapshot.stateId,
    barrier: true,
    doc: {
      ...current.doc,
      lastSavedAt: time,
      savedRevision: snapshot.doc.revision,
      dirty: current.stateId !== snapshot.stateId,
    },
  }
}
