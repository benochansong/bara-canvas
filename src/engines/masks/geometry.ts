import type { Layer } from '../../core/layer/model'
import { inDocument, type AlphaMask } from '../clipboard/mask'
import {
  matrix,
  project,
  rect,
  mapQuad,
  pt,
  normalized,
  inverse,
  mul,
  scale,
  translate,
  around,
  rotate,
  shear,
  decompose,
  sub,
  clean,
  guard,
  type Matrix,
} from '../transform/matrix'
import type { Point } from '../../core/types/geometry'
export type Placement = 'mxPlace' | 'mxFit' | 'mxCenter'
export const localOrigin = (m: AlphaMask) => m.origin ?? pt(m.width / 2, m.height / 2)
export function geometry(l: Layer, m: AlphaMask) {
  const world = inDocument(l, m).transform
  const q = mapQuad(world, rect(m)),
    pivot = project(world, localOrigin(m))
  const info = decompose(q)
  return {
    ...info,
    world,
    q,
    pivot,
    x: q[0].x,
    y: q[0].y,
    sx: (info.width * 100) / m.width,
    sy: (info.height * 100) / m.height,
  }
}
export function worldMask(l: Layer, m: AlphaMask, world: Matrix) {
  const t = normalized(world, m)
  const local = m.linked ? mul(inverse(matrix(l)), t) : t
  inverse(local)
  return {
    ...m,
    initialTransform: m.initialTransform ?? m.transform,
    transform: local.map(clean) as Matrix,
  }
}
export function transformMask(l: Layer, m: AlphaMask, delta: Matrix) {
  return worldMask(l, m, mul(delta, inDocument(l, m).transform))
}
export function setOrigin(l: Layer, m: AlphaMask, p: Point) {
  const origin = project(inverse(inDocument(l, m).transform), p)
  guard(Math.max(Math.abs(origin.x), Math.abs(origin.y)) <= 1e8)
  return { ...m, origin }
}
export type Field =
  | 'x'
  | 'y'
  | 'width'
  | 'height'
  | 'sx'
  | 'sy'
  | 'rotation'
  | 'flipX'
  | 'flipY'
  | 'skewX'
  | 'skewY'
  | 'pivotX'
  | 'pivotY'
export function numeric(l: Layer, m: AlphaMask, key: Field, value: number, lock = false) {
  guard(Number.isFinite(value))
  const g = geometry(l, m),
    { pivot, world } = g
  if (key === 'x' || key === 'y')
    return transformMask(l, m, key === 'x' ? translate(value - g.x, 0) : translate(0, value - g.y))
  if (key === 'pivotX' || key === 'pivotY')
    return setOrigin(l, m, key === 'pivotX' ? pt(value, pivot.y) : pt(pivot.x, value))
  if (key === 'rotation') return transformMask(l, m, around(pivot, rotate(value - g.rotation)))
  if (key === 'flipX' || key === 'flipY')
    return transformMask(l, m, around(pivot, key === 'flipX' ? scale(-1, 1) : scale(1, -1)))
  if (key === 'skewX' || key === 'skewY') {
    guard(Math.abs(value) <= 85)
    const k = Math.tan((value * Math.PI) / 180)
    return transformMask(l, m, around(pivot, key === 'skewX' ? shear(k, 0) : shear(0, k)))
  }
  const v = value / g[key]
  guard(v > 0.000001)
  const x = key === 'width' || key === 'sx'
  return worldMask(
    l,
    m,
    mul(world, around(localOrigin(m), scale(x || lock ? v : 1, !x || lock ? v : 1))),
  )
}
export function resetTransform(m: AlphaMask): AlphaMask {
  const { initialTransform, ...rest } = m
  delete rest.origin
  return { ...rest, transform: initialTransform ?? m.transform }
}
export function placeMask(source: AlphaMask, l: Layer, placement: Placement, move = false) {
  const layer = matrix(l)
  let w = source.transform
  if (placement === 'mxFit') w = mul(layer, scale(l.width / source.width, l.height / source.height))
  if (placement === 'mxCenter') {
    const offset = sub(
      project(layer, pt(l.width / 2, l.height / 2)),
      project(w, pt(source.width / 2, source.height / 2)),
    )
    w = mul(translate(offset.x, offset.y), w)
  }
  const transform = source.linked ? mul(inverse(layer), w) : w
  normalized(w, source)
  inverse(transform)
  const initialTransform =
    placement === 'mxPlace' && source.initialTransform
      ? source.linked
        ? mul(inverse(layer), source.initialTransform)
        : source.initialTransform
      : undefined
  return { ...source, id: move ? source.id : crypto.randomUUID(), transform, initialTransform }
}
export function unchanged(a: AlphaMask, b: AlphaMask) {
  return (
    a.pixels === b.pixels &&
    a.enabled === b.enabled &&
    a.linked === b.linked &&
    a.inverted === b.inverted &&
    a.density === b.density &&
    a.feather === b.feather &&
    a.transform.every((n, i) => Math.abs(n - b.transform[i]!) < 1e-9) &&
    Math.hypot(localOrigin(a).x - localOrigin(b).x, localOrigin(a).y - localOrigin(b).y) < 1e-9
  )
}
