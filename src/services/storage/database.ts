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
  owner?: Omit<NonNullable<import('../../stores/workspace').Tab['owner']>, 'source'>
  file: Blob
  stateId: string
}
type Records = { recent: Recent; recovery: Recovery }
type Table = keyof Records
let connection: Promise<IDBDatabase> | undefined
function database() {
  if (!connection)
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      let blocked = false
      const request = indexedDB.open('bara-canvas', 1)
      request.onupgradeneeded = () => {
        for (const name of ['recent', 'recovery'])
          request.result.createObjectStore(name, { keyPath: 'id' })
      }
      request.onsuccess = () => {
        const db = request.result
        if (blocked) {
          db.close()
          return
        }
        db.onclose = db.onversionchange = () => {
          db.close()
          connection = undefined
        }
        resolve(db)
      }
      request.onerror = () => reject(request.error)
      request.onblocked = () => {
        blocked = true
        reject(new Error('storageError'))
      }
    }).catch((error) => {
      connection = undefined
      throw error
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
// Some WebKit profiles support structured cloning of ArrayBuffers but reject Blob writes.
type Packed = { preview: ArrayBuffer; previewType: string; file?: ArrayBuffer; fileType?: string }
function unpack<K extends Table>(value: Records[K] | Packed): Records[K] {
  if ('previewType' in value && value.preview instanceof ArrayBuffer) {
    const { preview, previewType, file, fileType, ...fields } = value
    return {
      ...fields,
      preview: new Blob([preview], { type: previewType }),
      ...(file ? { file: new Blob([file], { type: fileType }) } : {}),
    } as Records[K]
  }
  return value as Records[K]
}
async function put<K extends Table>(table: K, value: Records[K], signal?: AbortSignal) {
  const write = (record: Records[K] | Packed) =>
    transaction(table, 'readwrite', (store) => {
      signal?.throwIfAborted()
      return store.put(record)
    })
  try {
    return await write(value)
  } catch (e) {
    if (!(e instanceof DOMException && e.name === 'UnknownError')) throw e
    signal?.throwIfAborted()
    const packed = {
      ...value,
      preview: await value.preview.arrayBuffer(),
      previewType: value.preview.type,
      ...('file' in value
        ? { file: await value.file.arrayBuffer(), fileType: value.file.type }
        : {}),
    }
    return write(packed as Packed)
  }
}
// Compare and remove inside a single transaction so a newer recovery is never deleted.
async function removeSnapshot(session: string, stateId: string) {
  const db = await database()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('recovery', 'readwrite')
    const store = tx.objectStore('recovery')
    const request = store.get(session)
    request.onsuccess = () => {
      if (request.result?.stateId === stateId) store.delete(session)
    }
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
  })
}
export const storage = {
  removeSnapshot,
  list: <K extends Table>(table: K) =>
    transaction<(Records[K] | Packed)[]>(table, 'readonly', (store) => store.getAll()).then(
      (rows) => rows.map(unpack<K>),
    ),
  put,
  remove: (table: Table, id: string) =>
    transaction(table, 'readwrite', (store) => store.delete(id)),
  clear: (table: Table) => transaction(table, 'readwrite', (store) => store.clear()),
}
