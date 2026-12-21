import type { SavedPath } from '../lasso/path'
import type { Bounds, Size } from '../../core/types/geometry'
export const edge = 256
export type Tile = number | Uint8Array
export type Tiles = Record<number, Tile>
export type Stats = { count: number; sum: number; peak: number; box: Bounds; bytes: number }
export type Mask = Size & Stats & { id: string; base: number; tiles: Tiles }
export type Mode = 'replace' | 'add' | 'subtract' | 'intersect'
export const modes: Mode[] = ['replace', 'add', 'subtract', 'intersect']
export type Saved = {
  alphaSource?: string
  recipe?: import('../color/recipe').Recipe
  id: string
  name: string
  created: number
  modified: number
  revision: number
  mask: Mask
}
export type Selection = {
  alphaSource?: string
  modification?: import('../modify/settings').Archive
  recipe?: import('../color/recipe').Recipe
  active?: Mask
  previous?: Mask
  previousAlphaSource?: string
  saved: Saved[]
  paths?: SavedPath[]
  revision: number
}
export const key = (x: number, y: number) => (y >>> 8) * 32 + (x >>> 8)
export function walk(
  s: Size,
  visit: (i: number, x: number, y: number, w: number, h: number) => void,
) {
  for (let y = 0; y < s.height; y += edge)
    for (let x = 0; x < s.width; x += edge)
      visit(key(x, y), x, y, Math.min(edge, s.width - x), Math.min(edge, s.height - y))
}
export function at(m: Mask, x: number, y: number) {
  if (x < 0 || y < 0 || x >= m.width || y >= m.height) return 0
  const tile = m.tiles[key(x, y)] ?? m.base
  return typeof tile === 'number'
    ? tile
    : tile[(y & 255) * Math.min(edge, m.width - (x & ~255)) + (x & 255)]!
}
const summaries = new WeakMap<
  Uint8Array,
  { a: number; b: number; r: number; d: number; n: number; sum: number; peak: number; min: number }
>()
function inspect(t: Uint8Array, w: number, h: number) {
  const cached = summaries.get(t)
  if (cached) return cached
  if (t.length !== w * h) throw Error('invalidProject')
  let a = w,
    b = h,
    r = 0,
    d = 0,
    n = 0,
    sum = 0,
    peak = 0,
    min = 255
  for (let i = 0; i < t.length; i++) {
    const v = t[i]!
    if (v < min) min = v
    if (!v) continue
    const x = i % w,
      y = (i / w) | 0
    a = Math.min(a, x)
    b = Math.min(b, y)
    r = Math.max(r, x + 1)
    d = y + 1
    n++
    sum += v
    peak = Math.max(peak, v)
  }
  const result = { a, b, r, d, n, sum, peak, min }
  summaries.set(t, result)
  return result
}
export function build(
  s: Size,
  base = 0,
  make?: (i: number, x: number, y: number, w: number, h: number) => Tile | undefined,
): Mask {
  const { width, height } = s
  if (![width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 8192))
    throw Error('invalidSize')
  let left = width,
    top = height,
    right = 0,
    bottom = 0,
    count = 0,
    sum = 0,
    peak = 0,
    bytes = 0
  const tiles: Tiles = {}
  walk(s, (i, x, y, w, h) => {
    let t = make?.(i, x, y, w, h) ?? base
    if (typeof t !== 'number') {
      const u = inspect(t, w, h)
      if (u.peak === u.min) t = u.min
      else {
        tiles[i] = t
        bytes += t.byteLength
        left = Math.min(left, x + u.a)
        top = Math.min(top, y + u.b)
        right = Math.max(right, x + u.r)
        bottom = Math.max(bottom, y + u.d)
        count += u.n
        sum += u.sum
        peak = Math.max(peak, u.peak)
        return
      }
    }
    if (t !== base) tiles[i] = t
    if (!t) return
    count += w * h
    sum += w * h * t
    peak = Math.max(peak, t)
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x + w)
    bottom = Math.max(bottom, y + h)
  })
  const box = count
    ? { x: left, y: top, width: right - left, height: bottom - top }
    : { x: 0, y: 0, width: 0, height: 0 }
  return { id: crypto.randomUUID(), width, height, base, tiles, box, count, sum, peak, bytes }
}
export const full = (s: Size) => build(s, 255)
export const kind = (m?: Mask) =>
  !m ? 'none' : !m.count ? 'empty' : m.sum === 255 * m.width * m.height ? 'full' : 'partial'
export function tile(
  x: number,
  y: number,
  w: number,
  h: number,
  fn: (x: number, y: number) => number,
) {
  const out = new Uint8Array(w * h)
  for (let v = 0, i = 0; v < h; v++) for (let u = 0; u < w; u++) out[i++] = fn(x + u, y + v)
  return out
}
export function pixels(s: Size, b: Bounds, fn: (x: number, y: number) => number) {
  return build(s, 0, (_, x, y, w, h) => (disjoint(b, x, y, w, h) ? 0 : tile(x, y, w, h, fn)))
}
export const disjoint = (b: Bounds, x: number, y: number, w: number, h: number) =>
  x >= b.x + b.width || y >= b.y + b.height || x + w <= b.x || y + h <= b.y
const op = (a: number, b: number, mode: Mode) =>
  mode === 'add'
    ? Math.max(a, b)
    : mode === 'subtract'
      ? Math.min(a, 255 - b)
      : mode === 'intersect'
        ? Math.min(a, b)
        : b
export function invert(m: Mask) {
  return build(m, 255 - m.base, (i) => {
    const t = m.tiles[i]
    return t === undefined ? undefined : typeof t === 'number' ? 255 - t : t.map((v) => 255 - v)
  })
}
export function combine(a: Mask | undefined, b: Mask, mode: Mode) {
  if (mode === 'replace') return b
  if (!a) return mode === 'add' ? b : build(b)
  if (a.width !== b.width || a.height !== b.height) throw Error('invalidSize')
  if (a === b && mode !== 'subtract') return a
  return build(a, op(a.base, b.base, mode), (i, _x, _y, w, h) => {
    const u = a.tiles[i] ?? a.base,
      v = b.tiles[i] ?? b.base
    if (typeof u === 'number' && typeof v === 'number') return op(u, v, mode)
    if ((mode === 'intersect' && (!u || !v)) || (mode === 'subtract' && (!u || v === 255))) return 0
    if ((mode === 'add' && (!u || v === 255)) || (mode === 'intersect' && u === 255)) return v
    if (
      (mode === 'add' && u === 255) ||
      (mode === 'intersect' && v === 255) ||
      (mode !== 'intersect' && !v)
    )
      return u
    const dest = new Uint8Array(w * h)
    for (let k = 0; k < dest.length; k++)
      dest[k] = op(typeof u === 'number' ? u : u[k]!, typeof v === 'number' ? v : v[k]!, mode)
    return dest
  })
}
export function cost(old: Selection | undefined, next: Selection | undefined) {
  if (old === next) return 0
  const values = (s?: Selection) =>
    [s?.active, s?.previous, ...(s?.saved.map((v) => v.mask) ?? [])].filter((x): x is Mask => !!x)
  const before = values(old),
    after = values(next)
  const seen = new Set(before.flatMap((m) => Object.values(m.tiles)))
  let bytes =
    next?.paths?.reduce(
      (n, p) =>
        n + (old?.paths?.some((q) => q.points === p.points) ? 0 : 128 + p.points.length * 64),
      0,
    ) ?? 0
  for (const m of after) {
    if (before.includes(m)) continue
    bytes += 256 + Object.keys(m.tiles).length * 32
    for (const t of Object.values(m.tiles))
      if (typeof t !== 'number' && !seen.has(t)) {
        seen.add(t)
        bytes += t.byteLength
      }
  }
  return bytes
}

// A selection loaded from this layer can already include source transparency.
export function alpha(src: number, coverage: number, final: boolean) {
  return final ? Math.min(src, coverage) : Math.round((src * coverage) / 255)
}
