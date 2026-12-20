import { current, useWorkspace, type Tab } from '../stores/workspace'
import { historyDialog, useHistoryUI } from '../stores/history'
import {
  fromSnapshot,
  restoreSnapshot,
  takeSnapshot,
  type Snapshot,
} from '../core/history/snapshots'
import { requireLayer } from '../core/layer/tree'
import { jump } from '../core/history/timeline'
import { imageIds, resources } from './resources'

export function startWork(tab: Tab, id: string) {
  const active = current(useWorkspace.getState())
  requireLayer(
    active?.session === tab.session && active.stateId === tab.stateId && !active.pending,
    'historyError',
  )
  useWorkspace.getState().patch(tab.session, (t) => ({ ...t, pending: id, transaction: 'Active' }))
}
export function endWork(tab: Tab, id: string, done: boolean) {
  useWorkspace
    .getState()
    .patch(tab.session, (t) =>
      t.pending !== id
        ? t
        : { ...t, pending: undefined, transaction: done ? 'Committed' : 'RolledBack' },
    )
}
export function capture(tab: Tab, name: string, copy?: Snapshot) {
  const snapshot = takeSnapshot(tab, name, copy)
  useWorkspace
    .getState()
    .maintain(tab.session, (t) => ({ ...t, barrier: true, snapshots: [...t.snapshots, snapshot] }))
  return snapshot
}
export function restore(tab: Tab, snapshot: Snapshot) {
  for (const id of imageIds(snapshot.doc)) requireLayer(resources.has(id), 'historyError')
  const command = restoreSnapshot(tab, snapshot)
  if (command) requireLayer(useWorkspace.getState().record(tab.session, command), 'historyError')
}
export function newFromSnapshot(snapshot: Snapshot) {
  const doc = fromSnapshot(snapshot)
  for (const id of imageIds(doc)) requireLayer(resources.has(id), 'historyError')
  for (const id of imageIds(doc)) resources.retain(id)
  useWorkspace.getState().add(doc)
}
export function openHistory() {
  useWorkspace.setState({ dock: true })
  useHistoryUI.setState({ active: 'history' })
  historyDialog()
}
export async function navigate(tab: Tab, cursor: number) {
  const state = useWorkspace.getState()
  if (tab.pending || current(state)?.historyId !== tab.historyId) return
  if (Math.abs(cursor - tab.past.length) < 80) {
    state.jumpTo(cursor)
    return
  }
  const id = crypto.randomUUID()
  startWork(tab, id)
  let done = false
  try {
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
    const t = current(useWorkspace.getState())
    if (t?.pending !== id || t.historyId !== tab.historyId || t.baseId !== tab.baseId) return
    const result = jump(t, cursor)
    state.patch(tab.session, () => ({ ...result, solo: undefined, previewOpacity: undefined }))
    done = true
  } finally {
    endWork(tab, id, done)
  }
}
