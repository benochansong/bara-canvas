import type { Settings } from './settings'
import { unit } from '../blend/math'
type Shape = Pick<Settings, 'hardness' | 'angle' | 'roundness'>
// A radial lookup keeps memory independent of the footprint, including 5000px tips.
const intervals = 2048
function makeTip(s: Shape, size: number) {
  const angle = (s.angle * Math.PI) / 180,
    c = Math.cos(angle),
    t = Math.sin(angle),
    r = size / 2,
    q = s.roundness / 100
  const inner = (r * s.hardness) / 100,
    outer = r + 0.5,
    table = new Float32Array(intervals + 1)
  for (let i = 0; i <= intervals; i++) {
    const d = (i * outer) / intervals
    const v = unit((outer - d) / Math.max(1, outer - inner))
    table[i] = v * v * (3 - 2 * v)
  }
  const norm = intervals / outer
  return {
    xRadius: Math.hypot(c * r, t * r * q) + 1,
    yRadius: Math.hypot(t * r, c * r * q) + 1,
    sample(dx: number, dy: number) {
      const x = dx * c + dy * t,
        y = (dy * c - dx * t) / q,
        d2 = x * x + y * y
      if (d2 >= outer * outer) return 0
      // At very large radii the one-pixel transition is narrower than a table step.
      if (outer > intervals && outer - inner < 4) {
        const z = unit((outer - Math.sqrt(d2)) / Math.max(1, outer - inner))
        return z * z * (3 - 2 * z)
      }
      const n = Math.sqrt(d2) * norm
      const i = n | 0,
        a = table[i]!
      return a + ((table[i + 1] ?? 0) - a) * (n - i)
    },
    table,
  }
}
export class TipCache {
  private entries = new Map<string, ReturnType<typeof makeTip>>()
  hits = 0
  misses = 0
  constructor(private limit = 128) {}
  get(s: Shape, size: number) {
    const key = [size.toFixed(3), s.hardness, s.roundness, s.angle].join('/')
    let value = this.entries.get(key)
    if (value) {
      this.hits++
      this.entries.delete(key)
    } else {
      this.misses++
      value = makeTip(s, Math.round(size * 1000) / 1000)
      if (this.entries.size >= this.limit) this.entries.delete(this.entries.keys().next().value!)
    }
    this.entries.set(key, value)
    return value
  }
  get bytes() {
    return this.entries.size * (intervals + 1) * 4
  }
  clear() {
    this.entries.clear()
    this.hits = this.misses = 0
  }
}
export const cache = new TipCache()
