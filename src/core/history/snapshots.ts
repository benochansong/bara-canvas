import { forkLinks } from '../layer/links'
import { Command, type EditState } from '../commands/layers'
import { requireLayer } from '../layer/tree'
import type { Timeline } from './timeline'
export interface Snapshot extends EditState {
  id: string
  sourceId: string
  createdAt: number
  name: string
  cost: number
}
export function nextName(t: Timeline) {
  let n = 1
  const names = new Set(t.snapshots.map((s) => s.name))
  while (names.has('Snapshot ' + n)) n++
  return 'Snapshot ' + n
}
export function takeSnapshot(t: Timeline, name: string, copy?: Snapshot): Snapshot {
  requireLayer(
    name.trim() && name.trim().length <= 128 && (!copy || copy.doc.id === t.doc.id),
    'historyError',
  )
  const { doc, selected } = copy ?? t
  return {
    doc,
    selected: selected.slice(),
    name: name.trim(),
    createdAt: Date.now(),
    id: crypto.randomUUID(),
    sourceId: copy?.sourceId ?? t.stateId,
    cost:
      384 + JSON.stringify(doc.comps ?? []).length * 2 + doc.layers.length * 320 + name.length * 2,
  }
}
export function restoreSnapshot(t: Timeline, s: Snapshot) {
  requireLayer(s.doc.id === t.doc.id, 'historyError')
  if (
    t.doc.links === s.doc.links &&
    t.doc.comps === s.doc.comps &&
    t.doc.activeComp === s.doc.activeComp &&
    t.doc.layers === s.doc.layers &&
    t.doc.name === s.doc.name &&
    t.doc.resolution === s.doc.resolution &&
    t.doc.width === s.doc.width &&
    t.doc.height === s.doc.height
  )
    return
  return new Command('restoreSnapshot', t, s)
}
export function fromSnapshot(s: Snapshot) {
  const now = Date.now()
  return {
    ...forkLinks(s.doc),
    id: crypto.randomUUID(),
    projectId: crypto.randomUUID(),
    name: s.name,
    createdAt: now,
    modifiedAt: now,
    lastSavedAt: null,
    revision: 1,
    savedRevision: null,
    dirty: true,
  }
}
