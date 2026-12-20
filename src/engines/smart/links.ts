import type { Asset, LinkState } from './model'
import { create } from 'zustand'
type Handle = FileSystemFileHandle & {
  queryPermission?: (p: { mode: 'read' }) => Promise<PermissionState>
  requestPermission?: (p: { mode: 'read' }) => Promise<PermissionState>
}
export const useLinks = create<Record<string, LinkState>>(() => ({}))
const openHandles = new Map<string, Handle>()
const stateKey = (a: Asset) => a.id + '-' + a.revision + '-' + a.updated
export function statusOf(a: Asset) {
  return useLinks.getState()[stateKey(a)] ?? 'CACHED'
}
export function setLink(a: Asset, state: LinkState) {
  useLinks.setState({ [stateKey(a)]: state })
}
async function store(key: string, handle?: Handle) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open('bara.smart.files', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('files')
    r.onerror = () => reject(r.error)
    r.onsuccess = () => resolve(r.result)
  })
  try {
    return await new Promise<Handle | undefined>((resolve, reject) => {
      const tx = db.transaction('files', handle ? 'readwrite' : 'readonly'),
        s = tx.objectStore('files'),
        q = handle ? s.put(handle, key) : s.get(key)
      tx.oncomplete = () => resolve(handle ?? q.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}
export async function attach(a: Asset, handle?: Handle) {
  if (!handle) {
    setLink(a, 'CACHED')
    return
  }
  openHandles.set(stateKey(a), handle)
  setLink(a, 'AVAILABLE')
  try {
    await store(stateKey(a), handle)
  } catch {
    /* A session handle remains usable without IndexedDB. */
  }
}
export function compare(a: Asset, file: File): LinkState {
  return a.modified === file.lastModified && a.bytes === file.size && a.filename === file.name
    ? 'AVAILABLE'
    : 'MODIFIED'
}
export async function inspectLink(a: Asset, request = false) {
  try {
    const key = stateKey(a)
    const handle = openHandles.get(key) ?? (await store(key))
    if (!handle) {
      setLink(a, 'CACHED')
      return
    }
    if (handle.queryPermission && (await handle.queryPermission({ mode: 'read' })) !== 'granted') {
      if (!request || (await handle.requestPermission?.({ mode: 'read' })) !== 'granted') {
        setLink(a, 'PERMISSION_REQUIRED')
        return
      }
    }
    const file = await handle.getFile()
    setLink(a, compare(a, file))
    return { file, handle }
  } catch (err) {
    const name = err instanceof DOMException ? err.name : ''
    setLink(
      a,
      name === 'NotFoundError'
        ? 'MISSING'
        : name === 'NotAllowedError'
          ? 'PERMISSION_REQUIRED'
          : 'ERROR',
    )
  }
}
export function clearOpenHandles() {
  openHandles.clear()
  useLinks.setState({}, true)
}
