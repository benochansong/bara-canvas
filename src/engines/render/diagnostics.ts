import { cache } from './cache'
import type { RenderResult } from './types'
export interface Metrics extends RenderResult {
  backend: string
  count: number
  full: number
  partials: number
  ms: number
  last: number
  interval: number | null
  hits: number
  misses: number
  bytes: number
  tiles: number
  composites: number
}
const values = new Map<string, Metrics>()
const listeners = new Set<() => void>()
export const diagnostics = {
  get: (session: string) => values.get(session),
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
  record(
    session: string,
    backend: string,
    result: RenderResult,
    start: number,
    hits: number,
    misses: number,
  ) {
    const last = values.get(session)
    const current = cache.stats(session)
    values.set(session, {
      ...result,
      backend,
      count: (last?.count ?? 0) + 1,
      full: (last?.full ?? 0) + Number(!result.partial),
      partials: (last?.partials ?? 0) + Number(result.partial),
      ms: performance.now() - start,
      last: start,
      interval: last && start - last.last < 300 ? start - last.last : null,
      hits: (last?.hits ?? 0) + hits,
      misses: (last?.misses ?? 0) + misses,
      bytes: current.bytes,
      tiles: current.tiles,
      composites: (last?.composites ?? 0) + result.compositions,
    })
    for (const listener of listeners) listener()
  },
  remove(session: string) {
    values.delete(session)
  },
}
