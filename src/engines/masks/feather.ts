import type { AlphaMask } from '../clipboard/mask'
import type { Size } from '../../core/types/geometry'
import { inverse, project, bounds, rect, mapQuad, type Matrix } from '../transform/matrix'
import { at, disjoint } from '../selection/mask'
import { readPlane } from '../selection/filters'
import { gaussian } from '../modify/feather'

// Results are indexed in document pixels, independent of viewport and export scale.
// Only derived single-channel buffers are retained. The identity of the immutable
// tile set changes on paint, even if the mask id survives undo or file import.
const edge = 512,
  limit = 80 * 1024 ** 2
export type Patch = { x: number; y: number; data: Uint8Array | number }
const ids = new WeakMap<object, number>()
let serial = 0,
  bytes = 0
const entries = new Map<string, Patch>()
export const featherBytes = () => bytes
export function clearFeather() {
  entries.clear()
  bytes = 0
}
function prefix(m: AlphaMask) {
  const p = m.pixels!
  if (!ids.has(p)) ids.set(p, ++serial)
  return [ids.get(p), m.id, m.feather, ...m.transform].join('/') + '/'
}
function save(key: string, p: Patch) {
  const cost = (v?: Patch) => (v?.data instanceof Uint8Array ? v.data.byteLength : 0)
  bytes += cost(p) - cost(entries.get(key))
  entries.delete(key)
  entries.set(key, p)
  while (bytes > limit || entries.size > 1536) {
    const first = entries.keys().next().value!
    bytes -= cost(entries.get(first))
    entries.delete(first)
  }
}
export function hydrate(m: AlphaMask, patches: Patch[]) {
  const key = prefix(m)
  for (const p of patches) save(key + p.x + '/' + p.y, p)
}
export function density(value: number, d: number) {
  return d === 1 ? value : 1 - d * (1 - value)
}
const aligned = (m: AlphaMask) =>
  m.transform.every((v, i) => Math.abs(v - Number(i % 4 === 0)) < 1e-9)
const batch = (m: AlphaMask) => aligned(m) && (m.feather > 12 || m.width * m.height <= edge ** 2)
function fullPlane(m: AlphaMask) {
  const { width: w, height: h } = m
  const result: Patch[] = []
  const uniform = !Object.keys(m.pixels!.tiles).length
  const data = uniform
    ? undefined
    : gaussian(readPlane(m.pixels!, 0, 0, w, h), w, m.feather, 'moClamp', false, true)
  for (let y = 0; y < h; y += edge)
    for (let x = 0; x < w; x += edge) {
      if (!data) {
        result.push({ x, y, data: m.pixels!.base })
        continue
      }
      const tile = new Uint8Array(edge * edge)
      for (let j = 0; j < Math.min(edge, h - y); j++) {
        const i = (y + j) * w + x
        tile.set(data.subarray(i, i + Math.min(edge, w - x)), j * edge)
      }
      result.push({ x, y, data: tile })
    }
  return result
}
const clamp = (x: number, n: number) => Math.max(0, Math.min(n - 1, x))
function createTile(m: AlphaMask, back: Matrix, x: number, y: number): Patch {
  const a = m.pixels!,
    sigma = m.feather
  const pad = sigma <= 12 ? Math.ceil(3 * sigma) : 3 * Math.ceil(sigma)
  const box = { x: x - pad, y: y - pad, width: edge + 2 * pad, height: edge + 2 * pad }
  const straight = !back[6] && !back[7]
  if (straight && !a.base) {
    const local = bounds(mapQuad(back, rect(box, box)))
    if (disjoint(a.box, local.x, local.y, local.width, local.height)) return { x, y, data: 0 }
  }
  // Extend the edge on the untransformed document grid. A translated or
  // rotated mask still has transparent space outside its local extent.
  const extend = aligned(m)
  if (extend && !Object.keys(a.tiles).length) return { x, y, data: a.base }
  const w = box.width
  const plane = new Uint8Array(w * w)
  let lo = 255,
    hi = 0
  for (let j = 0, k = 0; j < w; j++) {
    const v = box.y + j + 0.5
    for (let i = 0; i < w; i++, k++) {
      const u = box.x + i + 0.5
      const f = back[6] * u + back[7] * v + back[8]
      const sx = Math.floor((back[0] * u + back[1] * v + back[2]) / f),
        sy = Math.floor((back[3] * u + back[4] * v + back[5]) / f)
      const b = !f ? 0 : extend ? at(a, clamp(sx, a.width), clamp(sy, a.height)) : at(a, sx, sy)
      plane[k] = b
      lo = Math.min(lo, b)
      hi = Math.max(hi, b)
    }
  }
  if (lo === hi) return { x, y, data: lo }
  const blurred = gaussian(plane, w, sigma, 'moClamp', false, true)
  const data = new Uint8Array(edge * edge)
  for (let j = 0; j < edge; j++) {
    const start = (j + pad) * w + pad
    data.set(blurred.subarray(start, start + edge), j * edge)
  }
  return { x, y, data }
}
export function precompute(m: AlphaMask, s: Size) {
  const out: Patch[] = []
  if (!m.feather || !m.pixels || !m.density) return out
  if (batch(m)) return fullPlane(m)
  const back = inverse(m.transform)
  for (let y = 0; y < s.height; y += edge)
    for (let x = 0; x < s.width; x += edge) out.push(createTile(m, back, x, y))
  return out
}
export function softened(m: AlphaMask, screen: Matrix) {
  const prefixKey = prefix(m),
    back = inverse(m.transform),
    toDoc = inverse(screen)
  const grid = aligned(m),
    whole = batch(m)
  let last: Patch | undefined
  return (x: number, y: number) => {
    const p = project(toDoc, { x, y }),
      u = Math.floor(p.x),
      v = Math.floor(p.y)
    if (grid && (u < 0 || v < 0 || u >= m.width || v >= m.height))
      return density(m.inverted ? 1 : 0, m.density)
    const left = Math.floor(u / edge) * edge,
      top = Math.floor(v / edge) * edge
    if (!last || last.x !== left || last.y !== top) {
      const key = prefixKey + left + '/' + top
      if (!entries.has(key) && whole) hydrate(m, fullPlane(m))
      last = entries.get(key) ?? createTile(m, back, left, top)
      save(key, last)
    }
    const value =
      (typeof last.data === 'number' ? last.data : last.data[(v - top) * edge + u - left]!) / 255
    return density(m.inverted ? 1 - value : value, m.density)
  }
}
