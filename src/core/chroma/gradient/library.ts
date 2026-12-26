import { z } from 'zod'
import { book } from './model'
export const library = z.strictObject({
  items: book,
  favorites: z.array(z.string()).max(512),
  recent: z.array(z.string()).max(24),
  trash: z.array(z.string()).max(256),
  imported: z.array(z.string()).max(256),
  folders: z.array(z.string().max(96)).max(128),
  revision: z.int().nonnegative(),
})
export type Library = z.infer<typeof library>
export const empty: Library = {
  items: [],
  favorites: [],
  recent: [],
  trash: [],
  imported: [],
  folders: [],
  revision: 0,
}
export function persist(next?: Library): Promise<Library> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('bara.gradients', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('books')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result,
        tx = db.transaction('books', next ? 'readwrite' : 'readonly'),
        store = tx.objectStore('books'),
        get = store.get('user')
      let result: Library
      get.onsuccess = () => {
        try {
          result = library.parse(get.result ?? empty)
          if (next) {
            if (result.revision !== next.revision) throw Error('Library changed · reopen')
            result = library.parse({ ...next, revision: next.revision + 1 })
            store.put(result, 'user')
          }
        } catch (e) {
          tx.abort()
          reject(e)
        }
      }
      tx.oncomplete = () => {
        db.close()
        resolve(result)
      }
      tx.onabort = () => {
        db.close()
        reject(tx.error ?? Error('storage'))
      }
    }
  })
}
