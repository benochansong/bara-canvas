import type { Point, Bounds, Size } from '../../core/types/geometry'
import type { Layer } from '../../core/layer/model'
import { project, inverse, matrix, bounds, add, sub, length, angle, pt } from '../transform/matrix'
import type { Guide, Precision, Unit, Mark } from './model'
export {
  screenToViewport,
  documentPoint as viewportToDocument,
  screenPoint as documentToViewport,
  screenToDocument,
  documentToScreen,
} from '../render/coordinates'
export const viewportToScreen = (p: Point, b: Bounds, a: Size) =>
  pt(b.x + (p.x * b.width) / a.width, b.y + (p.y * b.height) / a.height)
export const documentToLayer = (p: Point, l: Layer) => project(inverse(matrix(l)), p)
export const layerToDocument = (p: Point, l: Layer) => project(matrix(l), p)
export const documentToRuler = (p: Point, origin: Point) => sub(p, origin)
export const rulerToDocument = (p: Point, origin: Point) => add(p, origin)
export const unitsPerInch = { mm: 25.4, cm: 2.54, m: 0.0254, in: 1, pt: 72, pc: 6 }
export function factor(unit: Unit, ppi: number, span = 1) {
  if (!(ppi > 0 && span > 0)) throw Error('invalidSize')
  return unit === 'px' ? 1 : unit === '%' ? 100 / span : unitsPerInch[unit] / ppi
}
export const documentToPhysical = (x: number, u: Unit, ppi: number, span?: number) =>
  x * factor(u, ppi, span)
export const physicalToDocument = (x: number, u: Unit, ppi: number, span?: number) =>
  x / factor(u, ppi, span)
export function read(value: string, unit: Unit, ppi: number, span: number) {
  const match = /^\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*(px|mm|cm|m|in|pt|pc|%)?\s*$/i.exec(value)
  if (!match) throw Error('invalidSize')
  const result = physicalToDocument(
    Number(match[1]),
    (match[2]?.toLowerCase() ?? unit) as Unit,
    ppi,
    span,
  )
  if (!Number.isFinite(result) || Math.abs(result) > 1e8) throw Error('invalidSize')
  return result
}
export function measurementFactor(p: Precision, ppi: number, unit = p.unit, span = 1) {
  if (p.mode === 'pixel' || unit === 'px') return 1
  if (unit === '%') return factor(unit, ppi, span)
  if (p.mode === 'calibrated') return (p.mmPerPixel! * unitsPerInch[unit]) / 25.4
  return factor(unit, ppi, span) * (p.mode === 'drawing' ? p.denominator / p.numerator : 1)
}
export const documentToScaledDrawing = (n: number, p: Precision, ppi: number, u?: Unit) =>
  n * measurementFactor(p, ppi, u)
export const scaledDrawingToDocument = (n: number, p: Precision, ppi: number, u?: Unit) =>
  n / measurementFactor(p, ppi, u)
export function calibrate(px: number, value: number, unit: Unit) {
  if (px <= 0 || value <= 0 || unit === 'px' || unit === '%') throw Error('invalidSize')
  return (value * 25.4) / unitsPerInch[unit] / px
}
export const rad = (degrees: number) => (degrees * Math.PI) / 180
export const direction = (a: number) => {
  const turn = ((a % 360) + 360) % 360
  return turn === 0
    ? pt(1, 0)
    : turn === 90
      ? pt(0, 1)
      : turn === 180
        ? pt(-1, 0)
        : turn === 270
          ? pt(0, -1)
          : pt(Math.cos(rad(a)), Math.sin(rad(a)))
}
export function dimensionSegment(a: Point, b: Point, d: NonNullable<Mark['dimension']>, zoom = 1) {
  const h = d.kind === 'horizontal',
    vert = d.kind === 'vertical'
  const start = d.kind === 'diameter' ? sub(a, sub(b, a)) : a
  const offset = direction(h ? -90 : vert ? 0 : angle(sub(b, a)) - 90)
  return {
    start,
    l: along(start, offset, d.offset / zoom),
    r: along(h ? pt(b.x, a.y) : vert ? pt(a.x, b.y) : b, offset, d.offset / zoom),
  }
}
export const along = (a: Point, d: Point, t: number) => pt(a.x + d.x * t, a.y + d.y * t)
export const dist = (a: Point, b: Point) => length(sub(a, b))
const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x
export function nearest(p: Point, g: Pick<Guide, 'point' | 'angle'>) {
  const u = direction(g.angle),
    v = sub(p, g.point)
  return along(g.point, u, v.x * u.x + v.y * u.y)
}
type Line = Pick<Guide, 'point' | 'angle'>
export function intersection(a: Line, b: Line) {
  const u = direction(a.angle),
    v = direction(b.angle),
    d = cross(u, v)
  if (Math.abs(d) < 1e-10) return
  return along(a.point, u, cross(sub(b.point, a.point), v) / d)
}
export function clipped(g: Line, b: Bounds) {
  let lo = -Infinity,
    hi = Infinity
  const d = direction(g.angle)
  for (const k of ['x', 'y'] as const) {
    const min = b[k] - g.point[k],
      max = min + (k === 'x' ? b.width : b.height)
    if (Math.abs(d[k]) < 1e-12) {
      if (min > 0 || max < 0) return
      continue
    }
    const a = min / d[k],
      z = max / d[k]
    lo = Math.max(lo, Math.min(a, z))
    hi = Math.min(hi, Math.max(a, z))
  }
  if (hi < lo) return
  return [along(g.point, d, lo), along(g.point, d, hi)] as const
}
export function ticks(zoom: number, perPixel: number, inches = false) {
  const need = (80 * perPixel) / zoom
  const ten = 10 ** Math.floor(Math.log10(need))
  const choices =
    inches && need <= 1
      ? [1 / 32, 1 / 16, 1 / 8, 1 / 4, 1 / 2, 1]
      : [ten, 2 * ten, 5 * ten, 10 * ten]
  const major = choices.reduce((a, b) =>
    Math.abs(Math.log(b / need)) < Math.abs(Math.log(a / need)) ? b : a,
  )
  const pixels = (major * zoom) / perPixel
  return { major, pixels, minor: inches && major <= 1 ? 4 : 5 }
}
export function geometry(m: Mark) {
  const points = m.points,
    a = points[0]!,
    b = points[1]!,
    v = sub(b, a)
  const delta = {
    dx: v.x,
    dy: v.y,
    distance: length(v),
    angle: angle(v),
    area: 0,
    perimeter: 0,
    box: bounds(points),
  }
  if (m.kind === 'angle') {
    const ba = sub(a, b),
      bc = sub(points[2]!, b)
    if (!length(ba) || !length(bc)) throw Error('invalidMeasure')
    const d = (angle(bc) - angle(ba) + 360) % 360,
      inner = Math.min(d, 360 - d)
    delta.angle = m.direction === 'interior' ? inner : m.direction === 'exterior' ? 360 - inner : d
  }
  if (m.kind === 'area') {
    const n = points.length,
      next = (i: number) => points[(i + 1) % n]!
    for (let i = 0; i < n; i++) {
      const start = points[i]!,
        end = next(i),
        len = dist(start, end)
      if (len < 1e-9) throw Error('invalidMeasure')
      delta.perimeter += len
      delta.area += cross(sub(start, a), sub(end, a))
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue
        const c = points[j]!,
          d = next(j)
        const side = (x: Point, y: Point, z: Point) => cross(sub(y, x), sub(z, x))
        const overlap = (k: keyof Point) =>
          Math.max(Math.min(start[k], end[k]), Math.min(c[k], d[k])) <=
          Math.min(Math.max(start[k], end[k]), Math.max(c[k], d[k]))
        if (
          overlap('x') &&
          overlap('y') &&
          side(start, end, c) * side(start, end, d) <= 0 &&
          side(c, d, start) * side(c, d, end) <= 0
        )
          throw Error('invalidMeasure')
      }
    }
    delta.area = Math.abs(delta.area) / 2
    if (!delta.area) throw Error('invalidMeasure')
  }
  return delta
}
export function readings(m: Mark, p: Precision, doc: Size & { resolution: number }) {
  const g = geometry(m),
    d = m.dimension,
    u = p.mode === 'pixel' ? 'px' : (d?.unit ?? p.unit)
  const x = measurementFactor(p, doc.resolution, u, doc.width),
    y = measurementFactor(p, doc.resolution, u, doc.height)
  const distance = Math.hypot(g.dx * x, g.dy * y)
  const number = (v: number) => v.toFixed(d?.precision ?? 2)
  const size =
    d?.kind === 'diameter'
      ? distance * 2
      : d?.kind === 'horizontal'
        ? Math.abs(g.dx * x)
        : d?.kind === 'vertical'
          ? Math.abs(g.dy * y)
          : distance
  const title =
    m.kind === 'angle'
      ? number(g.angle) + '°'
      : m.kind === 'area'
        ? number(g.area * x * y) + ' ' + u + '²'
        : number(size) + ' ' + u
  const value = (d?.prefix ?? '') + title + (d?.suffix ?? '')
  return {
    ...g,
    value,
    dx: g.dx * x,
    dy: g.dy * y,
    distance,
    area: g.area * x * y,
    perimeter:
      m.kind === 'area'
        ? m.points.reduce((s, a, i) => {
            const b = m.points[(i + 1) % m.points.length]!
            return s + Math.hypot((a.x - b.x) * x, (a.y - b.y) * y)
          }, 0)
        : 0,
    unit: u,
  }
}
