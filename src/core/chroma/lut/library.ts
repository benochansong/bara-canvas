import { z } from 'zod'
import { lutSchema } from './model'
const library = z.strictObject({
  items: z
    .array(
      z.strictObject({
        id: z.union([z.uuid(), z.string().regex(/^import\/[0-9a-f-]{36}$/)]),
        folder: z.string().max(128),
        deleted: z.boolean(),
        value: lutSchema,
      }),
    )
    .max(256),
  stars: z.array(z.string().max(256)).max(600),
  recent: z.array(z.string().max(256)).max(32),
  folders: z.array(z.string().max(128)).max(128),
  revision: z.int().nonnegative(),
})
export type Library = z.infer<typeof library>
export const empty: Library = { items: [], stars: [], recent: [], folders: [], revision: 0 }
export function persist(next?: Library): Promise<Library> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('bara.luts', 1)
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
