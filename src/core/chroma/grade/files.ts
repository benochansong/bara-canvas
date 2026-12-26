import { z } from 'zod'
import { gradeSchema } from './model'
const library = z.strictObject({
  items: z.array(gradeSchema).max(128),
  revision: z.int().nonnegative(),
})
export type Library = z.infer<typeof library>
export const empty: Library = { items: [], revision: 0 }
export function persist(next?: Library): Promise<Library> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('bara.grades', 1)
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

import type { Grade } from './model'
export const formats = ['bgrade', 'blook', 'blookpack'] as const
const container = z
  .strictObject({
    format: z.enum(formats),
    version: z.literal(1),
    items: z.array(gradeSchema).min(1).max(128),
  })
  .refine((f) => f.format === 'blookpack' || f.items.length === 1)
export function serialize(format: (typeof formats)[number], items: Grade[]) {
  const data = JSON.stringify(
    container.parse({
      format,
      version: 1,
      items: items.map((g) => (format === 'bgrade' ? g : { ...g, versions: [] })),
    }),
  )
  if (data.length > 32 * 1024 ** 2) throw Error('size')
  return data
}
export function deserialize(data: string) {
  if (data.length > 32 * 1024 ** 2) throw Error('size')
  return container.parse(JSON.parse(data)).items
}
