import type { Bounds, Size } from '../../core/types/geometry'
import { at, build, disjoint, tile, type Mask } from '../selection/mask'
import { feather } from '../selection/filters'
import { scanline } from '../wand/fill'
import type { Options } from './settings'
export function grow(a: Uint8Array, w: number, seeds: Int16Array, sign: number) {
  for (let i = 0; i < a.length; i++) {
    const s = sign * seeds[i]!
    if (s >= 192) a[i] = 1
    if (s <= -192) a[i] = 0
  }
  for (let i = 0; i < a.length; i++)
    if (a[i] === 1 && sign * seeds[i]! >= 128) scanline(a, w, false, i)
  for (let i = 0; i < a.length; i++) if (a[i] !== 255) a[i] = 0
  return a
}
export function trimap(a: Uint8Array, w: number) {
  const m = a.slice()
  for (let i = 0; i < a.length; i++)
    if (
      (i % w && a[i - 1] !== a[i]) ||
      (i % w !== w - 1 && a[i + 1] !== a[i]) ||
      (i >= w && a[i - w] !== a[i]) ||
      (i + w < a.length && a[i + w] !== a[i])
    )
      m[i] = 128
  return m
}
export function tidy(a: Uint8Array, w: number, seeds: Int16Array, sign: number, o: Options) {
  if (!o.minimum && !o.largest && !o.holes) return
  const visited = new Uint8Array(a.length)
  let queue = new Uint32Array(2048)
  const largest: { index: number; size: number; lock: boolean }[] = []
  for (let k = 0; k < a.length; k++) {
    if (visited[k] || (!a[k] && !o.holes)) continue
    let count = 1,
      lock = false,
      rim = false
    queue[0] = k
    visited[k] = 1
    for (let j = 0; j < count; j++) {
      const i = queue[j]!,
        x = i % w
      if (seeds[i]! * sign * (a[k] ? 1 : -1) >= 128) lock = true
      if (!x || x === w - 1 || i < w || i >= a.length - w) rim = true
      for (const v of [i - w, i + w, x ? i - 1 : -1, x === w - 1 ? -1 : i + 1]) {
        if (a[v] !== a[k] || visited[v]) continue
        if (count === queue.length) {
          const q = new Uint32Array(count * 2)
          q.set(queue)
          queue = q
        }
        queue[count++] = v
        visited[v] = 1
      }
    }
    if (a[k] && o.largest) largest.push({ index: k, size: count, lock })
    if (!lock && (a[k] ? count < o.minimum : !rim && count <= o.holes)) {
      const value = a[k] ? 0 : 255
      for (let j = 0; j < count; j++) a[queue[j]!] = value
    }
  }
  if (o.largest && largest.length > 1) {
    const max = largest.reduce((x, y) => (x.size >= y.size ? x : y))
    for (let k = 0; k < a.length; k++) if (a[k]) a[k] = 1
    for (const p of largest) if (p.lock || p === max) scanline(a, w, false, p.index)
    for (let k = 0; k < a.length; k++) if (a[k] !== 255) a[k] = 0
  }
}
export function enhance(
  a: Uint8Array,
  w: number,
  field: Int16Array,
  cost: (i: number) => number,
  level: number,
) {
  if (!level) return
  const band = trimap(a, w)
  for (let i = w + 1; i < a.length - w - 1; i++) {
    if (band[i] !== 128 || Math.abs(field[i]!) >= 128 || i % w === 0 || i % w === w - 1) continue
    const n =
      Number(a[i - 1] === 255) +
      Number(a[i + 1] === 255) +
      Number(a[i - w] === 255) +
      Number(a[i + w] === 255)
    const ratio = cost(i)
    if (n === 4 && ratio < 0.7 + level * 0.006) a[i] = 255
    if (n <= 1 && ratio > 1.5 - level * 0.005) a[i] = 0
  }
}
export function raster(
  doc: Size,
  b: Bounds,
  a: Uint8Array,
  field: Int16Array,
  sign: number,
  o: Options,
): Mask {
  const w = b.width
  const raw = build(doc, 0, (_, x, y, tw, th) => {
    if (disjoint(b, x, y, tw, th)) return 0
    return tile(x, y, tw, th, (u, v) => {
      if (u < b.x || u >= b.x + w || v < b.y || v >= b.y + b.height) return 0
      const i = (v - b.y) * w + u - b.x
      if (!a[i]) return 0
      if (!o.aa || field[i]! * sign >= 192) return 255
      const side = (i % w && a[i - 1] === 0) || (i % w < w - 1 && a[i + 1] === 0)
      return side && (a[i - w] === 0 || a[i + w] === 0) ? 210 : 255
    })
  })
  if (!o.radius) return raw
  const soft = feather(raw, o.radius)
  return build(doc, 0, (id, x, y, tw, th) => {
    if (disjoint(b, x, y, tw, th)) return soft.tiles[id] ?? soft.base
    return tile(x, y, tw, th, (u, v) => {
      const s =
        u >= b.x && u < b.x + w && v >= b.y && v < b.y + b.height
          ? field[(v - b.y) * w + u - b.x]! * sign
          : 0
      return s >= 192 ? 255 : s <= -192 ? 0 : at(soft, u, v)
    })
  })
}
