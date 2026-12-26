import { z } from 'zod'
import { settings, visuals, layout, roiSchema, defaults, look, entire } from './model'
export const preset = z.object({
  options: settings,
  look: visuals,
  region: roiSchema,
  name: z.string().max(100),
})
export type Preset = z.infer<typeof preset>
const base = { version: z.literal(1) }
export const formats = ['bscope', 'bscopepack', 'bscopelayout'] as const
export const archive = z.discriminatedUnion('format', [
  z.object({ ...base, format: z.literal('bscope'), item: preset }),
  z.object({ ...base, format: z.literal('bscopepack'), items: z.array(preset).max(64) }),
  z.object({ ...base, format: z.literal('bscopelayout'), layout }),
])
export const initial: Preset = { options: defaults, look, region: entire, name: 'Studio' }
const library = z.object({ user: preset, items: z.array(preset).max(64) })
export type Library = z.infer<typeof library>
export async function store(next?: Library) {
  const data = next && library.parse(next)
  return new Promise<Library>((resolve, reject) => {
    const open = indexedDB.open('bara.scopes', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('preferences')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result,
        tx = db.transaction('preferences', data ? 'readwrite' : 'readonly'),
        s = tx.objectStore('preferences')
      if (data) s.put(data, 'v1')
      const req = s.get('v1')
      tx.oncomplete = () => {
        db.close()
        const r = library.safeParse(req.result ?? { user: initial, items: [] })
        if (r.success) resolve(r.data)
        else reject(Error('data'))
      }
      tx.onabort = () => {
        db.close()
        reject(tx.error)
      }
    }
  })
}
