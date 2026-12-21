import { z } from 'zod'
import type { Layer } from '../../core/layer/model'
import type { Point, Bounds } from '../../core/types/geometry'
import { pt, identity, project, matrix, mul, inverse, type Matrix } from '../transform/matrix'
const coord = z.number().min(-1e8).max(1e8),
  point = z.strictObject({ x: coord, y: coord })
const uid = z.uuid(),
  rev = z.int().nonnegative(),
  name = z.string().trim().min(1).max(128)
const transform = z
  .tuple([coord, coord, coord, coord, coord, coord, coord, coord, coord])
  .refine((v) => {
    try {
      inverse(v)
      return true
    } catch {
      return false
    }
  })
// All controls are absolute points in the path's local coordinate system.
export const operations = ['wind', 'add', 'subtract', 'intersect', 'exclude'] as const
export const kinds = ['corner', 'smooth', 'symmetric'] as const
export const anchorSchema = z.strictObject({
  id: uid,
  x: coord,
  y: coord,
  in: point.nullable(),
  out: point.nullable(),
  kind: z.enum(kinds),
})
const part = z
  .strictObject({
    id: uid,
    closed: z.boolean(),
    anchors: z.array(anchorSchema).min(1).max(50000),
    op: z.enum(operations),
  })
  .refine((p) => !p.closed || p.anchors.length >= 3)
export const pathSchema = z
  .strictObject({
    id: uid,
    name,
    parts: z.array(part).max(2048),
    rule: z.enum(['nonzero', 'evenodd']),
    revision: rev,
    visible: z.boolean(),
  })
  .refine((p) => count(p) <= 50000)
export const vectorsSchema = z.strictObject({
  version: z.literal(1),
  work: pathSchema.optional(),
  saved: z.array(pathSchema).max(128),
})
export const vectorSchema = z.strictObject({
  id: uid,
  version: z.literal(1),
  path: pathSchema,
  empty: z.enum(['show', 'hide']),
  enabled: z.boolean(),
  linked: z.boolean(),
  inverted: z.boolean(),
  density: z.number().min(0).max(1),
  feather: z.number().min(0).max(1000),
  transform,
  initial: transform,
  origin: point.optional(),
  revision: rev,
})
export type Anchor = z.infer<typeof anchorSchema>
export type Part = z.infer<typeof part>
export type Path = z.infer<typeof pathSchema>
export type Vectors = z.infer<typeof vectorsSchema>
export type Vector = z.infer<typeof vectorSchema>
export const id = () => crypto.randomUUID()
export const xy = (p: Point) => pt(p.x, p.y)
export const anchor = (p: Point, kind: Anchor['kind'] = 'corner'): Anchor => ({
  ...xy(p),
  kind,
  id: id(),
  in: null,
  out: null,
})
export const component = (anchors: Anchor[], closed = false, op: Part['op'] = 'wind'): Part => ({
  anchors,
  closed,
  op,
  id: id(),
})
export const path = (name: string, parts: Part[] = []): Path => ({
  id: id(),
  name,
  parts,
  visible: true,
  revision: 0,
  rule: 'nonzero',
})
export function count(p: { parts: Part[] }) {
  return p.parts.reduce((n, a) => n + a.anchors.length, 0)
}
export function validateVectors(layers: Layer[], store?: Vectors) {
  const ids = new Set<string>()
  const take = (s: string) => {
    if (ids.has(s)) throw Error('invalidProject')
    ids.add(s)
  }
  function check(p: Path) {
    take(p.id)
    for (const part of p.parts) {
      take(part.id)
      for (const a of part.anchors) take(a.id)
    }
  }
  for (const l of layers) {
    ids.add(l.id)
    if (l.pasteMask) ids.add(l.pasteMask.id)
  }
  if (store?.work) check(store.work)
  store?.saved.forEach(check)
  for (const l of layers)
    if (l.vectorMask) {
      const v = l.vectorMask
      if (l.type === 'background' || l.localFilter || l.retouch) throw Error('invalidProject')
      take(v.id)
      check(v.path)
      const m = world(l, v)
      for (const s of v.path.parts) {
        let sign = 0
        for (const a of s.anchors)
          for (const p of [a, a.in, a.out])
            if (p) {
              const w = m[6] * p.x + m[7] * p.y + m[8]
              if (sign * w < 0 || Math.abs(w) < 1e-9) throw Error('invalidProject')
              sign = Math.sign(w)
            }
      }
    }
  if (ids.size > 200000 + layers.length * 2) throw Error('tooLarge')
}
export const copyPart = (s: Part): Part => ({
  ...s,
  id: id(),
  anchors: s.anchors.map((a) => ({
    ...a,
    id: id(),
    in: a.in && xy(a.in),
    out: a.out && xy(a.out),
  })),
})
export const copyPath = (p: Path, name = p.name): Path => ({
  ...p,
  id: id(),
  revision: 0,
  name,
  parts: p.parts.map(copyPart),
})
export function mapped(a: Anchor, m: Matrix): Anchor {
  return { ...a, ...project(m, a), in: a.in && project(m, a.in), out: a.out && project(m, a.out) }
}
export function mapPath(p: Path, m: Matrix, pick?: (a: Anchor, s: Part) => boolean): Path {
  if (m.every((n, i) => n === identity[i])) return { ...p, revision: p.revision + 1 }
  return {
    ...p,
    revision: p.revision + 1,
    parts: p.parts.map((s) => ({
      ...s,
      anchors: s.anchors.map((a) => (!pick || pick(a, s) ? mapped(a, m) : a)),
    })),
  }
}
export const base = (l: Layer) => (l.type === 'group' ? identity : matrix(l))
export const world = (l: Layer, v: Vector) => (v.linked ? mul(base(l), v.transform) : v.transform)
export function createVector(l: Layer, p: Path, empty: Vector['empty'] = 'hide'): Vector {
  const transform = inverse(base(l))
  return {
    id: id(),
    version: 1,
    path: copyPath(p),
    enabled: true,
    linked: true,
    inverted: false,
    empty,
    density: 1,
    feather: 0,
    transform,
    initial: transform,
    revision: 0,
  }
}
export const mapVector = (v: Vector, m: Matrix): Vector => ({
  ...v,
  transform: mul(m, v.transform),
  initial: mul(m, v.initial),
  revision: v.revision + 1,
})
export const toggleLink = (l: Layer, v: Vector): Vector => ({
  ...mapVector(v, v.linked ? base(l) : inverse(base(l))),
  linked: !v.linked,
})
export const duplicateVector = (v: Vector): Vector => ({
  ...v,
  id: id(),
  path: copyPath(v.path),
  revision: 0,
})
export function shape(b: Bounds, ellipse = false, op: Part['op'] = 'wind') {
  const { x, y, width: w, height: h } = b
  if (!ellipse)
    return component(
      [pt(x, y), pt(x + w, y), pt(x + w, y + h), pt(x, y + h)].map((p) => anchor(p)),
      true,
      op,
    )
  const k = (4 * (Math.SQRT2 - 1)) / 3
  return component(
    [0, 1, 2, 3].map((i) => {
      const a = (i * Math.PI) / 2,
        c = Math.cos(a),
        s = Math.sin(a)
      const p = pt(x + (w * (1 + c)) / 2, y + (h * (1 + s)) / 2),
        dx = (-s * w * k) / 2,
        dy = (c * h * k) / 2
      return { ...anchor(p, 'symmetric'), in: pt(p.x - dx, p.y - dy), out: pt(p.x + dx, p.y + dy) }
    }),
    true,
    op,
  )
}
