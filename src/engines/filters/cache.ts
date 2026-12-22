import type { Layer } from '../../core/layer/model'
import type { Stack } from './model'
import { frame, stage, combine } from './engine'
import type { Bytes } from './blur'
const ids = new WeakMap<object, number>()
let token = 0
export function identity(v?: object) {
  if (!v) return 0
  if (!ids.has(v)) ids.set(v, ++token)
  return ids.get(v)!
}
export const sourceKey = (l: Layer) => l.resourceId + '/' + JSON.stringify(l.smart?.filters)
export const keyFor = (source: string, s: Stack) => source + '@' + identity(s)
const cache = new Map<string, Bytes>()
export const stats = { bytes: 0, hits: 0, stages: 0, limit: 128 * 1024 ** 2 }
export function remember(key: string, data: Bytes) {
  if (data.byteLength > stats.limit) return
  const prior = cache.get(key)
  if (prior) stats.bytes -= prior.byteLength
  cache.delete(key)
  for (const [k, v] of cache) {
    if (stats.bytes + data.byteLength <= stats.limit && cache.size < 100) break
    cache.delete(k)
    stats.bytes -= v.byteLength
  }
  cache.set(key, data)
  stats.bytes += data.byteLength
}
export function clearFilters() {
  cache.clear()
  stats.bytes = 0
}
export function calculate(source: string, stack: Stack, bytes: Bytes, width: number) {
  const key = keyFor(source, stack),
    saved = cache.get(key)
  if (saved) {
    stats.hits++
    return saved
  }
  const p = frame(bytes, width)
  const enabled = stack.filters.filter((f) => f.enabled && f.opacity)
  let prefix = source,
    data = bytes,
    first = 0
  const keys = enabled.map((f) => (prefix += '/' + identity(f)))
  for (let i = keys.length - 1; i >= 0; i--) {
    const hit = cache.get(keys[i]!)
    if (hit) {
      stats.hits++
      data = hit
      first = i + 1
      break
    }
  }
  for (let i = first; i < enabled.length; i++) {
    stats.stages++
    data = stage({ ...p, data }, enabled[i]!)
    remember(keys[i]!, data)
  }
  const output = combine(p, stack, data)
  if (stack.mask || stack.vector) remember(key, output)
  return output
}
export function applyStack(g: CanvasRenderingContext2D, source: string, stack?: Stack) {
  if (!stack?.enabled || !stack.filters.some((f) => f.enabled && f.opacity)) return
  const { width, height } = g.canvas
  const original = g.getImageData(0, 0, width, height)
  const result = calculate(source, stack, original.data, width)
  original.data.set(result)
  g.putImageData(original, 0, 0)
}
