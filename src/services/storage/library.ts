import { z } from 'zod'
import { recordFault } from '../faults'
import { create } from 'zustand'
import type { RasterDocument } from '../../core/document/model'
import type { TextKey } from '../../i18n'
import { storage, type Recent, type Recovery, type Summary } from './database'
import { useSettings } from './preferences'

interface Library {
  recent: Recent[]
  recovery: Recovery[]
  errors: TextKey[]
  ready: boolean
}
export const useLibrary = create<Library>(() => ({
  recent: [],
  recovery: [],
  errors: [],
  ready: false,
}))
export function storageError(e: unknown) {
  const code =
    e instanceof DOMException && e.name === 'QuotaExceededError' ? 'quotaError' : 'storageError'
  recordFault(code, 'IndexedDB', e)
  useLibrary.setState((s) => ({ errors: [...new Set<TextKey>([...s.errors, code])] }))
}
export function summary(id: string, doc: RasterDocument, preview: Blob, size: number): Summary {
  const { name, width, height, lastSavedAt, modifiedAt } = doc
  return { id, name, width, height, lastSavedAt, modifiedAt, preview, size, at: Date.now() }
}
const summaryRecord = z.object({
  id: z.string().min(1),
  name: z.string(),
  width: z.int().positive(),
  height: z.int().positive(),
  size: z.number().nonnegative(),
  at: z.number(),
  modifiedAt: z.number(),
  lastSavedAt: z.number().nullable(),
  preview: z.instanceof(Blob),
})
const recentRecord = summaryRecord.extend({ fileName: z.string() })
const recoveryRecord = summaryRecord.extend({
  stateId: z.string().min(1),
  file: z.instanceof(Blob),
  owner: z
    .object({
      parent: z.string(),
      asset: z.string(),
      path: z.array(z.string()).max(32),
      revision: z.int(),
    })
    .optional(),
})
let refreshId = 0
export async function refreshLibrary() {
  const ticket = ++refreshId
  try {
    const [recent, recovery] = await Promise.all([storage.list('recent'), storage.list('recovery')])
    if (ticket !== refreshId) return
    const files = recent.filter((r) => recentRecord.safeParse(r).success)
    const backups = recovery.filter((r) => recoveryRecord.safeParse(r).success)
    if (files.length !== recent.length || backups.length !== recovery.length) {
      recordFault('qaDamaged', 'IndexedDB')
      useLibrary.setState((s) => ({ errors: [...new Set<TextKey>([...s.errors, 'qaDamaged'])] }))
    }
    useLibrary.setState({
      recent: files.sort((a, b) => b.at - a.at),
      recovery: backups.sort((a, b) => b.at - a.at),
      ready: true,
    })
  } catch (e) {
    storageError(e)
    useLibrary.setState({ ready: true })
  }
}
export async function trimRecent() {
  try {
    const recent = (await storage.list('recent')).sort((a, b) => b.at - a.at)
    for (const item of recent.slice(useSettings.getState().limit))
      await storage.remove('recent', item.id)
    await refreshLibrary()
  } catch (e) {
    storageError(e)
  }
}
export async function remember(
  doc: RasterDocument,
  preview: Blob,
  size: number,
  fileName: string,
  handle?: FileSystemFileHandle,
) {
  const entry = { ...summary(doc.projectId, doc, preview, size), fileName }
  try {
    try {
      await storage.put('recent', { ...entry, handle })
    } catch (e) {
      if (!handle) throw e
      await storage.put('recent', entry)
    }
    await trimRecent()
  } catch (e) {
    storageError(e)
  }
}
export async function removeRecord(table: 'recent' | 'recovery', id?: string) {
  try {
    if (id) await storage.remove(table, id)
    else await storage.clear(table)
    await refreshLibrary()
    return true
  } catch (e) {
    storageError(e)
    return false
  }
}
