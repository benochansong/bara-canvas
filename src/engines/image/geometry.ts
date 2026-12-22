import { reframeChannels } from '../channels/model'
import { mapStack } from '../filters/model'
import { mapVector, mapPath } from '../vector/model'
import { reframeSelection } from '../selection/filters'
import { mapMask } from '../clipboard/mask'
import { scaled } from '../styles/model'
import { type RasterDocument } from '../../core/document/model'
import { layerDefaults, type Layer } from '../../core/layer/model'
import type { Size, Bounds, Point } from '../../core/types/geometry'
import {
  around,
  bounds,
  clean,
  homography,
  identity,
  length,
  mapQuad,
  mul,
  pt,
  rect,
  rotate,
  scale,
  sub,
  transformed,
  translate,
  type Matrix,
  type Quad,
} from '../transform/matrix'
import { checkSize, layout, roundSize, size, type Fit } from './units'
export function reframe(
  doc: RasterDocument,
  target: Size,
  m: Matrix,
  meta: Record<string, string> = {},
): RasterDocument {
  checkSize(target)
  const { width, height } = target
  const same = m.every((v, i) => Math.abs(v - identity[i]!) < 1e-10)
  if (same && doc.width === width && doc.height === height) return doc
  const layers = doc.layers
    .map((l) =>
      l.type === 'group' || l.type === 'adjustment'
        ? {
            ...l,
            width,
            height,
            ...(l.filterStack ? { filterStack: mapStack(l.filterStack, m) } : {}),
            pasteMask: l.pasteMask && mapMask(l.pasteMask, m),
          }
        : same && l.type !== 'background'
          ? l
          : l.pasteMask && !l.pasteMask.linked
            ? { ...transformed(l, m), pasteMask: mapMask(l.pasteMask, m) }
            : transformed(l, m),
    )
    .map((l) =>
      l.vectorMask && (l.type === 'group' || l.type === 'adjustment' || !l.vectorMask.linked)
        ? { ...l, vectorMask: mapVector(l.vectorMask, m) }
        : l,
    )
  const store = doc.vectors
  return {
    ...doc,
    ...(store
      ? {
          vectors: {
            ...store,
            work: store.work && mapPath(store.work, m),
            saved: store.saved.map((p) => mapPath(p, m)),
          },
        }
      : {}),
    width,
    height,
    layers,
    ...(doc.channels ? { channels: reframeChannels(doc.channels, target, m) } : {}),
    ...(doc.marquee ? { marquee: reframeSelection(doc.marquee, target, m) } : {}),
    metadata: { ...doc.metadata, ...meta, geometryVersion: '1', lastMapping: JSON.stringify(m) },
  }
}
export function resizedDocument(doc: RasterDocument, to: Size, fit: Fit, ppi: number) {
  const { scale: s, x, y, output } = layout(doc, to, fit)
  checkSize(output, ppi)
  const result = reframe(doc, output, mul(translate(x, y), scale(s.width, s.height)))
  const ratio = Math.sqrt(s.width * s.height)
  if (result !== doc && ratio !== 1)
    result.layers = result.layers.map((l) =>
      l.style?.withGeometry ? { ...l, style: scaled(l.style, ratio) } : l,
    )
  return ppi === doc.resolution ? result : { ...result, resolution: ppi }
}
export function displacement(before: Size, after: Size, anchor: number) {
  const axis = (n: number, k: number) => clean(Math.trunc((n * k) / 2))
  return pt(
    axis(after.width - before.width, anchor % 3),
    axis(after.height - before.height, Math.floor(anchor / 3)),
  )
}
export function solid(color: string, x: number, y: number, width: number, height: number): Layer {
  return {
    ...layerDefaults('Canvas', width, height),
    x,
    y,
    transformVersion: 1,
    type: 'background',
    color,
    resourceId: null,
  }
}
export function canvasSize(doc: RasterDocument, to: Size, anchor: number, color?: string) {
  const { x, y } = displacement(doc, to, anchor)
  const result = reframe(doc, to, translate(x, y))
  if (!color || result === doc) return result
  const { width: w, height: h } = to
  const left = Math.max(0, x),
    top = Math.max(0, y),
    right = Math.min(w, x + doc.width),
    bottom = Math.min(h, y + doc.height)
  const pieces = [
    [0, 0, w, top],
    [0, bottom, w, h - bottom],
    [0, top, left, bottom - top],
    [right, top, w - right, bottom - top],
  ]
  const strips = pieces
    .filter((r) => r[2]! > 0 && r[3]! > 0)
    .map((r) => solid(color, r[0]!, r[1]!, r[2]!, r[3]!))
  return { ...result, layers: [...strips, ...result.layers] }
}
export const center = (s: Size) => pt(s.width / 2, s.height / 2)
export const middle = (s: Bounds) => pt(s.x + s.width / 2, s.y + s.height / 2)
export function rotatedBox(b: Bounds, degrees: number) {
  return mapQuad(around(middle(b), rotate(degrees)), rect(b, b))
}
export function fitBox(s: Size, aspect: number): Bounds {
  const w = aspect ? Math.min(s.width, s.height * aspect) : s.width,
    h = aspect ? w / aspect : s.height
  return { x: (s.width - w) / 2, y: (s.height - h) / 2, width: w, height: h }
}
export function cropSize(q: Quad) {
  return roundSize(
    size(
      (length(sub(q[1], q[0])) + length(sub(q[2], q[3]))) / 2,
      (length(sub(q[3], q[0])) + length(sub(q[2], q[1]))) / 2,
    ),
  )
}
export function intersectsDocument(q: Quad, s: Size) {
  const b = rect(s)
  for (const shape of [q, b])
    for (let i = 0; i < 4; i++) {
      const edge = sub(shape[i]!, shape[(i + 1) % 4]!)
      const dots = (v: Quad) => v.map((p) => edge.x * p.y - edge.y * p.x)
      const a = dots(q),
        c = dots(b)
      if (Math.max(...a) <= Math.min(...c) || Math.max(...c) <= Math.min(...a)) return false
    }
  return true
}
export function crop(
  doc: RasterDocument,
  q: Quad,
  to = cropSize(q),
  ppi = doc.resolution,
  interpolation?: Layer['interpolation'],
): RasterDocument {
  checkSize(to, ppi)
  if (!intersectsDocument(q, doc)) throw Error('badCrop')
  const m = homography(q, rect(to))
  const next = reframe(doc, to, m, { lastCrop: JSON.stringify(q) })
  if (next === doc && ppi === doc.resolution) return doc
  return {
    ...next,
    resolution: ppi,
    layers: interpolation
      ? next.layers.map((l) => (l.resourceId ? { ...l, interpolation, transformVersion: 1 } : l))
      : next.layers,
  }
}
export type RotationFit = 'expandFit' | 'keepCanvas' | 'validArea' | 'originalRatio'
export function rotationBounds(s: Size, degrees: number, mode: RotationFit) {
  const { width: w, height: h } = s
  const rad = (degrees * Math.PI) / 180,
    a = Math.abs(Math.cos(rad)),
    b = Math.abs(Math.sin(rad))
  if (mode === 'keepCanvas') return size(w, h)
  if (mode === 'expandFit')
    return size(Math.ceil(clean(w * a + h * b)), Math.ceil(clean(w * b + h * a)))
  const aspect = mode === 'originalRatio' ? w / h : (w * a + h * b) / (w * b + h * a)
  const height = Math.min(w / (aspect * a + b), h / (a + aspect * b))
  return size(Math.floor(clean(height * aspect)), Math.floor(clean(height)))
}
export function rotateImage(
  doc: RasterDocument,
  angle: number,
  fit: RotationFit,
  flip?: 'flipX' | 'flipY',
  color?: string,
) {
  const to = rotationBounds(doc, angle, fit),
    c = center(doc),
    d = center(to)
  const op = flip ? scale(flip === 'flipX' ? -1 : 1, flip === 'flipY' ? -1 : 1) : rotate(angle)
  const next = reframe(doc, to, mul(translate(d.x, d.y), mul(op, translate(-c.x, -c.y))))
  if (color && next !== doc)
    return { ...next, layers: [solid(color, 0, 0, to.width, to.height), ...next.layers] }
  return next
}
export function straighten(a: Point, b: Point, vertical: boolean) {
  if (length(sub(a, b)) < 1e-5) throw Error('badCrop')
  const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  return ((angle + (vertical ? 180 : 270)) % 180) - 90
}
export function validCrop(doc: RasterDocument, quad: Quad, s: Size, ppi: number) {
  try {
    return crop(doc, quad, s, ppi)
  } catch {
    return undefined
  }
}
export function unionCanvas(s: Size, points: Point[]) {
  const b = bounds([...rect(s), ...points])
  const x = Math.floor(clean(b.x)),
    y = Math.floor(clean(b.y))
  return {
    x,
    y,
    width: Math.ceil(clean(b.x + b.width)) - x,
    height: Math.ceil(clean(b.y + b.height)) - y,
  }
}
