import { z } from 'zod'
import { bookSchema } from './graph'
const library = z.strictObject({
  items: z.array(bookSchema).max(128),
  revision: z.int().nonnegative(),
})
export type Library = z.infer<typeof library>
export const empty: Library = { items: [], revision: 0 }
export function persist(next?: Library): Promise<Library> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('bara.themes', 1)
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
