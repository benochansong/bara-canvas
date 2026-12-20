import { apply, type Command } from '../commands/layers'
import type { RasterDocument } from '../document/model'
export interface Timeline {
  doc: RasterDocument
  initiallyDirty: boolean
  past: Command[]
  future: Command[]
}
export function begin(doc: RasterDocument): Timeline {
  return { doc, initiallyDirty: doc.dirty, past: [], future: [] }
}
export function execute(state: Timeline, command: Command): Timeline {
  return {
    ...state,
    doc: apply(state.doc, command, 'after', true),
    past: [...state.past, command],
    future: [],
  }
}
export function travel(state: Timeline, direction: 'undo' | 'redo'): Timeline {
  const { doc, past, future, initiallyDirty } = state
  const undo = direction === 'undo'
  const command = (undo ? past : future).at(-1)
  if (!command) return state
  const nextPast = undo ? past.slice(0, -1) : [...past, command]
  return {
    ...state,
    doc: apply(doc, command, undo ? 'before' : 'after', initiallyDirty || nextPast.length > 0),
    past: nextPast,
    future: undo ? [...future, command] : future.slice(0, -1),
  }
}
