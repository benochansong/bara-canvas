import type { Step, Plan } from './settings'
export type Component = {
  id: number
  count: number
  full: number
  partial: number
  area: number
  average: number
  x: number
  y: number
  width: number
  height: number
  cx: number
  cy: number
  rim: boolean
  perimeter: number
  boundary: number
  holes: number
  protected: boolean
}
type Visit = (c: Component, paint: (fn: (start: number, end: number) => void) => void) => void
// Each run is (start,exclusiveEnd) in row-major coordinates. Runs can cross tile seams.
export function scan(
  a: Uint8Array,
  w: number,
  cut: number,
  eight: boolean,
  back: boolean,
  visit: Visit,
  seeds?: Set<number>,
) {
  const seen = new Uint8Array(a.length)
  let spans = new Uint32Array(2048),
    size = 0,
    id = 0
  const match = (i: number) => a[i]! < cut === back
  function span(k: number) {
    const start = k - (k % w)
    let l = k,
      r = k + 1
    while (l > start && match(l - 1)) l--
    while (r < start + w && match(r)) r++
    seen.fill(1, l, r)
    if (size === spans.length) {
      if (size >= 2 ** 25) throw Error('tooLarge')
      const more = new Uint32Array(size * 2)
      more.set(spans)
      spans = more
    }
    spans[size++] = l
    spans[size++] = r
    return r
  }
  const paint = (fn: (start: number, end: number) => void) => {
    for (let j = 0; j < size; j += 2) fn(spans[j]!, spans[j + 1]!)
  }
  for (let k = 0; k < a.length; k++) {
    if (seen[k] || !match(k)) continue
    const y = (k / w) | 0
    let count = 0,
      full = 0,
      partial = 0,
      sum = 0,
      x = w,
      right = 0,
      bottom = y,
      cx = 0,
      cy = 0,
      perimeter = 0,
      boundary = 0,
      locked = false
    size = 0
    span(k)
    for (let j = 0; j < size; j += 2) {
      const l = spans[j]!,
        r = spans[j + 1]!,
        left = l % w,
        end = left + r - l,
        row = (l / w) | 0
      x = Math.min(x, left)
      right = Math.max(right, end)
      bottom = Math.max(bottom, row)
      count += r - l
      cx += ((left + end) * (r - l)) / 2
      cy += (row + 0.5) * (r - l)
      for (let i = l; i < r; i++) {
        const v = a[i]!,
          edges =
            Number(i === l) +
            Number(i === r - 1) +
            Number(i < w || !match(i - w)) +
            Number(i + w >= a.length || !match(i + w))
        perimeter += edges
        if (edges) boundary++
        if (v === 255) full++
        else if (v) partial++
        sum += v
        if (seeds?.has(i)) locked = true
      }
      for (let d = -w; d <= w; d += 2 * w) {
        if (l + d < 0 || l + d >= a.length) continue
        let i = l + d - Number(eight && left > 0)
        const limit = r + d + Number(eight && end < w)
        while (i < limit) i = !seen[i] && match(i) ? span(i) : i + 1
      }
    }
    visit(
      {
        id: ++id,
        count,
        full,
        partial,
        area: sum / 255,
        average: sum / count,
        x,
        y,
        width: right - x,
        height: bottom - y + 1,
        cx: cx / count,
        cy: cy / count,
        rim: !x || !y || right === w || bottom + 1 === a.length / w,
        perimeter,
        boundary,
        holes: 0,
        protected: locked,
      },
      paint,
    )
  }
}
// A hole belongs to the component above its first run, even with nested islands.
export function components(a: Uint8Array, w: number, cut = 128, eight = true, seeds?: Set<number>) {
  const labels = new Uint32Array(a.length),
    list: Component[] = []
  scan(
    a,
    w,
    cut,
    eight,
    false,
    (c, paint) => {
      if (c.id > 1000000) throw Error('tooLarge')
      list.push(c)
      paint((l, r) => labels.fill(c.id, l, r))
    },
    seeds,
  )
  scan(a, w, cut, !eight, true, (c, paint) => {
    if (c.rim) return
    let first = true
    paint((l) => {
      if (first) {
        list[labels[l - w]! - 1]!.holes++
        first = false
      }
    })
  })
  return list
}
export function stats(a: Uint8Array, w: number, p: Plan) {
  let regions = 0,
    holes = 0,
    partial = 0,
    perimeter = 0,
    boundary = 0
  for (let i = 0; i < a.length; i++) if (a[i] && a[i] !== 255) partial++
  scan(a, w, p.cut, p.eight, false, (c) => {
    regions++
    perimeter += c.perimeter
    boundary += c.boundary
  })
  scan(a, w, p.cut, !p.eight, true, (c) => {
    if (!c.rim) holes++
  })
  return { regions, holes, partial, perimeter, boundary }
}
export function clean(
  a: Uint8Array,
  w: number,
  s: Step,
  p: Plan,
  locks: Set<number>,
  restore?: Uint8Array,
) {
  const back = s.op !== 'moIslands',
    out = restore ?? a.slice()
  let largest = 0,
    max = 0
  if (!back && s.largest)
    scan(a, w, p.cut, p.eight, false, (c) => {
      if (c.count > max) {
        largest = c.id
        max = c.count
      }
    })
  scan(
    a,
    w,
    p.cut,
    back ? !p.eight : p.eight,
    back,
    (c, paint) => {
      if (restore) {
        if (!c.rim && (c.protected || (s.protectHoles && c.count > s.max)))
          paint((l, r) => out.set(a.subarray(l, r), l))
        return
      }
      if (c.protected) return
      if (
        back
          ? !c.rim && ((s.all && !s.protectHoles) || c.count <= s.max)
          : largest
            ? largest !== c.id
            : c.count < s.min || c.width < s.minW || c.height < s.minH
      )
        paint((l, r) => out.fill(back ? 255 : 0, l, r))
    },
    locks,
  )
  return out
}
// Width of the narrowest axial run. A crossing of two wide runs is not a thin feature.
export function protect(a: Uint8Array, out: Uint8Array, w: number, p: Plan) {
  const flags = new Uint8Array(a.length)
  for (const stride of [1, w]) {
    const n = stride === 1 ? w : a.length / w,
      lines = a.length / n
    for (let j = 0; j < lines; j++) {
      const base = stride === 1 ? j * w : j
      let start = 0
      for (let x = 0; x <= n; x++) {
        if (x < n && a[base + x * stride]! >= p.cut) continue
        if (x > start) {
          const bit = x - start <= p.width ? 1 : 2
          for (let k = start; k < x; k++) {
            const i = base + k * stride
            flags[i] = flags[i]! | bit
          }
        }
        start = x + 1
      }
    }
  }
  for (let i = 0; i < a.length; i++)
    if ((flags[i] === 3 || (!p.connected && flags[i] === 1)) && out[i]! < a[i]!)
      out[i] = Math.round(out[i]! + ((a[i]! - out[i]!) * p.strength) / 100)
  return out
}
