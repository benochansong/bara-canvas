import { coord } from './morph'
import { field } from './distance'
import type { Boundary, Step } from './settings'
import { kernel } from '../magnetic/edges'
export function widths(r: number) {
  const base = Math.floor((Math.sqrt(4 * r * r + 1) - 1) / 2)
  const larger = Math.round(((3 * r * r - base * (base + 1)) * 3) / (2 * (base + 1)))
  return [0, 1, 2].map((i) => base + Number(i < larger))
}
type Buffer = Uint8Array | Float32Array
function pass(
  a: Buffer,
  b: Buffer,
  w: number,
  r: number,
  mode: Boundary,
  vertical: boolean,
  box: boolean,
) {
  const h = a.length / w,
    n = vertical ? h : w,
    stride = vertical ? w : 1,
    lines = vertical ? w : h
  const k = box ? undefined : kernel(r),
    m = k ? (k.length - 1) / 2 : r
  const offset = Int32Array.from({ length: n + 2 * m }, (_, i) => coord(i - m, n, mode) * stride)
  const pad = mode === 'moFull' ? 255 : 0,
    ignore = mode === 'moIgnore'
  for (let line = 0; line < lines; line++) {
    const start = vertical ? line : line * w
    let sum = 0,
      count = 0
    for (let x = 0; x < n; x++) {
      if (!box || !x) {
        sum = count = 0
        for (let i = 0; i <= 2 * m; i++) {
          const p = offset[x + i]!,
            v = k ? k[i]! : 1
          if (p < 0 && ignore) continue
          sum += v * (p < 0 ? pad : a[start + p]!)
          count += v
        }
      } else {
        const u = offset[x - 1]!,
          v = offset[x + 2 * m]!
        sum += (v < 0 ? pad : a[start + v]!) - (u < 0 ? pad : a[start + u]!)
        if (ignore) count += Number(v >= 0) - Number(u >= 0)
      }
      const v = sum / count
      b[start + x * stride] = b instanceof Uint8Array ? Math.round(v) : v
    }
  }
}
export function gaussian(
  a: Uint8Array,
  w: number,
  r: number,
  mode: Boundary = 'moZero',
  fast = false,
  matchVariance = false,
) {
  if (!r) return a
  const useBox = r > (fast ? 2 : 12),
    tmp = useBox ? new Uint8Array(a.length) : new Float32Array(a.length),
    out = new Uint8Array(a.length)
  let src = a
  // Three discrete uniform kernels with total variance closest to sigma squared.
  const k = Math.floor((Math.sqrt(4 * r * r + 1) - 1) / 2)
  const extras = Math.round((3 * (r * r - k * (k + 1))) / (2 * (k + 1)))
  const spans = matchVariance ? [0, 1, 2].map((i) => k + Number(i < extras)) : widths(r)
  for (const span of useBox ? spans : [r]) {
    pass(src, tmp, w, span, mode, false, useBox)
    pass(tmp, out, w, span, mode, true, useBox)
    src = out
  }
  return out
}
export function feather(
  a: Uint8Array,
  w: number,
  s: Step,
  b: Boundary,
  fast: boolean,
  cut: number,
) {
  if (!s.r) return a
  const out = s.method === 'moGaussian' ? gaussian(a, w, s.r, b, fast) : new Uint8Array(a.length)
  if (s.method !== 'moGaussian') {
    const d = field(a, w, b, cut)
    for (let i = 0; i < a.length; i++) {
      const t = Math.min(1, Math.max(0, 0.5 - d[i]! / (2 * s.r)))
      const v =
        s.method === 'moStep'
          ? t * t * (3 - 2 * t)
          : s.method === 'moDistance'
            ? 0.5 - 0.5 * Math.sign(d[i]!) * (1 - Math.exp((-Math.abs(d[i]!) * 2) / s.r))
            : t
      out[i] = Math.round(v * 255)
    }
  }
  if (s.side !== 'moCenter')
    for (let i = 0; i < a.length; i++)
      out[i] = (s.side === 'moInside' ? Math.min : Math.max)(out[i]!, a[i]!)
  return out
}
