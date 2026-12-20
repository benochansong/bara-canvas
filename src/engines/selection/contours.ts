import { at, walk, type Mask } from './mask'
export type Edge = [number, number, number, number]
const cache = new WeakMap<Mask, Edge[]>()
export function remember(m: Mask, edges: Edge[]) {
  cache.set(m, edges)
}
// Each pixel owns its left and upper edges. The last row and column also own the document boundary.
export function contours(m: Mask) {
  const cached = cache.get(m)
  if (cached) return cached
  const lines: Edge[] = []
  if (m.peak < 128) return lines
  const emit = (x: number, y: number, u: number, v: number) => {
    if (lines.length < 250000) lines.push([x, y, u, v])
  }
  walk(m, (i, x, y, w, h) => {
    const t = m.tiles[i] ?? m.base,
      flat = typeof t === 'number'
    if (lines.length >= 250000) return
    for (let axis = 0; axis < 2; axis++) {
      const n = axis ? w : h,
        l = axis ? h : w,
        limit = axis ? m.width : m.height,
        start = axis ? x : y
      const draw = (k: number, a: number, b: number) =>
        axis ? emit(x + k, y + a, x + k, y + b) : emit(x + a, y + k, x + b, y + k)
      function scan(k: number) {
        let a = -1
        for (let j = 0; j <= l; j++) {
          const u = x + (axis ? k : j),
            v = y + (axis ? j : k)
          const diff = j < l && at(m, u, v) >= 128 !== at(m, u - axis, v - 1 + axis) >= 128
          if (diff && a < 0) a = j
          if (!diff && a >= 0) {
            draw(k, a, j)
            a = -1
          }
        }
      }
      scan(0)
      if (!flat) for (let k = 1; k < n && lines.length < 250000; k++) scan(k)
      if (start + n === limit) scan(n)
    }
  })
  cache.set(m, lines)
  return lines
}
