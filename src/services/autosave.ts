import { serialize } from '../engines/file/project/io'
import { useWorkspace, type Tab } from '../stores/workspace'
import { storage } from './storage/database'
import { refreshLibrary, storageError, summary, useLibrary } from './storage/library'
import { useSettings } from './storage/preferences'

let busy = false
let running: { session: string; controller: AbortController } | undefined
// Applying smart contents only changes the in-memory parent. Keep the last durable
// child snapshot until the root document has a replacement on disk or in IndexedDB.
const deferred = new Map<string, Map<string, string>>()
function retire(root: string) {
  const snapshots = deferred.get(root)
  if (!snapshots) return
  deferred.delete(root)
  for (const [id, stateId] of snapshots)
    void storage.removeSnapshot(id, stateId).then(refreshLibrary).catch(storageError)
}
function defer(tab: Tab, tabs: Tab[]) {
  const stateId =
    previous.get(tab.session) ??
    useLibrary.getState().recovery.find((r) => r.id === tab.session)?.stateId
  if (!stateId) return
  const seen = new Set<string>()
  let root = tab
  while (root.owner) {
    if (seen.has(root.session)) return
    seen.add(root.session)
    const parent = tabs.find((t) => t.session === root.owner!.parent)
    if (!parent) return
    root = parent
  }
  const queue = deferred.get(root.session) ?? new Map<string, string>()
  queue.set(tab.session, stateId)
  deferred.set(root.session, queue)
}
const previous = new Map<string, string>()
export function invalidateRecovery(session?: string) {
  if (running && (!session || running.session === session)) running.controller.abort()
  if (session) previous.delete(session)
  else {
    previous.clear()
    deferred.clear()
  }
}

async function backup(tab: Tab) {
  const { session, doc, stateId, view } = tab
  const controller = new AbortController()
  running = { session, controller }
  const { file, preview } = await serialize(doc, view, controller.signal)
  const latest = useWorkspace.getState().tabs.find((t) => t.session === session)
  if (
    controller.signal.aborted ||
    !latest?.doc.dirty ||
    latest.saving ||
    latest.stateId !== stateId
  )
    return
  await storage.put(
    'recovery',
    {
      ...summary(session, doc, preview, file.size),
      stateId,
      file,
      owner: tab.owner && {
        parent: tab.owner.parent,
        path: tab.owner.path,
        asset: tab.owner.asset,
        revision: tab.owner.revision,
      },
    },
    controller.signal,
  )
  if (!controller.signal.aborted) {
    previous.set(session, stateId)
    if (
      !tab.owner &&
      useWorkspace.getState().tabs.some((t) => t.session === session && t.stateId === stateId)
    )
      retire(session)
  }
  await refreshLibrary()
}
export async function saveRecoveryCopies() {
  if (busy) return false
  busy = true
  try {
    let count = 0
    for (const tab of useWorkspace.getState().tabs) {
      if (!tab.doc.dirty) continue
      if (tab.saving) return false
      await backup(tab)
      if (previous.get(tab.session) !== tab.stateId) return false
      count++
    }
    return count > 0
  } catch (error) {
    storageError(error)
    return false
  } finally {
    running = undefined
    busy = false
  }
}
export async function autosave() {
  if (busy || !useSettings.getState().seconds) return
  busy = true
  try {
    const sessions = useWorkspace.getState().tabs.map((t) => t.session)
    for (const session of sessions) {
      const tab = useWorkspace.getState().tabs.find((t) => t.session === session)
      if (
        !tab?.doc.dirty ||
        tab.saving ||
        previous.get(session) === tab.stateId ||
        !useSettings.getState().seconds
      )
        continue
      try {
        await backup(tab)
      } catch (e) {
        if (!running?.controller.signal.aborted) {
          if (e instanceof DOMException) storageError(e)
          else useLibrary.setState({ errors: ['failedAuto'] })
        }
      } finally {
        running = undefined
      }
    }
  } finally {
    busy = false
  }
}

export function watchChanges() {
  return useWorkspace.subscribe((state, old) => {
    if (state.tabs === old.tabs) return
    for (const tab of old.tabs) {
      const next = state.tabs.find((t) => t.session === tab.session)
      if (
        !next ||
        (tab.doc.dirty && !next.doc.dirty) ||
        (tab.savedId !== next.savedId && previous.get(tab.session) === next.savedId)
      ) {
        const applied = !!(tab.owner && next?.owner && next.owner.revision !== tab.owner.revision)
        if (applied) defer(tab, state.tabs)
        else if (!tab.owner && !next?.doc.dirty) retire(tab.session)
        const pending =
          applied ||
          (!next && !tab.doc.dirty && [...deferred.values()].some((v) => v.has(tab.session)))
        const exists =
          previous.has(tab.session) ||
          running?.session === tab.session ||
          useLibrary.getState().recovery.some((r) => r.id === tab.session)
        invalidateRecovery(tab.session)
        if (exists && !pending) {
          const id = useLibrary.getState().recovery.find((r) => r.id === tab.session)?.stateId
          if (id)
            void storage.removeSnapshot(tab.session, id).then(refreshLibrary).catch(storageError)
        }
      }
    }
  })
}

let skip = false
export const skipRecovery = () => {
  skip = true
}
export const allowRecoveryPrompt = () => !skip
