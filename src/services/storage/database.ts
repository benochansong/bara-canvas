export interface Summary {
  id: string
  name: string
  width: number
  height: number
  preview: Blob
  modifiedAt: number
  lastSavedAt: number | null
  at: number
  size: number
}
export interface Recent extends Summary {
  fileName: string
  handle?: FileSystemFileHandle
}
export interface Recovery extends Summary {
  file: Blob
  stateId: string
}
type Records = { recent: Recent; recovery: Recovery }
type Table = keyof Records
let connection: Promise<IDBDatabase> | undefined
function database() {
  if (!connection)
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('bara-canvas', 1)
      request.onupgradeneeded = () => {
        for (const name of ['recent', 'recovery'])
          request.result.createObjectStore(name, { keyPath: 'id' })
      }
      request.onsuccess = () => {
        const db = request.result
        db.onversionchange = () => {
          db.close()
          connection = undefined
        }
        resolve(db)
      }
      request.onerror = () => reject(request.error)
      request.onblocked = () => reject(new Error('storageError'))
    })
  return connection
}
async function transaction<T>(
  table: Table,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await database()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(table, mode)
    const req = fn(tx.objectStore(table))
    tx.oncomplete = () => resolve(req.result)
    tx.onabort = () => reject(tx.error)
  })
}
export const storage = {
  list: <K extends Table>(table: K) =>
    transaction<Records[K][]>(table, 'readonly', (store) => store.getAll()),
  put: <K extends Table>(table: K, value: Records[K]) =>
    transaction(table, 'readwrite', (store) => store.put(value)),
  remove: (table: Table, id: string) =>
    transaction(table, 'readwrite', (store) => store.delete(id)),
  clear: (table: Table) => transaction(table, 'readwrite', (store) => store.clear()),
}
