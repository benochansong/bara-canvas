import { reframePath } from '../lasso/path'
import { at, build, disjoint, tile, key, type Mask, type Selection } from './mask'
import type { Size } from '../../core/types/geometry'
import { project, inverse, rect, bounds, mapQuad, type Matrix } from '../transform/matrix'
export type Method = 'nearest' | 'bilinear' | 'highQuality'
function cubic(n: number) {
  const d = Math.abs(n)
  return d <= 1 ? 1 + d * d * (1.5 * d - 2.5) : 2 + d * (-4 + d * (2.5 - 0.5 * d))
}
export function resample(m: Mask, s: Size, t: Matrix, method: Method = 'bilinear') {
  const [a, b, c, d, e, f, g, h, j] = inverse(t)
  const simple =
    a === 1 &&
    e === 1 &&
    !b &&
    !d &&
    !g &&
    !h &&
    j === 1 &&
    Number.isInteger(c) &&
    Number.isInteger(f)
  if (simple && !c && !f && m.width === s.width && m.height === s.height) return m
  if (!m.count) return build(s)
  const bound =
    g || h
      ? undefined
      : bounds(
          mapQuad(
            t,
            rect(
              { width: m.box.width + 4, height: m.box.height + 4 },
              { x: m.box.x - 2, y: m.box.y - 2 },
            ),
          ),
        )
  return build(s, 0, (_, x, y, w, height) => {
    if (bound && disjoint(bound, x, y, w, height)) return 0
    if (
      simple &&
      !(c % 256) &&
      !(f % 256) &&
      x + c >= 0 &&
      y + f >= 0 &&
      x + c + w <= m.width &&
      y + f + height <= m.height
    ) {
      const v = m.tiles[((y + f) >> 8) * 32 + ((x + c) >> 8)] ?? m.base
      if (typeof v === 'number' || (w === 256 && height === 256)) return v
    }
    return tile(x, y, w, height, (x, y) => {
      if (simple) return at(m, x + c, y + f)
      x += 0.5
      y += 0.5
      const z = g * x + h * y + j
      if (Math.abs(z) < 1e-12) return 0
      const u = (a * x + b * y + c) / z,
        v = (d * x + e * y + f) / z
      if (method === 'nearest') return at(m, Math.floor(u), Math.floor(v))
      const i = Math.floor(u - 0.5),
        k = Math.floor(v - 0.5),
        p = u - 0.5 - i,
        q = v - 0.5 - k
      if (method === 'bilinear')
        return Math.round(
          (1 - q) * ((1 - p) * at(m, i, k) + p * at(m, i + 1, k)) +
            q * ((1 - p) * at(m, i, k + 1) + p * at(m, i + 1, k + 1)),
        )
      let n = 0
      for (let r = -1; r <= 2; r++)
        for (let c = -1; c <= 2; c++) n += at(m, i + c, k + r) * cubic(c - p) * cubic(r - q)
      return Math.min(255, Math.max(0, Math.round(n)))
    })
  })
}
// Preserve editable tips only when a transformed ellipse is still representable.
function remapRecipe(recipe: Selection['recipe'], t: Matrix, s: Size): Selection['recipe'] {
  if (recipe?.kind === 'range') {
    const samples = recipe.samples.map((v) => {
      const p = project(t, { x: v.x + 0.5, y: v.y + 0.5 })
      return { ...v, x: Math.floor(p.x), y: Math.floor(p.y) }
    })
    if (samples.some((p) => p.x < 0 || p.y < 0 || p.x >= s.width || p.y >= s.height)) return
    return { ...recipe, width: s.width, height: s.height, samples }
  }
  if (recipe?.kind !== 'quick') return recipe
  const [a, b, c, d, e, f, g, h, j] = t
  const scale = Math.hypot(a, d)
  if (
    !scale ||
    g ||
    h ||
    j !== 1 ||
    Math.abs(scale - Math.hypot(b, e)) > 1e-6 ||
    Math.abs(a * b + d * e) > 1e-6
  )
    return
  const strokes = recipe.strokes.map((v) => {
    const r = (v.angle * Math.PI) / 180
    const angle =
      ((Math.atan2(d * Math.cos(r) + e * Math.sin(r), a * Math.cos(r) + b * Math.sin(r)) * 180) /
        Math.PI +
        360) %
      360
    return {
      ...v,
      size: v.size * scale,
      angle,
      points: v.points.map((p) => ({ ...p, x: a * p.x + b * p.y + c, y: d * p.x + e * p.y + f })),
    }
  })
  if (
    strokes.some(
      (v) =>
        v.size < 1 ||
        v.size > 2000 ||
        v.points.some((p) => p.x < 0 || p.x >= s.width || p.y < 0 || p.y >= s.height),
    )
  )
    return
  return { ...recipe, strokes }
}
export function reframeSelection(state: Selection, s: Size, t: Matrix): Selection {
  const memo = new Map<Mask, Mask>()
  const convert = (m: Mask) => {
    let n = memo.get(m)
    if (!n) {
      n = resample(m, s, t)
      memo.set(m, n)
    }
    return n
  }
  return {
    ...state,
    recipe: remapRecipe(state.recipe, t, s),
    paths: state.paths?.map((p) => reframePath(p, t)),
    revision: state.revision + 1,
    active: state.active && convert(state.active),
    previous: state.previous && convert(state.previous),
    saved: state.saved.map((slot) => ({
      ...slot,
      recipe: remapRecipe(slot.recipe, t, s),
      mask: convert(slot.mask),
      revision: slot.revision + 1,
    })),
  }
}
// Separable sliding windows. Outside the document, extend the nearest edge value.
function pass(
  src: Uint8Array,
  out: Uint8Array,
  width: number,
  height: number,
  r: number,
  vertical: boolean,
) {
  const stride = vertical ? width : 1,
    n = vertical ? height : width
  const sums = new Int32Array(stride)
  for (let line = 0; line < (vertical ? 1 : height); line++) {
    const base = line * width
    for (let p = 0; p < stride; p++) sums[p] = src[base + p]! * (r + 1)
    for (let k = 1; k <= r; k++) {
      const start = base + Math.min(k, n - 1) * stride
      for (let p = 0; p < stride; p++) sums[p] = sums[p]! + src[start + p]!
    }
    for (let k = 0; k < n; k++) {
      const start = base + k * stride,
        left = base + Math.max(0, k - r) * stride,
        right = base + Math.min(n - 1, k + r + 1) * stride
      for (let p = 0; p < stride; p++) {
        out[start + p] = Math.round(sums[p]! / (2 * r + 1))
        sums[p] = sums[p]! + src[right + p]! - src[left + p]!
      }
    }
  }
}
export function feather(m: Mask, radius: number) {
  if (!Number.isFinite(radius) || radius < 0 || radius > 1000) throw Error('invalidSize')
  if (!radius || !m.count || !Object.keys(m.tiles).length) return m
  const r = Math.max(1, Math.round(radius / 2)),
    passes = radius < 2 ? 1 : 3,
    pad = r * passes
  const x0 = Math.max(0, m.box.x - pad),
    y0 = Math.max(0, m.box.y - pad)
  const w = Math.min(m.width, m.box.x + m.box.width + pad) - x0,
    h = Math.min(m.height, m.box.y + m.box.height + pad) - y0
  const a = readPlane(m, x0, y0, w, h),
    b = new Uint8Array(a.length)
  for (let n = 0; n < passes; n++) {
    pass(a, b, w, h, r, false)
    pass(b, a, w, h, r, true)
  }
  return writePlane(m, x0, y0, w, h, a)
}
export function readPlane(m: Mask, x0: number, y0: number, w: number, h: number) {
  const a = new Uint8Array(w * h)
  for (let y = Math.max(0, Math.floor(y0 / 256) * 256); y < Math.min(m.height, y0 + h); y += 256)
    for (let x = Math.max(0, Math.floor(x0 / 256) * 256); x < Math.min(m.width, x0 + w); x += 256) {
      const tw = Math.min(256, m.width - x),
        th = Math.min(256, m.height - y)
      const t = m.tiles[key(x, y)] ?? m.base
      const left = Math.max(x, x0),
        right = Math.min(x + tw, x0 + w)
      if (!t || left >= right) continue
      for (let k = Math.max(y, y0); k < Math.min(y + th, y0 + h); k++) {
        const start = (k - y0) * w + left - x0,
          offset = (k - y) * tw + left - x
        if (typeof t === 'number') a.fill(t, start, start + right - left)
        else a.set(t.subarray(offset, offset + right - left), start)
      }
    }

  return a
}
export function writePlane(m: Size, x0: number, y0: number, w: number, h: number, a: Uint8Array) {
  return build(m, 0, (_, x, y, tw, th) => {
    if (x + tw <= x0 || y + th <= y0 || x >= x0 + w || y >= y0 + h) return 0
    const buf = new Uint8Array(tw * th)
    const l = Math.max(x, x0),
      end = Math.min(x + tw, x0 + w)
    for (let k = Math.max(y, y0); k < Math.min(y + th, y0 + h); k++) {
      const off = (k - y0) * w + l - x0
      buf.set(a.subarray(off, off + end - l), (k - y) * tw + l - x)
    }
    return buf
  })
}
