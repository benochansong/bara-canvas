import type { Size } from '../../core/types/geometry'
import { build, combine, walk, type Mask, type Mode } from '../selection/mask'
import { contours } from '../selection/contours'
import { feather } from '../selection/filters'
import { box, clean, valid, type EdgeOptions, type Node } from './path'
import { processPath, type Processing } from './sampling'

type Edge = { a: Node; b: Node; wind: number; x: number }
export function raster(s: Size, points: Node[], o: EdgeOptions) {
  if (!valid(points)) throw Error('lpInvalid')
  const b = box(points)
  const left = Math.max(0, Math.floor(b.x)),
    right = Math.min(s.width, Math.ceil(b.x + b.width))
  const top = Math.max(0, Math.floor(b.y)),
    bottom = Math.min(s.height, Math.ceil(b.y + b.height))
  if (left >= right || top >= bottom) return build(s)
  const n = o.aa ? 8 : 1,
    edges: Edge[] = [],
    live: Edge[] = []
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]!
    if (p.y === q.y) return
    const [a, b, wind] = p.y < q.y ? ([p, q, 1] as const) : ([q, p, -1] as const)
    if (b.y > top && a.y < bottom) edges.push({ a, b, wind, x: 0 })
  })
  edges.sort((a, b) => a.a.y - b.a.y)
  // Integrate subrows analytically along x. Every span changes at most four deltas.
  const w = right - left,
    diff = new Float64Array(w + 2),
    band = new Uint8Array(w * 256)
  function change(x: number, d: number) {
    const z = Math.min(w, Math.max(0, x - left))
    if (!o.aa) {
      // Keep centers on an exact right edge out, even after slope division roundoff.
      diff[Math.ceil(z - 0.5 - 1e-10)]! += d
      return
    }
    const i = Math.floor(z),
      f = z - i
    diff[i]! += (1 - f) * d
    diff[i + 1]! += f * d
  }
  let index = 0,
    bandY = -1,
    work = 0
  function row(y: number) {
    diff.fill(0)
    for (let k = 0; k < n; k++) {
      const v = y + (k + 0.5) / n
      while (index < edges.length && edges[index]!.a.y <= v) live.push(edges[index++]!)
      if ((work += live.length) > 30000000) throw Error('lpLimit')
      let count = 0
      for (const e of live) {
        if (e.b.y <= v) continue
        e.x = e.a.x + (e.b.x - e.a.x) * ((v - e.a.y) / (e.b.y - e.a.y))
        live[count++] = e
      }
      live.length = count
      live.sort((a, b) => a.x - b.x)
      let winding = 0
      for (const e of live) {
        const before = winding
        winding = o.rule === 'evenodd' ? winding ^ 1 : winding + e.wind
        if (!before && winding) change(e.x, 1)
        else if (before && !winding) change(e.x, -1)
      }
    }
    let total = 0
    const start = (y - bandY) * w
    for (let i = 0; i < w; i++) {
      total += diff[i]!
      band[start + i] = Math.round((total * 255) / n)
    }
  }
  return build(s, 0, (_, x, y, tw, th) => {
    if (x >= right || x + tw <= left || y >= bottom || y + th <= top) return 0
    const y0 = Math.max(y, top),
      end = Math.min(y + th, bottom)
    if (y !== bandY) {
      bandY = y
      for (let j = y0; j < end; j++) row(j)
    }
    const out = new Uint8Array(tw * th)
    const a = Math.max(x, left),
      len = Math.min(right, x + tw) - a
    for (let j = y0; j < end; j++) {
      const i = (j - y) * w + a - left
      out.set(band.subarray(i, i + len), (j - y) * tw + a - x)
    }
    return out
  })
}
export function same(a: Mask | undefined, b: Mask) {
  if (!a || a.width !== b.width || a.height !== b.height || a.sum !== b.sum || a.count !== b.count)
    return false
  let ok = true
  walk(a, (i) => {
    if (!ok) return
    const u = a.tiles[i] ?? a.base,
      v = b.tiles[i] ?? b.base
    if (u === v) return
    if (typeof u === 'number' || typeof v === 'number') {
      ok = false
      return
    }
    for (let j = 0; j < u.length; j++)
      if (u[j] !== v[j]) {
        ok = false
        break
      }
  })
  return ok
}
export type Job = Size & {
  points: Node[]
  settings: Processing & EdgeOptions
  mode: Mode
  old?: Mask
  processOnly?: boolean
}
export function solve(j: Job) {
  const points = processPath(clean(j.points), j.settings)
  if (!valid(points)) throw Error('lpInvalid')
  if (j.processOnly) return { points }
  const raw = raster(j, points, j.settings)
  if (!raw.count) throw Error('lpEmpty')
  const mask = combine(j.old, feather(raw, j.settings.radius), j.mode)
  return { points, mask, unchanged: same(j.old, mask), lines: contours(mask) }
}
