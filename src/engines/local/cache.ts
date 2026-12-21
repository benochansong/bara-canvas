import type { Bounds } from '../../core/types/geometry'
import type { Settings } from './model'

type Entry = { input: Uint8ClampedArray; result: Float32Array }
const bytes = (item: Entry) => item.input.byteLength + item.result.byteLength
function same(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}
// Repaint of an adjustment mask often reuses exactly the same backdrop.
// Compare the entire padded source. A provisional resource can mutate in place.
export class BackdropCache {
  private entries = new Map<string, Entry>()
  used = 0
  constructor(private limit = 32 * 1024 * 1024) {}
  get(
    id: string,
    box: Bounds,
    output: Bounds,
    s: Settings,
    input: Uint8ClampedArray,
    compute: () => Float32Array,
  ) {
    const key = JSON.stringify([id, box, output, s])
    const previous = this.entries.get(key)
    if (previous) {
      this.entries.delete(key)
      if (same(input, previous.input)) {
        this.entries.set(key, previous)
        return previous.result
      }
      this.used -= bytes(previous)
    }
    const result = compute()
    const entry = { input, result }
    if (bytes(entry) > this.limit) return result
    while (this.used + bytes(entry) > this.limit) {
      const [old, v] = this.entries.entries().next().value!
      this.used -= bytes(v)
      this.entries.delete(old)
    }
    this.entries.set(key, entry)
    this.used += bytes(entry)
    return result
  }
  clear() {
    this.entries.clear()
    this.used = 0
  }
}
export const backdrops = new BackdropCache()
