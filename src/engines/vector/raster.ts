import type { Point, Size } from '../../core/types/geometry'
import type { Layer } from '../../core/layer/model'
import { type Matrix, identity, mul, translate } from '../transform/matrix'
import { type Path, type Part, type Vector, world } from './model'
import { outline } from './bezier'
import { adapter, coverage, inDocument } from '../clipboard/mask'
import { density } from '../masks/feather'
import { build, tile, type Mask } from '../selection/mask'
import { writePlane } from '../selection/filters'

type Operand = { op: Part['op']; loops: Point[][] }
export function operands(path: Path, m = identity, tolerance = 0.08) {
  const list: Operand[] = []
  for (const s of path.parts) {
    if (!s.closed) continue
    const loop = outline(s, m, tolerance),
      prev = list.at(-1)
    if (s.op === 'wind' && prev?.op === 'wind') prev.loops.push(loop)
    else list.push({ op: s.op, loops: [loop] })
  }
  return list
}
export function inside(ops: Operand[], winding: ArrayLike<number>, rule: Path['rule']) {
  let v = false
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i]!.op,
      b = rule === 'evenodd' ? !!(winding[i]! & 1) : !!winding[i]
    if (!i) v = b
    else
      v =
        op === 'subtract'
          ? v && !b
          : op === 'intersect'
            ? v && b
            : op === 'exclude'
              ? v !== b
              : v || b
  }
  return v
}
export function contains(ops: Operand[], rule: Path['rule'], p: Point) {
  return inside(
    ops,
    ops.map((o) => {
      let n = 0
      for (const loop of o.loops) {
        let prev = loop.at(-1)!
        for (const a of loop) {
          if (
            a.y > p.y !== prev.y > p.y &&
            p.x < prev.x + ((p.y - prev.y) * (a.x - prev.x)) / (a.y - prev.y)
          )
            n += a.y > prev.y ? 1 : -1
          prev = a
        }
      }
      return n
    }),
    rule,
  )
}
type Edge = { a: Point; k: number; sign: number; end: number; op: number; x: number }
// Scanline interval integration. A sample row is split at exact edge crossings,
// then winding and boolean membership are evaluated before coverage is averaged.
export function scan(path: Path, m: Matrix, w: number, h: number, aa = true, empty = false) {
  const out = new Uint8Array(w * h),
    samples = aa ? 4 : 1,
    ops = operands(path, m)
  if (!ops.length) return empty ? out.fill(255) : out
  const rows = new Map<number, Edge[]>()
  let min = h * samples,
    max = 0
  for (let op = 0; op < ops.length; op++)
    for (const loop of ops[op]!.loops) {
      let prev = loop.at(-1)!
      for (const p of loop) {
        const sign = p.y > prev.y ? 1 : -1,
          a = sign > 0 ? prev : p,
          b = sign > 0 ? p : prev
        prev = p
        const y = Math.max(0, Math.ceil(a.y * samples - 0.5)),
          end = Math.min(h * samples, Math.ceil(b.y * samples - 0.5))
        if (end <= y) continue
        const list = rows.get(y) ?? []
        list.push({ a, k: (b.x - a.x) / (b.y - a.y), sign, end, op, x: 0 })
        rows.set(y, list)
        min = Math.min(y, min)
        max = Math.max(end, max)
      }
    }
  let active: Edge[] = []
  const winding = new Int32Array(ops.length),
    line = new Float64Array(w)
  for (let row = min; row < max; row++) {
    active = active.filter((e) => row < e.end)
    const start = rows.get(row)
    if (start) for (const e of start) active.push(e)
    const y = (row + 0.5) / samples
    for (const e of active) e.x = e.a.x + (y - e.a.y) * e.k
    active.sort((a, b) => a.x - b.x)
    winding.fill(0)
    let left = 0,
      fill = false
    for (const e of active) {
      const right = Math.min(w, Math.max(0, e.x))
      if (fill && right > left) {
        if (!aa) line.fill(1, Math.ceil(left - 0.5), Math.ceil(right - 0.5))
        else
          for (let j = Math.floor(left); j < right; j++)
            line[j]! += Math.min(j + 1, right) - Math.max(j, left)
      }
      winding[e.op]! += e.sign
      fill = inside(ops, winding, path.rule)
      left = right
      if (left >= w) break
    }
    if ((row + 1) % samples === 0 || row + 1 === max) {
      const offset = Math.floor(row / samples) * w
      for (let i = 0; i < w; i++)
        out[offset + i] = Math.min(255, Math.round((line[i]! * 255) / samples))
      line.fill(0)
    }
  }
  return out
}
const cache = new WeakMap<Path, Map<string, Mask>>()
export function raster(p: Path, m: Matrix, size: Size, aa = true, show = false) {
  const { width: w, height: h } = size
  const key = [...m, w, h, +aa, +show, p.revision].join('/')
  let map = cache.get(p)
  if (!map) {
    map = new Map()
    cache.set(p, map)
  }
  let result = map.get(key)
  if (!result) {
    result = writePlane(size, 0, 0, w, h, scan(p, m, w, h, aa, show))
    map.clear()
    map.set(key, result)
  }
  return result
}
export function asRaster(v: Vector, m: Matrix, size: Size, aa = true) {
  return {
    ...adapter(raster(v.path, m, size, aa, v.empty === 'show'))!,
    id: v.id,
    feather: v.feather,
    density: v.density,
    inverted: v.inverted,
  }
}
export function selection(
  v: Vector,
  m: Matrix,
  size: Size,
  effective: boolean,
  aa = true,
  extra = 0,
) {
  if (effective && !v.enabled) return build(size, 255)
  const raw = asRaster(v, m, size, aa)
  const src = effective ? raw : { ...raw, feather: extra, density: 1, inverted: false }
  if (!src.feather && src.density === 1 && !src.inverted) return src.pixels!
  const read = coverage(src)
  return build(size, 0, (_, x, y, w, h) =>
    tile(x, y, w, h, (u, b) => Math.round(read(u + 0.5, b + 0.5) * 255)),
  )
}
export function pointWeight(l: Layer, p: Point) {
  const v = l.vectorMask
  if (!v?.enabled || !v.density) return 1
  const t = world(l, v)
  if (v.feather) {
    const r = Math.min(3000, Math.ceil(v.feather * 3))
    const size = { width: 2 * r + 1, height: 2 * r + 1 }
    const m = mul(translate(r - Math.floor(p.x), r - Math.floor(p.y)), t)
    return coverage(asRaster(v, m, size))(r + 0.5, r + 0.5)
  }
  const ops = operands(v.path, t)
  return density(
    Number((ops.length ? contains(ops, v.path.rule, p) : v.empty === 'show') !== v.inverted),
    v.density,
  )
}
export const combinedAlpha = (alpha: number, raster: number, vector: number) =>
  alpha * raster * vector
export function applyVector(g: CanvasRenderingContext2D, l: Layer, size: Size) {
  const v = l.vectorMask!,
    t = world(l, v),
    { width: w, height: h } = g.canvas
  const { a, b, c, d, e, f } = g.getTransform(),
    screen: Matrix = [a, c, e, b, d, f, 0, 0, 1]
  const r =
    l.pasteMask?.enabled === false || !l.pasteMask
      ? undefined
      : coverage(inDocument(l, l.pasteMask), screen)
  const read = v.feather && v.density ? coverage(asRaster(v, t, size), screen) : undefined
  const data =
    read || !v.density ? undefined : scan(v.path, mul(screen, t), w, h, true, v.empty === 'show')
  const image = g.getImageData(0, 0, w, h),
    bytes = image.data
  for (let i = 0, j = 3; i < w * h; i++, j += 4) {
    if (!bytes[j]) continue
    const x = (i % w) + 0.5,
      y = Math.floor(i / w) + 0.5
    const value = data ? data[i]! / 255 : 1
    const q = read ? read(x, y) : density(v.inverted ? 1 - value : value, v.density)
    bytes[j] = combinedAlpha(bytes[j]!, r ? r(x, y) : 1, q)
  }
  g.putImageData(image, 0, 0)
}
