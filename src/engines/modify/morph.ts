import type { Shape, Boundary } from './settings'
import { distances } from './distance'
type Plane = Uint8Array | Float32Array
export type Kernel = Shape | readonly (readonly [number, number])[]
export function coord(i: number, n: number, b: Boundary) {
  if (i >= 0 && i < n) return i
  if (b === 'moClamp') return i < 0 ? 0 : n - 1
  if (b !== 'moReflect') return -1
  const p = ((i % (2 * n)) + 2 * n) % (2 * n)
  return p < n ? p : 2 * n - 1 - p
}
export const binary = (a: Uint8Array, cut: number) => a.map((v) => (v >= cut ? 255 : 0))
const blank = <T extends Plane>(a: T) => new (a.constructor as new (n: number) => T)(a.length)
export function morph<T extends Plane>(
  a: T,
  w: number,
  r: number,
  grow: boolean,
  shape: Kernel = 'moDisk',
  mode: Boundary = 'moZero',
  ry = r,
): T {
  r = Math.round(r)
  ry = Math.round(ry)
  if (!r) return a
  const h = a.length / w,
    top = a instanceof Uint8Array ? 255 : 1
  const out = blank(a)
  if (shape === 'moDisk' && a instanceof Uint8Array && a.every((v) => v === 0 || v === 255)) {
    distances(a, w, grow, mode, 128, (i, d) => {
      out[i] = d <= r * r === grow ? 255 : 0
    })
    return out
  }
  const choose = grow ? Math.max : Math.min,
    pad = mode === 'moFull' ? top : mode === 'moZero' ? 0 : grow ? 0 : top
  if (typeof shape !== 'string') {
    if (!shape.length || !shape.every(([x, y]) => Number.isInteger(x) && Number.isInteger(y)))
      throw Error('invalidSize')
    for (let i = 0; i < a.length; i++) {
      let v = grow ? 0 : top
      for (const [dx, dy] of shape) {
        const x = coord((i % w) + (grow ? -dx : dx), w, mode),
          y = coord(Math.floor(i / w) + (grow ? -dy : dy), h, mode)
        v = choose(v, x < 0 || y < 0 ? pad : a[y * w + x]!)
      }
      out[i] = v
    }
    return out
  }
  // Each input index enters and leaves the deque at most once per chord.
  // For these centered intervals reflected and clamped values duplicate valid samples.
  const q = new Int32Array(Math.max(w, h))
  function line(
    src: Plane,
    dst: Plane,
    base: number,
    target: number,
    n: number,
    stride: number,
    k: number,
    merge: boolean,
  ) {
    let first = 0,
      end = 0,
      j = 0
    for (let x = 0; x < n; x++) {
      while (j <= x + k && j < n) {
        const v = src[base + j * stride]!
        while (end > first) {
          const tail = src[base + q[end - 1]! * stride]!
          if (grow ? tail > v : tail < v) break
          end--
        }
        q[end++] = j++
      }
      if (q[first]! < x - k) first++
      let v = src[base + q[first]! * stride]!
      if (x < k || x + k >= n) v = choose(pad, v)
      const p = target + x * stride
      dst[p] = merge ? choose(dst[p]!, v) : v
    }
  }
  if (
    shape === 'moSquare' ||
    shape === 'moCross' ||
    shape === 'moHorizontal' ||
    shape === 'moVertical'
  ) {
    const tmp = shape === 'moSquare' ? blank(a) : out
    if (shape !== 'moVertical')
      for (let y = 0; y < h; y++) line(a, tmp, y * w, y * w, w, 1, r, false)
    if (shape !== 'moHorizontal')
      for (let x = 0; x < w; x++)
        line(shape === 'moSquare' ? tmp : a, out, x, x, h, w, r, shape === 'moCross')
    return out
  }
  const height = shape === 'moEllipse' ? ry : r
  if (!grow) out.fill(top)
  for (let dy = -Math.min(height, h - 1); dy <= Math.min(height, h - 1); dy++) {
    const k =
      shape === 'moDiamond'
        ? r - Math.abs(dy)
        : shape === 'moDisk'
          ? Math.floor(Math.sqrt(r * r - dy * dy))
          : height
            ? Math.floor(Math.sqrt((r * r * (height * height - dy * dy)) / (height * height)))
            : r
    for (let y = Math.max(0, -dy); y < Math.min(h, h - dy); y++)
      line(a, out, (y + dy) * w, y * w, w, 1, k, true)
  }
  if (pad === (grow ? top : 0)) {
    out.fill(pad, 0, height * w)
    out.fill(pad, Math.max(0, (h - height) * w))
  }
  return out
}
export function band(
  a: Uint8Array,
  w: number,
  inner: number,
  outer: number,
  shape: Shape = 'moDisk',
  mode: Boundary = 'moZero',
  ry?: number,
) {
  const hi = morph(a, w, outer, true, shape, mode, ry),
    lo = morph(a, w, inner, false, shape, mode, ry)
  return hi.map((v, i) => Math.max(0, v - lo[i]!))
}
export function trimap(
  a: Uint8Array,
  w: number,
  inner: number,
  outer: number,
  cut = 128,
  mode: Boundary = 'moZero',
) {
  const b = binary(a, cut),
    inside = morph(b, w, inner, false, 'moDisk', mode),
    outside = morph(b, w, outer, true, 'moDisk', mode)
  return a.map((v, i) => (v === 255 && inside[i] ? 255 : !v && !outside[i] ? 0 : 128))
}
