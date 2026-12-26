import { z } from 'zod'
import { bookSchema, check, type Palette } from './model'
export const views = ['Compact', 'Small', 'Medium', 'Large', 'List', 'Strip', 'Cards'] as const
export const sorts = [
  'Manual',
  'Name',
  'Created',
  'Recent',
  'Frequency',
  'Hue',
  'Chroma',
  'Lightness',
  'Brightness',
  'Alpha',
  'Space',
  'Role',
  'Distance',
] as const
export const fields = [
  'Name',
  'HEX',
  'RGB',
  'HSL',
  'OKLCH',
  'Alpha',
  'Favorite',
  'Lock',
  'Role',
] as const
export const options = z.strictObject({
  view: z.enum(views),
  size: z.int().min(44).max(340),
  sort: z.enum(sorts),
  reverse: z.boolean(),
  fields: z.array(z.enum(fields)).max(9),
})
export type Preferences = z.infer<typeof options>
export const defaults: Preferences = {
  view: 'Medium',
  size: 132,
  sort: 'Manual',
  reverse: false,
  fields: ['Name', 'HEX', 'Favorite', 'Lock'],
}
export const state = z.strictObject({
  version: z.literal(1),
  user: bookSchema.refine((a) => a.every((p) => p.scope === 'user')),
  prefs: options,
  stars: z.array(z.string().max(200)).max(10000),
  usage: z.record(z.string().max(200), z.tuple([z.int().nonnegative(), z.int().nonnegative()])),
})
export type Data = z.infer<typeof state>
export const empty = (user: Palette[] = []): Data => ({
  user,
  prefs: defaults,
  version: 1,
  stars: [],
  usage: {},
})
export function migrate(d: unknown) {
  if (d && typeof d === 'object' && 'version' in d && d.version === 0 && 'user' in d)
    return state.parse({ ...empty(), user: d.user })
  return state.parse(d)
}
export type Timeline = { past: Data[]; now: Data; future: Data[] }
export const start = (now: Data): Timeline => ({ now, past: [], future: [] })
export function advance(t: Timeline, x: Data | 'undo' | 'redo'): Timeline {
  const { past, now, future } = t
  if (x === 'undo')
    return past.length
      ? {
          past: past.slice(0, -1),
          now: { ...past.at(-1)!, prefs: now.prefs, usage: now.usage },
          future: [now, ...future],
        }
      : t
  if (x === 'redo')
    return future.length
      ? {
          past: [...past, now],
          now: { ...future[0]!, prefs: now.prefs, usage: now.usage },
          future: future.slice(1),
        }
      : t
  return { past: [...past.slice(-29), now], now: x, future: [] }
}
function request<T>(r: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
export class Database {
  private database?: Promise<IDBDatabase>
  private revision = -1
  recovered = false
  constructor(private name = 'bara.chroma.library') {}
  open() {
    if (!this.database) {
      const r = indexedDB.open(this.name, 1)
      r.onupgradeneeded = () => r.result.createObjectStore('colors')
      this.database = request(r).catch((e) => {
        this.database = undefined
        throw e
      })
    }
    return this.database
  }
  async load(initial: Data) {
    const db = await this.open(),
      s = db.transaction('colors').objectStore('colors')
    const [rev, row, backup] = await Promise.all([
      request(s.get('revision')),
      request(s.get('data')),
      request(s.get('backup')),
    ])
    this.revision = rev ?? 0
    if (!row && !rev) return initial
    try {
      return migrate(row)
    } catch {
      if (row?.version > 1) throw Error('version')
      const value = migrate(backup)
      this.recovered = true
      return value
    }
  }
  async save(previous: Data, next: Data) {
    const db = await this.open()
    check(this.revision >= 0)
    state.parse(next)
    const txn = db.transaction('colors', 'readwrite'),
      table = txn.objectStore('colors')
    return new Promise<void>((resolve, reject) => {
      let reason: unknown
      const r = table.get('revision')
      r.onsuccess = () => {
        try {
          if ((r.result ?? 0) !== this.revision) throw Error('conflict')
          table.put(previous, 'backup')
          table.put(next, 'data')
          table.put(this.revision + 1, 'revision')
        } catch (e) {
          reason = e
          txn.abort()
        }
      }
      txn.onabort = () => reject(reason ?? txn.error)
      txn.oncomplete = () => {
        this.revision++
        resolve()
      }
    })
  }
}
