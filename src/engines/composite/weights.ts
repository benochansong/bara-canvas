import { luma as weighted } from '../../core/chroma/transfer'
import type { Image } from '../channels/png'
import type { Surface } from './geometry'
import type { Options } from './model'
import { clamp } from '../luma/math'
const bound = (x: number, n: number) => Math.max(0, Math.min(x, n - 1))
export function mean(d: Float32Array, w: number, r: number) {
  if (!r) return d
  const h = d.length / w,
    tmp = new Float32Array(d.length),
    out = new Float32Array(d.length)
  function pass(
    a: Float32Array,
    b: Float32Array,
    n: number,
    lines: number,
    step: number,
    offset: number,
  ) {
    for (let j = 0; j < lines; j++) {
      const p = j * offset
      let sum = 0
      for (let k = -r; k <= r; k++) sum += a[p + step * bound(k, n)]!
      for (let x = 0; x < n; x++) {
        b[p + x * step] = sum / (2 * r + 1)
        sum += a[p + bound(x + r + 1, n) * step]! - a[p + bound(x - r, n) * step]!
      }
    }
  }
  pass(d, tmp, w, h, 1, w)
  pass(tmp, out, h, w, w, 1)
  return out
}
export function light(im: Image) {
  const d = im.data
  const result = new Float32Array(d.length / 4)
  for (let i = 0, j = 0; i < result.length; i++, j += 4)
    result[i] = weighted(d[j]!, d[j + 1]!, d[j + 2]!) / 255
  return result
}
export function contrast(im: Image, l: Float32Array) {
  const w = im.width
  const result = new Float32Array(l.length)
  const delta = (i: number, j: number) => (im.data[4 * j + 3] ? l[i]! - l[j]! : 0)
  for (let i = 0; i < l.length; i++) {
    result[i] = Math.abs(
      (i % w ? delta(i, i - 1) : 0) +
        (i % w < w - 1 ? delta(i, i + 1) : 0) +
        delta(i, i - w) +
        delta(i, i + w),
    )
  }
  return result
}
export function focusMap(im: Image, v: Options, scale = 1) {
  const a = light(im),
    w = im.width,
    r = Math.max(1, Math.round(v.radius * scale))
  const smooth = mean(a, w, 1)
  const edge = contrast(
    im,
    Float32Array.from(a, (x, i) => x + (smooth[i]! - x) * v.noise),
  )
  const power = mean(
    Float32Array.from(edge, (a) => Math.max(0, a - v.noise * 0.055) ** 2),
    w,
    r,
  )
  return Float32Array.from(power, (a) => Math.sqrt(a))
}
export function exposureWeight(r: number, g: number, b: number, c: number, v: Options) {
  const m = (r + g + b) / 3,
    s = Math.sqrt(((r - m) ** 2 + (g - m) ** 2 + (b - m) ** 2) / 3)
  const e = Math.exp(-((r - 0.5) ** 2 + (g - 0.5) ** 2 + (b - 0.5) ** 2) / 0.24)
  return (
    (c + 0.001) ** v.contrast *
    (s + 0.001) ** v.saturation *
    (e + 0.001) ** v.exposed *
    (1 + v.high * (1 - m) ** 2 + v.low * m * m)
  )
}
export function ghostMap(a: Image, b: Image, v: Options, scale = 1) {
  const w = a.width,
    x = light(a),
    y = light(b),
    low = mean(x, w, 5),
    base = mean(y, w, 5)
  const change = Float32Array.from(x, (n, i) => {
    if (!a.data[4 * i + 3] || !b.data[4 * i + 3]) return 0
    const diff = Math.abs((n - low[i]!) / (low[i]! + 0.22) - (y[i]! - base[i]!) / (base[i]! + 0.22))
    return clamp((diff - v.threshold) * 8)
  })
  const clean = mean(change, w, 1)
  return mean(
    Float32Array.from(clean, (x) => clamp((x - 0.12) * 3)),
    w,
    Math.round(scale * v.soft),
  )
}
export function path(cost: Float32Array, w: number) {
  const h = cost.length / w,
    prev = new Int8Array(cost.length)
  let row = cost.slice(0, w)
  for (let y = 1; y < h; y++) {
    const next = new Float32Array(w)
    for (let x = 0; x < w; x++) {
      let j = x
      if (x && row[x - 1]! < row[j]!) j = x - 1
      if (x + 1 < w && row[x + 1]! < row[j]!) j = x + 1
      next[x] = row[j]! + cost[y * w + x]!
      prev[y * w + x] = j - x
    }
    row = next
  }
  const seam = new Int32Array(h)
  let x = row.reduce((a, n, i) => (n < row[a]! ? i : a), 0)
  for (let y = h - 1; y >= 0; y--) {
    seam[y] = x
    x += prev[y * w + x]!
  }
  return seam
}
export function seamCost(a: Image, b: Image, i: number, gradient: number, protect = 0) {
  const p = i * 4
  if (!a.data[p + 3] || !b.data[p + 3]) return 1e4
  let sum = 0
  for (let k = p; k < p + 3; k++) sum += Math.abs(a.data[k]! - b.data[k]!)
  return sum / 765 + gradient + protect * 40 + (510 - a.data[p + 3]! - b.data[p + 3]!) / 510
}
// Sequential cuts against the winning image so new inputs need not overlap the reference.
function cut(items: Surface[], order: number[], w: Float32Array[], width: number) {
  const im = items[order[0]!]!.image,
    { width: cols, height } = im,
    n = cols * height
  const prev = { ...im, data: im.data.slice() },
    protectedArea = new Float32Array(n)
  let count = 0
  for (const k of order) {
    const cur = items[k]!,
      b = cur.image
    if (count++ === 0) {
      for (let i = 0; i < n; i++) protectedArea[i] = Math.abs((cur.manual?.[i] ?? 128) - 128) / 128
      continue
    }
    let left = cols,
      top = height,
      right = -1,
      bottom = -1,
      dx = 0,
      dy = 0,
      na = 0,
      nb = 0,
      ax = 0,
      ay = 0
    for (let i = 0; i < n; i++) {
      const x = i % cols,
        y = Math.floor(i / cols),
        a = prev.data[4 * i + 3],
        c = b.data[4 * i + 3]
      if (a) {
        ax += x
        ay += y
        na++
      }
      if (c) {
        dx += x
        dy += y
        nb++
      }
      if (a && c) {
        left = Math.min(x, left)
        right = Math.max(x, right)
        top = Math.min(y, top)
        bottom = Math.max(y, bottom)
      }
    }
    dx = dx / nb - ax / na
    dy = dy / nb - ay / na
    if (right >= left && bottom >= top) {
      const flip = Math.abs(dy) > Math.abs(dx),
        direction = (flip ? dy : dx) < 0 ? -1 : 1
      const span = flip ? bottom - top + 1 : right - left + 1,
        lines = flip ? right - left + 1 : bottom - top + 1
      const a = contrast(prev, light(prev)),
        c = contrast(b, light(b))
      const index = (u: number, r: number) => left + (flip ? r : u) + (top + (flip ? u : r)) * cols
      const cost = Float32Array.from({ length: span * lines }, (_, j) => {
        const u = j % span,
          i = index(u, Math.floor(j / span))
        return (
          seamCost(
            prev,
            b,
            i,
            Math.abs(a[i]! - c[i]!) + 0.05 * (a[i]! + c[i]!),
            Math.max(protectedArea[i]!, Math.abs((cur.manual?.[i] ?? 128) - 128) / 128),
          ) +
          0.02 * Math.abs((u + 0.5) / span - 0.5)
        )
      })
      const seam = path(cost, span)
      for (let y = 0; y < lines; y++)
        for (let x = 0; x < span; x++) {
          const i = index(x, y)
          if (!prev.data[4 * i + 3] || !b.data[4 * i + 3]) continue
          const offset = (x - seam[y]!) * direction,
            t = width ? clamp(0.5 + offset / (2 * width)) : +(offset >= 0)
          for (let j = 0; j < count - 1; j++) w[order[j]!]![i]! *= 1 - t
          w[k]![i]! *= t
        }
    }
    for (let i = 0; i < n; i++)
      if (w[k]![i]! > 0 && (!prev.data[4 * i + 3] || w[k]![i]! >= 0.5)) {
        prev.data.set(b.data.subarray(4 * i, 4 * i + 4), i * 4)
        protectedArea[i] = Math.abs((cur.manual?.[i] ?? 128) - 128) / 128
      }
  }
}
export function maps(items: Surface[], ref: number, v: Options, scale = 1) {
  const base = items[ref]!.image,
    n = base.width * base.height,
    ghost = new Float32Array(n)
  const scores = items.map(({ image: im }, k) => {
    const focus = v.mode === 'focusStack',
      exposed = v.mode === 'exposureFusion',
      d = im.data
    const edges = focus ? focusMap(im, v, scale) : exposed ? contrast(im, light(im)) : undefined
    if (v.ghost && k !== ref) {
      const a = ghostMap(im, base, v, scale)
      for (let i = 0; i < n; i++) ghost[i] = Math.max(ghost[i]!, a[i]!)
    }
    const score = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const j = 4 * i
      if (!d[j + 3]) continue
      const l = edges?.[i] ?? 0
      score[i] =
        ((focus
          ? (l + 0.003) ** v.sensitivity
          : exposed
            ? exposureWeight(d[j]! / 255, d[j + 1]! / 255, d[j + 2]! / 255, l, v)
            : 1) *
          d[j + 3]!) /
        255
    }
    return score
  })
  const order = items.map((_, i) => i).sort((a, b) => +(a !== ref) - +(b !== ref))
  if (v.seam && (v.mode === 'autoBlend' || v.mode === 'panorama'))
    cut(items, order, scores, v.width * scale)
  const confidence = new Float32Array(n),
    index = new Uint8Array(n),
    total = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    let sum = 0,
      prefer = 0,
      chosen = -1
    for (let k = 0; k < items.length; k++) {
      const a = items[k]!
      const value = a.manual?.[i] ?? 128,
        alpha = a.image.data[4 * i + 3]! / 255
      if (value < 128) scores[k]![i]! *= value / 128
      if (alpha && value > 128 && (value - 128) / 127 > prefer) {
        prefer = (value - 128) / 127
        chosen = k
      }
      sum += scores[k]![i]!
    }
    if (sum < 1e-24) {
      sum = 0
      for (let j = 0; j < items.length; j++) {
        const a = items[j]!,
          t = (a.image.data[4 * i + 3]! / 255) * Math.min(1, (a.manual?.[i] ?? 128) / 128)
        sum += t
        scores[j]![i] = t
      }
    }
    if (!sum && chosen < 0) continue
    const protect =
      base.data[i * 4 + 3] && (items[ref]!.manual?.[i] ?? 128) > 0 ? ghost[i]! * v.ghost : 0
    let max = 0
    for (let j = 0; j < scores.length; j++) {
      const a = scores[j]!,
        t = (a[i]! / (sum || 1)) * (1 - protect) + (ref === j ? protect : 0)
      a[i] = t * (1 - prefer) + (j === chosen ? prefer : 0)
      total[i]! += a[i]!
      if (a[i]! > max) {
        max = a[i]!
        index[i] = j
      }
    }
    confidence[i] = max
  }
  return { scores, index, confidence, ghost, total }
}
