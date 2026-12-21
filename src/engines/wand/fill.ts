import { at, build, type Mask } from '../selection/mask'
import type { Size } from '../../core/types/geometry'
// 1 = eligible, 2 = scheduled seed, 255 = included. One byte serves all three stages.
export function scanline(
  c: Uint8Array,
  w: number,
  diagonal: boolean,
  seed: number | 'border' | Mask,
) {
  let stack = new Uint32Array(1024),
    n = 0
  const push = (i: number) => {
    if (c[i] !== 1) return
    if (n === stack.length) {
      const next = new Uint32Array(n * 2)
      next.set(stack)
      stack = next
    }
    stack[n++] = i
    c[i] = 2
  }
  const valid = (i: number) => c[i] === 1 || c[i] === 2
  const extend = Number(diagonal)
  function fill(i: number) {
    push(i)
    while (n) {
      const p = stack[--n]!
      if (c[p] === 255) continue
      const start = p - (p % w),
        end = start + w - 1
      let l = p,
        r = p
      while (l > start && valid(l - 1)) l--
      while (r < end && valid(r + 1)) r++
      c.fill(255, l, r + 1)
      for (const dy of [-w, w]) {
        if (start + dy < 0 || start + dy >= c.length) continue
        let active = false
        for (let x = Math.max(start, l - extend) + dy; x <= Math.min(end, r + extend) + dy; x++) {
          if (!valid(x)) {
            active = false
            continue
          }
          if (!active) push(x)
          active = true
        }
      }
    }
  }
  if (typeof seed === 'number') fill(seed)
  else if (seed === 'border') {
    for (let x = 0; x < w; x++) {
      fill(x)
      fill(c.length - w + x)
    }
    for (let i = w; i < c.length - w; i += w) {
      fill(i)
      fill(i + w - 1)
    }
  } else {
    const b = seed.box
    for (let y = b.y; y < b.y + b.height; y++)
      for (let x = b.x; x < b.x + b.width; x++) {
        if (!at(seed, x, y)) continue
        const i = y * w + x
        if (c[i] === 1) fill(i)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            if ((!diagonal && dx && dy) || x + dx < 0 || x + dx >= w) continue
            const j = i + dy * w + dx
            if (c[j] === 1) fill(j)
          }
      }
  }
  return c
}
export function cleanup(a: Uint8Array, w: number, gaps: boolean, clean: boolean) {
  if (!gaps && !clean) return a
  const output = a.slice()
  for (let i = w + 1; i < a.length - w - 1; i++) {
    if (!((i + 1) % w) || !(i % w)) continue
    const sum =
      Number(a[i - 1] === 255) +
      Number(a[i + 1] === 255) +
      Number(a[i - w] === 255) +
      Number(a[i + w] === 255)
    if (gaps && sum === 4 && a[i] !== 3) output[i] = 255
    if (clean && sum === 0) output[i] = 0
  }
  return output
}
export function maskOf(s: Size, data: Uint8Array, aa: boolean) {
  const w = s.width
  return build(s, 0, (_, x, y, tw, th) => {
    const out = new Uint8Array(tw * th)
    for (let v = 0, k = 0; v < th; v++) {
      let i = (v + y) * w + x
      for (let u = 0; u < tw; u++, i++, k++) {
        if (data[i] !== 255) continue
        if (!aa) {
          out[k] = 255
          continue
        }
        const a = u + x === 0 || data[i - 1] === 255,
          b = u + x === w - 1 || data[i + 1] === 255
        const c = v + y === 0 || data[i - w] === 255,
          d = v + y === s.height - 1 || data[i + w] === 255
        // Attenuate exposed corners without expanding beyond the classified boundary.
        out[k] = (!a || !b) && (!c || !d) ? (a || b || c || d ? 208 : 255) : 255
      }
    }
    return out
  })
}
