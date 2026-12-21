import { catalog, initial, linked, type Catalog } from './catalog'
import { refs, validPixels, slots, type Asset, type Brush, type Assets } from './definition'
const store = 'vault'
const cache = new Map<string, Asset>()
let memory = 0
export const cachedBytes = () => memory
function drop(k: string) {
  const a = cache.get(k)
  if (a) {
    memory -= a.data.byteLength
    cache.delete(k)
  }
}
function cached(key: string, a: Asset) {
  drop(key)
  while (cache.size && memory + a.data.byteLength > 96 * 1024 ** 2) drop(cache.keys().next().value!)
  cache.set(key, a)
  memory += a.data.byteLength
  return a
}
function request<T>(r: IDBRequest<T>) {
  return new Promise<T>((ok, fail) => {
    r.onsuccess = () => ok(r.result)
    r.onerror = () => fail(r.error)
  })
}
export class Vault {
  recovered = false
  private db?: Promise<IDBDatabase>
  constructor(private name = 'bara.brushes') {}
  open() {
    if (!this.db) {
      const r = indexedDB.open(this.name, 1)
      r.onupgradeneeded = () => r.result.createObjectStore(store)
      this.db = request(r).catch((e) => {
        this.db = undefined
        throw e
      })
    }
    return this.db
  }
  async load() {
    const db = await this.open(),
      table = db.transaction(store).objectStore(store)
    const [s, keys] = await Promise.all([
      request(table.get('library')),
      request(table.getAllKeys()),
    ])
    if (!s) return initial()
    // The first unversioned local layout uses the same fields with default view preferences.
    const available = new Set(keys)
    function parse(input: unknown) {
      const data = catalog.parse(input)
      if ([...linked(data)].some((k) => !available.has('asset/' + k))) throw Error('missing')
      return data
    }
    try {
      return parse(s.version === undefined ? { ...initial(), ...s, version: 1 } : s)
    } catch (e) {
      if (s.version !== 1) throw e
      const fallback = await request(db.transaction(store).objectStore(store).get('recovery'))
      const saved = parse(fallback)
      this.recovered = true
      return saved
    }
  }
  async asset(id: string) {
    const key = this.name + '/' + id,
      hit = cache.get(key)
    if (hit) return cached(key, hit)
    const db = await this.open()
    const a = await request<Asset>(
      db
        .transaction(store)
        .objectStore(store)
        .get('asset/' + id),
    )
    if (!a || a.id !== id || !validPixels(a)) throw Error('missing')
    return cached(key, a)
  }
  async assets(b: Brush) {
    const out: Assets = {}
    for (const k of slots) {
      const id = b.assets[k]
      if (id) out[k] = await this.asset(id)
    }
    return out
  }
  async write(before: Catalog, next: Catalog, assets: Asset[], signal?: AbortSignal) {
    const used = linked(next),
      old = linked(before),
      added = new Map(assets.map((a) => [a.id, a]))
    if (
      assets.some((a) => !validPixels(a)) ||
      next.items.some((b) => refs(b).some((k) => !added.has(k) && !old.has(k)))
    )
      throw Error('missing')
    const db = await this.open()
    signal?.throwIfAborted()
    await new Promise<void>((ok, fail) => {
      const tx = db.transaction(store, 'readwrite'),
        table = tx.objectStore(store)
      const stop = () => {
        try {
          tx.abort()
        } catch {
          /* closed */
        }
      }
      signal?.addEventListener('abort', stop, { once: true })
      tx.oncomplete = () => {
        signal?.removeEventListener('abort', stop)
        ok()
      }
      tx.onabort = () => {
        signal?.removeEventListener('abort', stop)
        fail(tx.error ?? Error('cancel'))
      }
      try {
        table.put(next, 'library')
        if (before.items !== next.items || before.groups !== next.groups)
          table.put(next, 'recovery')
        for (const [id, a] of added) if (used.has(id) && !old.has(id)) table.add(a, 'asset/' + id)
        for (const id of old) if (!used.has(id)) table.delete('asset/' + id)
      } catch (e) {
        stop()
        fail(e)
      }
    })
    for (const id of old) if (!used.has(id)) drop(this.name + '/' + id)
    for (const a of assets) if (used.has(a.id) && !old.has(a.id)) cached(this.name + '/' + a.id, a)
  }
}
export const vault = new Vault()
