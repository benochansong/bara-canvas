import { envelope } from '../styles/masks'
import type { Boundary } from './settings'
// Nearest site in the column, then exact squared distances along each row.
// 16-bit row indices are sufficient through the document limit of 8192.
export function nearest(
  w: number,
  h: number,
  site: (i: number) => boolean,
  emit: (i: number, d2: number, source: number) => void,
) {
  const row = new Uint16Array(w * h),
    last = new Int32Array(w).fill(-32767)
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      if (site(i)) last[x] = y
      row[i] = last[x]! < 0 ? 65535 : last[x]!
    }
  last.fill(65535)
  const { scan, evaluate } = envelope(w)
  for (let y = h - 1; y >= 0; y--) {
    const j = y * w
    for (let x = 0; x < w; x++) {
      const p = row[j + x]!
      if (p === y) last[x] = y
      if (p === 65535 || last[x]! - y < y - p) row[j + x] = last[x]!
      const r = row[j + x]!
      scan[x] = r === 65535 ? 1e12 : (r - y) ** 2
    }
    evaluate(w, (x, col, d) => emit(j + x, d, d >= 1e12 ? -1 : row[j + col]! * w + col))
  }
}
export function distances(
  a: Uint8Array,
  w: number,
  foreground: boolean,
  mode: Boundary,
  cut: number,
  emit: (i: number, d2: number) => void,
) {
  const h = a.length / w,
    outside = mode === (foreground ? 'moFull' : 'moZero')
  nearest(
    w,
    h,
    (i) => a[i]! >= cut === foreground,
    (i, d) => {
      if (outside) {
        const x = i % w,
          y = (i / w) | 0
        d = Math.min(d, Math.min(x + 1, w - x, y + 1, h - y) ** 2)
      }
      emit(i, d)
    },
  )
}
export function field(
  a: Uint8Array,
  w: number,
  mode: Boundary = 'moZero',
  cut = 128,
  limit = 16384,
) {
  const out = new Float32Array(a.length)
  for (const fg of [true, false])
    distances(a, w, fg, mode, cut, (i, d) => {
      if (d > 0) out[i] = (fg ? 1 : -1) * Math.min(limit, Math.sqrt(d) - 0.5)
    })
  return out
}
