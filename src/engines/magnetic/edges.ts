import type { Bounds } from '../../core/types/geometry'
import type { EdgeMap } from '../lasso/magnetic'
import type { Tracking } from './settings'
export type Pixels = { width: number; height: number; data: Uint8ClampedArray }
const kernels = new Map<number, Float32Array>()
export function kernel(sigma: number) {
  const cached = kernels.get(sigma)
  if (cached) return cached
  const r = Math.ceil(sigma * 3)
  const weights = Float32Array.from({ length: 2 * r + 1 }, (_, i) =>
    sigma ? Math.exp(-0.5 * ((i - r) / sigma) ** 2) : 1,
  )
  const sum = weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < weights.length; i++) weights[i]! /= sum
  if (kernels.size >= 32) kernels.clear()
  kernels.set(sigma, weights)
  return weights
}
export const clamp = (v: number, hi = 1) => (v < 0 ? 0 : v > hi ? hi : v)
export const luminance = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b
// A shared plane is enough for all four separable passes. Edges extend by replication.
export function gaussian(
  a: Float32Array,
  w: number,
  sigma: number,
  scratch = new Float32Array(a.length),
) {
  if (!sigma) return a
  const k = kernel(sigma),
    r = k.length >> 1,
    h = a.length / w
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let sum = 0
      for (let i = -r; i <= r; i++) sum += k[i + r]! * a[y * w + clamp(x + i, w - 1)]!
      scratch[y * w + x] = sum
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let sum = 0
      for (let i = -r; i <= r; i++) sum += k[i + r]! * scratch[clamp(y + i, h - 1) * w + x]!
      a[y * w + x] = sum
    }
  return a
}
export type Plane = { x: number; y: number }
export function sobel(a: Float32Array, w: number, i: number, out: Plane = { x: 0, y: 0 }) {
  const u = i < w ? 0 : -w,
    d = i + w >= a.length ? 0 : w,
    l = i % w ? -1 : 0,
    r = (i + 1) % w ? 1 : 0
  const nw = a[i + u + l]!,
    ne = a[i + u + r]!,
    sw = a[i + d + l]!,
    se = a[i + d + r]!
  out.x = (ne + se - nw - sw + 2 * (a[i + r]! - a[i + l]!)) * 0.25
  out.y = (sw + se - nw - ne + 2 * (a[i + d]! - a[i + u]!)) * 0.25
  return out
}
export function tangent(dir: number) {
  return { x: -Math.sin(dir), y: Math.cos(dir) }
}
const fields = [
  'luma',
  'light',
  'color',
  'alpha',
  'magnitude',
  'direction',
  'contrast',
  'noise',
  'ridge',
] as const
export type Tile = EdgeMap & Record<(typeof fields)[number], Float32Array>
export const tileBytes = (t: Tile) => t.magnitude.byteLength * fields.length
export function allocate(box: Bounds): Tile {
  const t = { box } as Tile
  for (const f of fields) t[f] = new Float32Array(box.width * box.height)
  return t
}
export function paste(t: Tile, s: Tile) {
  const a = t.box,
    b = s.box,
    x = Math.max(a.x, b.x),
    end = Math.min(a.x + a.width, b.x + b.width),
    bottom = Math.min(a.y + a.height, b.y + b.height)
  if (end <= x) return
  for (const k of fields)
    for (let y = Math.max(a.y, b.y); y < bottom; y++) {
      const i = (y - b.y) * b.width + x - b.x
      t[k].set(s[k].subarray(i, i + end - x), (y - a.y) * a.width + x - a.x)
    }
}
function weights(o: Tracking) {
  const m = o.method
  if (m === 'mgLight' || m === 'mgSobel') return [1, 0, 0] as const
  if (m === 'mgAlpha') return [0, 0, 1] as const
  if (m === 'mgColor') return [0, 1, 0] as const
  const total = o.light + o.color + o.alpha
  return total
    ? ([o.light / total, o.color / total, o.alpha / total] as const)
    : ([1, 0, 0] as const)
}
export function nms(a: Float32Array, dir: Float32Array, w: number, precise: boolean) {
  const out = new Float32Array(a.length),
    h = a.length / w
  const interp = (x: number, y: number) => {
    x = clamp(x, w - 1)
    y = clamp(y, h - 1)
    const u = x | 0,
      v = y | 0,
      r = Math.min(u + 1, w - 1),
      b = Math.min(v + 1, h - 1),
      fx = x - u,
      fy = y - v
    return (
      (a[v * w + u]! * (1 - fx) + a[v * w + r]! * fx) * (1 - fy) +
      (a[b * w + u]! * (1 - fx) + a[b * w + r]! * fx) * fy
    )
  }
  for (let i = 0; i < a.length; i++) {
    const m = a[i]!
    if (m < 1e-6) continue
    const d = dir[i]!,
      x = i % w,
      y = (i / w) | 0
    let dx = Math.cos(d),
      dy = Math.sin(d)
    if (dx < -1e-6 || (Math.abs(dx) < 1e-6 && dy < 0)) {
      dx = -dx
      dy = -dy
    }
    if (!precise) {
      dx = Math.round(dx)
      dy = Math.round(dy)
    }
    const prev = interp(x - dx, y - dy),
      next = interp(x + dx, y + dy)
    // Select the same side of flat ridges for both contrast polarities.
    if (m > prev + 1e-6 && m + 1e-6 >= next) out[i] = m
  }
  return out
}
export function detect(image: Pixels, o: Tracking, origin = { x: 0, y: 0 }) {
  const { width: w, height: h, data } = image,
    n = w * h,
    t = allocate({ ...origin, width: w, height: h })
  const r = new Float32Array(n),
    g = new Float32Array(n),
    b = new Float32Array(n),
    a = new Float32Array(n),
    tmp = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const opacity = data[4 * i + 3]! / 255
    a[i] = opacity < o.cutoff ? 0 : opacity
    const f = a[i] ? (o.premultiply ? opacity : 1) / 255 : 0
    r[i] = data[4 * i]! * f
    g[i] = data[4 * i + 1]! * f
    b[i] = data[4 * i + 2]! * f
    t.luma[i] = luminance(r[i]!, g[i]!, b[i]!)
  }
  for (const plane of [r, g, b, a]) gaussian(plane, w, o.sigma, tmp)
  const [wl, wc, wa] = weights(o)
  const gr = { x: 0, y: 0 },
    gg = { ...gr },
    gb = { ...gr },
    ga = { ...gr }
  const sq = (p: Plane) => p.x * p.x + p.y * p.y
  for (let i = 0; i < n; i++) {
    sobel(r, w, i, gr)
    sobel(g, w, i, gg)
    sobel(b, w, i, gb)
    sobel(a, w, i, ga)
    const x = luminance(gr.x, gg.x, gb.x),
      y = luminance(gr.y, gg.y, gb.y)
    const lr = x * x + y * y,
      ar = sq(ga),
      rr = sq(gr),
      rg = sq(gg),
      rb = sq(gb)
    const cr = (rr + rg + rb) / 3
    const c = rr >= rg && rr >= rb ? gr : rg >= rb ? gg : gb
    const best = wa * ar > Math.max(wl * lr, wc * cr) ? ga : wc * cr > wl * lr ? c : null
    const mag = clamp(Math.sqrt(wl * lr + wc * cr + wa * ar))
    t.light[i] = clamp(Math.sqrt(lr))
    t.color[i] = clamp(Math.sqrt(cr))
    t.alpha[i] = clamp(Math.sqrt(ar))
    t.direction[i] = mag < 1e-6 ? 0 : Math.atan2(best?.y ?? y, best?.x ?? x)
    t.magnitude[i] = mag
    const smooth = luminance(r[i]!, g[i]!, b[i]!)
    t.noise[i] = clamp(Math.abs(t.luma[i]! - smooth))
    const dx = i % w,
      dy = (i / w) | 0
    const dl = t.luma[i - Math.min(dx, 2)]!,
      dr = t.luma[i + Math.min(w - 1 - dx, 2)]!
    const du = t.luma[i - w * Math.min(dy, 2)]!,
      dd = t.luma[i + w * Math.min(h - 1 - dy, 2)]!
    t.contrast[i] = Math.max(dl, dr, du, dd) - Math.min(dl, dr, du, dd)
  }
  t.ridge = nms(t.magnitude, t.direction, w, o.quality === 'mgQuality')
  return t
}
// The frontier is shared by all tiles of the requested region, not reset at tile boundaries.
export function hysteresis(ridge: Float32Array, w: number, low: number, high: number) {
  const seen = new Uint8Array(ridge.length),
    queue = new Int32Array(ridge.length)
  let count = 0
  for (let i = 0; i < ridge.length; i++)
    if (ridge[i]! > 0 && ridge[i]! >= high) {
      seen[i] = 1
      queue[count++] = i
    }
  for (let i = 0; i < count; i++) {
    const j = queue[i]!,
      x = j % w
    for (let v = -w; v <= w; v += w)
      for (let u = x ? -1 : 0; u <= (x === w - 1 ? 0 : 1); u++) {
        const k = j + u + v
        if (!seen[k] && ridge[k]! > 0 && ridge[k]! >= low) {
          seen[k] = 1
          queue[count++] = k
        }
      }
  }
  return seen
}
export type Features = Tile & { canny: Uint8Array; score: Float32Array; cost: Float32Array }
export function finalize(t: Tile, o: Tracking): Features {
  const n = t.magnitude.length,
    w = t.box.width
  let lo = o.low,
    hi = o.high
  if (o.adaptive) {
    let total = 0,
      count = 0
    for (const v of t.ridge)
      if (v > 0.003) {
        total += v
        count++
      }
    hi = Math.max(0.012, Math.min(0.5, (0.72 * total) / Math.max(1, count)))
    lo = hi * 0.4
  }
  const canny = hysteresis(t.ridge, w, lo, hi),
    score = new Float32Array(n),
    cost = new Float32Array(n)
  const contrast = o.contrast / 100,
    gain = o.sensitivity / 100
  for (let i = 0; i < n; i++) {
    const m = t.magnitude[i]!,
      ridge = t.ridge[i]!,
      noise = t.noise[i]!,
      hard = canny[i]!
    const limit = o.adaptive ? Math.min(contrast, hi) : contrast
    if (m >= limit && (o.method !== 'mgCanny' || hard)) {
      const col = i % w
      const linked =
        hard &&
        (canny[i - w] ||
          canny[i + w] ||
          (col > 0 && (canny[i - 1] || canny[i - w - 1] || canny[i + w - 1])) ||
          (col < w - 1 && (canny[i + 1] || canny[i + w + 1] || canny[i - w + 1])))
      const value =
        0.59 * m +
        0.18 * hard +
        0.12 * (ridge ? 1 : 0) +
        0.06 * t.contrast[i]! +
        0.05 * (linked ? 1 : 0)
      score[i] = clamp(value * (1 - 0.28 * noise) * (ridge ? 1 : 0.48))
    }
    const conf = score[i]!
    cost[i] =
      0.06 +
      (1 - conf) ** 2 * (0.6 + 1.8 * gain) +
      0.2 * noise +
      (conf < o.weak ? o.penalty / 100 : 0)
  }
  return { ...t, canny, score, cost }
}
