import type { Point, Size, Bounds } from '../../core/types/geometry'
import { pt, sub, angle, rect } from '../transform/matrix'
import type { Grid, Print } from './model'
import { along, clipped, direction, dist, physicalToDocument, rad } from './math'
export type Sheet = Size & { resolution: number }
export const baseline = (g: Grid) => g.type === 'baseline' || g.type === 'typography'
export function spacing(g: Grid, d: Sheet) {
  const scale = g.type === 'polar' ? 1 : g.divisions
  return g.type === 'pixel'
    ? pt(1, 1)
    : pt(
        physicalToDocument(g.x, g.unit, d.resolution, d.width) / scale,
        physicalToDocument(g.y, g.unit, d.resolution, d.height) / scale,
      )
}
export function basis(g: Grid, d: Sheet) {
  const s = spacing(g, d),
    iso = g.type === 'isometric'
  const origin = g.type === 'pixel' ? pt(0, 0) : g.origin
  const a = iso ? (Math.atan(Math.tan(rad(g.axis)) * g.stretch) * 180) / Math.PI : 0
  const turn = g.type === 'pixel' ? 0 : g.rotate
  const u = direction(turn + a),
    v = direction(turn + (iso ? 180 - a : 90))
  const x = iso ? (s.x * Math.cos(rad(g.axis))) / Math.cos(rad(a)) : s.x,
    y = iso ? x : s.y
  const det = u.x * v.y - u.y * v.x
  return {
    origin,
    u,
    v,
    x,
    y,
    det,
    at: (i: number, j: number) => along(along(origin, u, i * x), v, j * y),
    local: (p: Point) => {
      const r = sub(p, origin)
      return pt((r.x * v.y - r.y * v.x) / det / x, (r.y * u.x - r.x * u.y) / det / y)
    },
  }
}
export const polarStep = (g: Grid) => (g.end - g.start) / g.rays
export const polarPoint = (g: Grid, doc: Sheet, i: number, j: number) =>
  along(g.origin, direction(g.start + i * polarStep(g)), spacing(g, doc).x * j)
export function handles(g: Grid) {
  const h: Record<string, Point> = {}
  if (g.type === 'polar' || g.type === 'perspective') h.origin = g.origin
  if (g.type === 'perspective') {
    h.horizon = pt(g.origin.x, g.horizon)
    h.left = pt(g.left, g.horizon)
    if (g.points >= 2) h.right = pt(g.right, g.horizon)
    if (g.points === 3) h.third = g.third
  }
  return h
}
export function printFrames(d: Sheet, s: Print) {
  const x = (n: number) => physicalToDocument(n, s.unit, d.resolution, d.width),
    y = (n: number) => physicalToDocument(n, s.unit, d.resolution, d.height)
  const frame = (l: number, t: number, r = l, b = t) => ({
    x: l,
    y: t,
    width: d.width - l - r,
    height: d.height - t - b,
  })
  const boxes = [
    frame(0, 0),
    frame(-x(s.bleed), -y(s.bleed)),
    frame(x(s.safe), y(s.safe)),
    frame(x(s.left), y(s.top), x(s.right), y(s.bottom)),
  ]
  if (s.spine) boxes.push(frame((d.width - x(s.spine)) / 2, 0))
  return boxes
}
type Ink = CanvasRenderingContext2D
export function line(c: Ink, a: Point, b: Point) {
  c.beginPath()
  c.moveTo(a.x, a.y)
  c.lineTo(b.x, b.y)
  c.stroke()
}
export function circle(c: Ink, a: Point, r: number) {
  c.beginPath()
  c.arc(a.x, a.y, r, 0, Math.PI * 2)
}
// Range iteration uses an integer multiple of the original period. Panning cannot shift phase.
export function range(min: number, max: number, pixels: number, threshold: number, major: number) {
  if (!(pixels > 0) || !Number.isFinite(min + max + pixels)) return []
  const stride =
    pixels >= threshold ? 1 : major * Math.max(1, Math.ceil(threshold / (pixels * major)))
  const first = Math.ceil(min / stride) * stride
  const count = Math.min(5000, Math.max(0, Math.floor((max - first) / stride) + 1))
  return Array.from({ length: count }, (_, i) => first + i * stride)
}
export function drawGrid(
  c: Ink,
  g: Grid,
  d: Sheet,
  b: Bounds,
  z: number,
  map: (v: Point) => Point,
) {
  if (b.width <= 0 || b.height <= 0) return
  const corners = rect(b, b),
    step = spacing(g, d),
    major = g.major * g.divisions
  const style = (bold: boolean, color?: string) => {
    c.globalAlpha = bold ? g.opacity : g.minorOpacity
    c.strokeStyle = c.fillStyle = color ?? (bold ? g.color : g.minor)
  }
  const segment = (p: Point, deg: number) => {
    const ab = clipped({ point: p, angle: deg }, b)
    if (ab) line(c, map(ab[0]), map(ab[1]))
  }
  c.save()
  const tl = map(b)
  c.beginPath()
  c.rect(tl.x, tl.y, b.width * z, b.height * z)
  c.clip()
  c.setLineDash(g.pattern === 'dashed' ? [6, 4] : g.pattern === 'dotted' ? [1, 3] : [])
  if (g.type === 'polar') {
    const center = map(g.origin),
      radius = step.x * g.rings,
      dir = Math.sign(g.end - g.start)
    const max = Math.max(...corners.map((v) => dist(g.origin, v)))
    const min = dist(
      g.origin,
      pt(
        Math.max(b.x, Math.min(g.origin.x, b.x + b.width)),
        Math.max(b.y, Math.min(g.origin.y, b.y + b.height)),
      ),
    )
    for (const i of range(
      Math.max(1, min / step.x),
      Math.min(g.rings, max / step.x),
      step.x * z,
      g.threshold,
      g.major,
    )) {
      style(i % g.major === 0)
      c.beginPath()
      c.arc(center.x, center.y, i * step.x * z, rad(g.start), rad(g.end), dir < 0)
      c.stroke()
    }
    const count = g.rays + (Math.abs(g.end - g.start) >= 360 ? 0 : 1)
    for (let i = 0; i < count; i++) {
      const end = map(polarPoint(g, d, i, g.rings)),
        bold = i % g.angleMajor === 0
      style(bold)
      line(c, center, end)
      if (g.labels && (bold || Math.abs(rad(polarStep(g)) * radius * z) > 40)) {
        c.globalAlpha = Math.min(1, g.opacity * 2)
        c.fillText(+(g.start + i * polarStep(g)).toFixed(2) + '°', end.x + 3, end.y)
      }
    }
    if (g.center) {
      style(true)
      circle(c, center, 4)
      c.fill()
    }
  } else if (g.type === 'perspective') {
    const h = handles(g)
    style(true)
    segment(h.horizon!, 0)
    for (const key of ['left', 'right', 'third']) {
      const v = h[key]
      if (!v) continue
      const base = key === 'third' ? 0 : 90
      const n = Math.min(g.rays, 360)
      for (let i = -n; i <= n; i++) {
        const target = along(
          g.origin,
          direction(base + g.rotate),
          i * (key === 'third' ? step.x : step.y),
        )
        if (dist(target, v) < 1e-8) continue
        style(i % g.major === 0, key === 'right' ? g.axisColor : undefined)
        segment(v, angle(sub(target, v)))
      }
    }
  } else {
    const m = basis(g, d),
      local = corners.map(m.local),
      dots = g.type === 'dot' || g.pattern === 'cross'
    const domain = (values: number[], gap: number) =>
      range(
        Math.min(...values) - 1,
        Math.max(...values) + 1,
        gap * z,
        Math.max(g.threshold, dots ? 9 : 1.75),
        major,
      )
    const xs = domain(
        local.map((p) => p.x),
        Math.abs(m.det * m.x),
      ),
      ys = domain(
        local.map((p) => p.y),
        Math.abs(m.det * m.y),
      )
    if (dots) {
      if (xs.length * ys.length <= 140000)
        for (const i of xs)
          for (const j of ys) {
            const p = map(m.at(i, j))
            style(i % major === 0 && j % major === 0)
            if (g.pattern === 'cross') {
              c.fillRect(p.x - 2, p.y - 0.5, 4, 1)
              c.fillRect(p.x - 0.5, p.y - 2, 1, 4)
            } else c.fillRect(p.x - 1, p.y - 1, 2, 2)
          }
    } else {
      const pixel = g.type === 'pixel'
      if (!pixel || z >= 2) {
        if (!baseline(g))
          for (const i of xs) {
            style(pixel || i % major === 0)
            segment(m.at(i, 0), angle(m.v))
          }
        for (const j of ys) {
          style(pixel || j % major === 0, g.type === 'isometric' ? g.axisColor : undefined)
          segment(m.at(0, j), angle(m.u))
        }
        if (g.type === 'isometric' && g.vertical) {
          for (const k of domain(
            local.map((p) => p.x - p.y),
            step.x * Math.cos(rad(g.axis)),
          )) {
            style(k % major === 0)
            segment(m.at(k, 0), 90 + g.rotate)
          }
        }
      }
    }
  }
  c.restore()
}
