import type { Point, Size } from '../../core/types/geometry'
import {
  bounds,
  guard,
  identity,
  inverse,
  mapQuad,
  mul,
  normalized,
  project,
  pt,
  rect,
  scale,
  translate,
  type Matrix,
} from '../transform/matrix'
import { resized, fit } from '../channels/pixels'
import { align } from '../luma/exposure'
import type { Image } from '../channels/png'
import type { Options, Input, Source } from './model'
import { overlap } from './geometry'
import { check } from '../file/project/limits'
type Mode = Options['alignment']
export type Pair = { a: Point; b: Point }
type Feature = Point & {
  score: number
  angle: number
  scale: number
  vector: Float32Array
  oriented: Float32Array
}
const distance = (a: Point, b: Point) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2
function patch(gray: Float32Array, w: number, x: number, y: number, angle: number) {
  const c = Math.cos(angle),
    s = Math.sin(angle),
    a = new Float32Array(64)
  let sum = 0,
    total = 0
  for (let j = -7, k = 0; j <= 7; j += 2)
    for (let i = -7; i <= 7; i += 2) {
      const v = gray[Math.round(y + i * s + j * c) * w + Math.round(x + i * c - j * s)]!
      a[k++] = v
      sum += v
      total += v * v
    }
  const div = Math.sqrt(Math.max(1, total - (sum * sum) / 64))
  for (let i = 0; i < 64; i++) a[i] = (a[i]! - sum / 64) / div
  return a
}
// Shi–Tomasi minimum eigenvalue and normalized, oriented contrast patches.
export function detect(image: Image, limit = 320) {
  const result: Feature[] = []
  for (const factor of [1, 0.78, 0.6]) {
    const w = Math.round(factor * image.width),
      h = Math.round(factor * image.height)
    if (w < 26 || h < 26) break
    const { data: d } = factor === 1 ? image : resized(image, { width: w, height: h }, 'bilinear')
    const gray = new Float32Array(w * h),
      xx = new Float32Array(w * h),
      xy = new Float32Array(w * h),
      yy = new Float32Array(w * h)
    for (let i = 0; i < w * h; i++) gray[i] = (d[4 * i]! + 2 * d[4 * i + 1]! + d[4 * i + 2]!) * 0.25
    for (let i = w; i < w * (h - 1); i++) {
      const x = gray[i + 1]! - gray[i - 1]!,
        y = gray[i + w]! - gray[i - w]!
      xx[i] = x * x
      xy[i] = x * y
      yy[i] = y * y
    }
    const cells = new Map<number, { x: number; y: number; score: number }>(),
      step = Math.max(6, Math.floor(Math.sqrt((w * h) / 460)))
    for (let y = 11; y < h - 11; y++)
      for (let x = 11; x < w - 11; x++) {
        const i = y * w + x
        if (d[i * 4 + 3]! < 80) continue
        let a = 0,
          b = 0,
          c = 0
        for (let j = -w; j <= w; j += w)
          for (let k = -1; k <= 1; k++) {
            const t = i + j + k
            a += xx[t]!
            b += xy[t]!
            c += yy[t]!
          }
        const score = a + c - Math.sqrt((a - c) ** 2 + 4 * b * b)
        if (score < 600) continue
        const key = Math.floor(y / step) * w + Math.floor(x / step)
        if ((cells.get(key)?.score ?? 0) < score) cells.set(key, { x, y, score })
      }
    const list = [...cells.values()].sort((a, b) => b.score - a.score)
    const chosen: Point[] = []
    for (const p of list) {
      if (chosen.some((q) => distance(q, p) < 25)) continue
      chosen.push(p)
      let gx = 0,
        gy = 0
      for (let j = -6; j <= 6; j++)
        for (let i = -6; i <= 6; i++)
          if (i * i + j * j <= 36) {
            const v = gray[(p.y + j) * w + p.x + i]!
            gx += i * v
            gy += j * v
          }
      const angle = Math.atan2(gy, gx)
      result.push({
        x: ((p.x + 0.5) * image.width) / w,
        y: ((p.y + 0.5) * image.height) / h,
        angle,
        scale: 1 / factor,
        score: p.score,
        vector: patch(gray, w, p.x, p.y, 0),
        oriented: patch(gray, w, p.x, p.y, angle),
      })
      if (chosen.length >= limit * (factor === 1 ? 0.5 : 0.25)) break
    }
  }
  return result
}
export function matches(a: Feature[], b: Feature[]) {
  const reverse = new Int32Array(b.length).fill(-1),
    min = new Float32Array(b.length).fill(Infinity)
  const pairs: { i: number; j: number; d: number }[] = []
  for (const [i, p] of a.entries()) {
    let best = Infinity,
      next = Infinity,
      ix = -1
    for (const [j, q] of b.entries()) {
      let x = 0,
        y = 0
      for (let k = 0; k < 64; k++) {
        x += (p.vector[k]! - q.vector[k]!) ** 2
        y += (p.oriented[k]! - q.oriented[k]!) ** 2
        if (x > next && y > next && x > min[j]! && y > min[j]!) break
      }
      const d = Math.min(x, y)
      if (d < min[j]!) {
        reverse[j] = i
        min[j] = d
      }
      if (d < best) {
        next = best
        best = d
        ix = j
      } else if (d < next) next = d
    }
    if (best < 0.82 && best < 0.72 * next) pairs.push({ i, j: ix, d: best })
  }
  const out: Pair[] = []
  for (const { i, j } of pairs.sort((a, b) => a.d - b.d)) {
    if (reverse[j] !== i) continue
    const p = a[i]!,
      q = b[j]!
    if (!out.some((z) => distance(z.a, p) < 16 || distance(z.b, q) < 16))
      out.push({ a: pt(p.x, p.y), b: pt(q.x, q.y) })
  }
  return out
}
function solve(rows: number[][], n: number) {
  const t = Array.from({ length: n }, () => new Float64Array(n + 1))
  for (const r of rows)
    for (let i = 0; i < n; i++) for (let j = 0; j <= n; j++) t[i]![j]! += r[i]! * r[j]!
  for (let i = 0; i < n; i++) {
    let p = i
    for (let j = i + 1; j < n; j++) if (Math.abs(t[j]![i]!) > Math.abs(t[p]![i]!)) p = j
    const a = t[p]!,
      d = a[i]!
    guard(Math.abs(d) > 1e-10)
    t[p] = t[i]!
    t[i] = a
    for (let k = i; k <= n; k++) a[k]! /= d
    for (let j = 0; j < n; j++)
      if (j !== i) {
        const b = t[j]!,
          q = b[i]!
        for (let k = i; k <= n; k++) b[k]! -= a[k]! * q
      }
  }
  return t.map((r) => r[n]!)
}
function norm(points: Point[]) {
  const x = points.reduce((n, p) => n + p.x, 0) / points.length,
    y = points.reduce((n, p) => n + p.y, 0) / points.length
  const r = Math.sqrt(points.reduce((n, p) => n + distance(p, { x, y }), 0) / points.length)
  guard(r > 0.001)
  return mul(scale(1 / r), translate(-x, -y))
}
export function estimateMatrix(pairs: Pair[], mode: Mode): Matrix {
  guard(pairs.length > 0)
  if (mode === 'translation')
    return translate(
      ...((['x', 'y'] as const).map(
        (k) => pairs.reduce((sum, p) => sum + p.b[k] - p.a[k], 0) / pairs.length,
      ) as [number, number]),
    )
  const a = norm(pairs.map((p) => p.a)),
    b = norm(pairs.map((p) => p.b)),
    rows: number[][] = []
  for (const p of pairs) {
    const { x, y } = project(a, p.a),
      { x: u, y: v } = project(b, p.b)
    if (mode === 'similarity') rows.push([x, -y, 1, 0, u], [y, x, 0, 1, v])
    else {
      const z = mode === 'perspective'
      rows.push(
        [x, y, 1, 0, 0, 0, ...(z ? [-u * x, -u * y] : []), u],
        [0, 0, 0, x, y, 1, ...(z ? [-v * x, -v * y] : []), v],
      )
    }
  }
  const m = solve(rows, rows[0]!.length - 1)
  const h: Matrix =
    mode === 'similarity'
      ? [m[0]!, -m[1]!, m[2]!, m[1]!, m[0]!, m[3]!, 0, 0, 1]
      : [m[0]!, m[1]!, m[2]!, m[3]!, m[4]!, m[5]!, m[6] ?? 0, m[7] ?? 0, 1]
  const result = mul(inverse(b), mul(h, a))
  inverse(result)
  return result
}
export function robust(pairs: Pair[], mode: Mode, src: Size, ref: Size) {
  const need = mode === 'translation' ? 1 : mode === 'similarity' ? 2 : mode === 'affine' ? 3 : 4
  if (pairs.length < Math.max(5, need + 2)) return
  let seed = 3813,
    best: Pair[] = [],
    cost = Infinity
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let trial = 0; trial < (need === 1 ? pairs.length : 260); trial++) {
    const subset = new Set<Pair>()
    if (need === 1) subset.add(pairs[trial]!)
    while (subset.size < need) subset.add(pairs[Math.floor(random() * pairs.length)]!)
    try {
      const m = normalized(estimateMatrix([...subset], mode), src)
      const inliers = pairs.filter((p) => distance(project(m, p.a), p.b) < 6.25)
      if (inliers.length < Math.max(need + 2, 5, best.length)) continue
      const error = inliers.reduce((n, p) => n + distance(project(m, p.a), p.b), 0)
      if (inliers.length > best.length || error < cost) {
        best = inliers
        cost = error
      }
      if (cost < 1e-8 && best.length === pairs.length) break
    } catch {
      continue
    }
  }
  if (best.length < 5) return
  try {
    const m = normalized(estimateMatrix(best, mode), src),
      quad = mapQuad(m, rect(src))
    const box = bounds(quad),
      shared = overlap(box, { ...ref, x: 0, y: 0 }),
      spread = bounds(best.map((p) => p.a))
    if (
      box.width > src.width * 6 ||
      box.height > src.height * 6 ||
      shared.width * shared.height <
        0.035 * Math.min(ref.width * ref.height, src.width * src.height) ||
      spread.width < src.width * 0.08 ||
      spread.height < src.height * 0.08
    )
      return
    const error = Math.sqrt(
      best.reduce((n, p) => n + distance(project(m, p.a), p.b), 0) / best.length,
    )
    const ratio = best.length / pairs.length,
      confidence = Math.min(1, ratio * 1.3) * Math.min(1, best.length / 10) * Math.exp(-error / 4)
    if (ratio < 0.26 || confidence < 0.36 || error > 2.4) return
    return { matrix: m, ratio, error, confidence, points: best.length, mode, inliers: best }
  } catch {
    return
  }
}
type Edge = {
  matrix: Matrix
  confidence: number
  ratio: number
  error: number
  points: number
  mode: Mode
  inliers: Pair[]
}
function compare(a: Image, b: Image, x: Feature[], y: Feature[], mode: Mode) {
  const pairs = matches(x, y)
  let best: Edge | undefined
  if (mode === 'auto' || mode === 'translation') {
    if (a.width === b.width && a.height === b.height) {
      const v = align(b, a)
      if (v.reliable && v.confidence > 0.87 && (x.length || y.length))
        best = {
          matrix: translate(v.x, v.y),
          confidence: v.confidence,
          ratio: 0,
          error: 0,
          points: 0,
          mode: 'translation',
          inliers: [],
        }
    }
  }
  for (const k of mode === 'auto'
    ? (['translation', 'similarity', 'affine', 'perspective'] as const)
    : [mode]) {
    const e = robust(pairs, k, a, b)
    if (
      e &&
      (!best ||
        e.confidence > best.confidence + 0.025 ||
        (e.points > best.points * 1.15 && e.confidence >= best.confidence * 0.87))
    )
      best = e
    if (best && best.confidence > 0.975 && best.ratio > 0.95) break
  }
  return { best, pairs }
}
export function register(
  items: Input[],
  reference: string,
  mode: Mode,
  progress?: (n: number) => void,
) {
  const rows = items.filter((a) => a.s.enabled)
  check(rows.length >= 2 && rows.length <= 20 && mode !== 'manual', 'chMissing')
  const images = rows.map((a) => {
    const s = fit(a.image, rows.length > 8 ? 380 : 680)
    return s.width === a.image.width && s.height === a.image.height
      ? a.image
      : resized(a.image, s, 'bilinear')
  })
  const features = images.map((im) => detect(im, rows.length > 8 ? 148 : 320))
  const scales = images.map((a, i) =>
    scale(a.width / rows[i]!.s.width, a.height / rows[i]!.s.height),
  )
  const edges: { i: number; j: number; e: Edge; pairs: Pair[] }[] = [],
    scores = features.map((a) => a.length / 10000)
  for (let i = 0; i < rows.length; i++)
    for (let j = 0; j < i; j++) {
      const { best: e, pairs } = compare(images[i]!, images[j]!, features[i]!, features[j]!, mode)
      progress?.((i * (i - 1) + 2 * (j + 1)) / (rows.length * (rows.length - 1)))
      if (!e) continue
      scores[i]! += e.confidence
      scores[j]! += e.confidence
      edges.push({ i, j, e, pairs })
    }
  const index = rows.findIndex((a) => a.s.id === reference),
    r = index < 0 ? scores.indexOf(Math.max(...scores)) : index
  const result = new Map<number, Source>([
    [
      r,
      {
        ...rows[r]!.s,
        matrix: [...identity],
        manual: false,
        confidence: 1,
        ratio: 1,
        error: 0,
        points: features[r]!.length,
      },
    ],
  ])
  const debug: Record<string, { pair: Pair; good: boolean }[]> = {}
  for (;;) {
    const next = edges
      .filter((a) => result.has(a.i) !== result.has(a.j))
      .sort((a, b) => b.e.confidence - a.e.confidence)[0]
    if (!next) break
    const { i, j, e, pairs } = next,
      reverse = result.has(i),
      to = reverse ? i : j,
      from = reverse ? j : i,
      s = rows[from]!.s
    try {
      const edge = mul(
        inverse(scales[to]!),
        mul(reverse ? inverse(e.matrix) : e.matrix, scales[from]!),
      )
      const dest = result.get(to)!,
        matrix = normalized(mul(dest.matrix, edge), s)
      const transform = (k: number, m: Matrix, p: Point) => project(mul(m, inverse(scales[k]!)), p)
      debug[s.id] = pairs.slice(0, 300).map((p) => ({
        pair: {
          a: transform(from, matrix, reverse ? p.b : p.a),
          b: transform(to, dest.matrix, reverse ? p.a : p.b),
        },
        good: e.inliers.includes(p),
      }))
      result.set(from, {
        ...s,
        matrix,
        confidence: Math.min(e.confidence, dest.confidence),
        points: e.points,
        ratio: e.ratio,
        error: e.error / scales[to]![0],
        manual: false,
      })
    } catch {
      edges.splice(edges.indexOf(next), 1)
    }
  }
  return {
    reference: rows[r]!.s.id,
    sources: rows.map(
      ({ s }, i) =>
        result.get(i) ?? { ...s, points: features[i]!.length, ratio: 0, error: 0, confidence: 0 },
    ),
    debug,
  }
}
