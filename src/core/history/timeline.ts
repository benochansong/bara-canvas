import { apply, type Command } from '../commands/layers'
import type { RasterDocument } from '../document/model'

interface Step {
  command: Command
  beforeId: string
  afterId: string
}
export interface Timeline {
  selected: string[]
  doc: RasterDocument
  stateId: string
  savedId: string | null
  past: Step[]
  future: Step[]
}
export function begin(doc: RasterDocument): Timeline {
  const stateId = crypto.randomUUID()
  return {
    selected: [doc.activeLayerId],
    doc,
    stateId,
    savedId: doc.dirty ? null : stateId,
    past: [],
    future: [],
  }
}
export function execute(state: Timeline, command: Command): Timeline {
  const stateId = crypto.randomUUID()
  const step = { command, beforeId: state.stateId, afterId: stateId }
  return {
    ...state,
    stateId,
    selected: command.key === 'stack' ? command.after.selected : state.selected,
    doc: apply(state.doc, command, 'after', true),
    past: [...state.past, step],
    future: [],
  }
}
export function travel(state: Timeline, direction: 'undo' | 'redo'): Timeline {
  const { doc, past, future } = state
  const undo = direction === 'undo'
  const step = (undo ? past : future).at(-1)
  if (!step) return state
  const stateId = undo ? step.beforeId : step.afterId
  return {
    ...state,
    stateId,
    selected:
      step.command.key === 'stack'
        ? step.command[undo ? 'before' : 'after'].selected
        : state.selected,
    doc: apply(doc, step.command, undo ? 'before' : 'after', stateId !== state.savedId),
    past: undo ? past.slice(0, -1) : [...past, step],
    future: undo ? [...future, step] : future.slice(0, -1),
  }
}
export function markSaved<T extends Timeline>(current: T, snapshot: Timeline, time: number): T {
  return {
    ...current,
    savedId: snapshot.stateId,
    doc: {
      ...current.doc,
      lastSavedAt: time,
      savedRevision: snapshot.doc.revision,
      dirty: current.stateId !== snapshot.stateId,
    },
  }
}
