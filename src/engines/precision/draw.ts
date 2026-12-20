import type { Point, Bounds, Size } from '../../core/types/geometry'
import { screenPoint, getVisibleDocumentBounds, type View } from '../render/coordinates'
import { pt, angle, sub, add } from '../transform/matrix'
import {
  dimensionSegment,
  clipped,
  factor,
  ticks,
  readings,
  rad,
  along,
  direction,
  dist,
} from './math'
import { indexed, type Dimension, type Mark, type Precision } from './model'
import { drawGrid, printFrames, circle, line, handles, type Sheet } from './grid'
import type { Prefs } from './snap'
type Ink = CanvasRenderingContext2D
export function label(c: Ink, p: Point, text: string, color = '#ffd16c', font = 12) {
  c.save()
  c.font = font + 'px system-ui'
  c.textBaseline = 'middle'
  const w = c.measureText(text).width
  c.fillStyle = 'rgba(18,22,30,.91)'
  c.fillRect(p.x - 5, p.y - font * 0.75, w + 10, font * 1.5)
  c.fillStyle = color
  c.fillText(text, p.x, p.y)
  c.restore()
}
function arrow(c: Ink, a: Point, b: Point, d: Dimension) {
  const r = d.size
  c.save()
  c.translate(a.x, a.y)
  c.rotate(rad(angle(sub(b, a))))
  if (d.arrow === 'tick') line(c, pt(-r / 2, r / 2), pt(r / 2, -r / 2))
  else if (d.arrow === 'dot') {
    circle(c, pt(0, 0), r * 0.4)
    c.fill()
  } else {
    c.beginPath()
    c.moveTo(r, r * 0.4)
    c.lineTo(0, 0)
    c.lineTo(r, -r * 0.4)
    if (d.arrow === 'closed') c.fill()
    else c.stroke()
  }
  c.restore()
}
export function drawMark(
  c: Ink,
  m: Mark,
  s: Precision,
  doc: Sheet,
  map: (p: Point) => Point,
  selected = false,
  exporting = false,
) {
  const points = m.points.map(map),
    a = points[0]!,
    b = points[1]!,
    d = m.dimension
  c.save()
  try {
    c.strokeStyle = c.fillStyle = d?.color ?? '#ffd166'
    c.lineWidth = d?.width ?? 1.5
    let v
    try {
      v = readings(m, s, doc)
    } catch {
      /* incomplete polygon */
    }
    const mid = (a: Point, b: Point) => along(a, sub(b, a), 0.5)
    let at = mid(a, b)
    if (m.kind === 'distance' && d) {
      const { start, l, r } = dimensionSegment(a, b, d)
      if (d.extensions) {
        c.globalAlpha = 0.7
        line(c, start, l)
        line(c, b, r)
        c.globalAlpha = 1
      }
      line(c, l, r)
      arrow(c, l, r, d)
      arrow(c, r, l, d)
      at = mid(l, r)
    } else {
      c.beginPath()
      c.moveTo(a.x, a.y)
      for (const p of points.slice(1)) c.lineTo(p.x, p.y)
      if (m.kind === 'area' && points.length >= 3) {
        c.closePath()
        c.globalAlpha = 0.12
        c.fill()
        c.globalAlpha = 1
      }
      c.stroke()
      if (m.kind === 'angle' && points[2] && v) {
        const start = angle(sub(a, b)),
          end = angle(sub(points[2], b))
        const arc = (end - start + 360) % 360
        const delta = Math.abs(arc - v.angle) < 1e-7 ? v.angle : -v.angle
        const r = Math.max(
          2,
          Math.min(Math.abs(d?.offset ?? 35), dist(a, b) * 0.8, dist(b, points[2]) * 0.8),
        )
        c.beginPath()
        c.arc(b.x, b.y, r, rad(start), rad(start + delta), delta < 0)
        c.stroke()
        const u = along(b, direction(start), r),
          w = along(b, direction(end), r)
        if (d) {
          arrow(c, u, along(b, direction(start + Math.sign(delta) * 5), r), d)
          arrow(c, w, along(b, direction(end - Math.sign(delta) * 5), r), d)
        }
        at = along(b, direction(start + delta / 2), r + 12)
      } else at = add(at, pt(0, -15))
    }
    if (!exporting)
      for (const p of points) {
        circle(c, p, selected ? 4.5 : 3)
        c.fill()
        c.strokeStyle = selected ? 'white' : '#202631'
        c.lineWidth = 1
        c.stroke()
      }
    if (v) {
      let text = v.value
      if (selected && !d && m.kind === 'distance')
        text += ' · ' + v.angle.toFixed(2) + '°  Δ ' + v.dx.toFixed(2) + ', ' + v.dy.toFixed(2)
      if (m.kind === 'area') text += ' · P ' + v.perimeter.toFixed(2) + ' ' + v.unit
      const size = d?.font ?? 12
      c.font = size + 'px system-ui'
      label(c, pt(at.x - c.measureText(text).width / 2, at.y), text, d?.textColor, size)
    }
  } finally {
    c.restore()
  }
}
export const bar = 24
export function labels(
  offset: number,
  length: number,
  zoom: number,
  k: number,
  inch: boolean,
  width: (s: string) => number,
) {
  const { pixels, major, minor } = ticks(zoom, k, inch)
  const first = Math.floor(-offset / pixels),
    n = Math.ceil(length / pixels) + 2
  let end = bar
  return Array.from({ length: n }, (_, j) => {
    const i = first + j,
      x = offset + i * pixels,
      text = String(+(major * i).toPrecision(12)),
      w = width(text)
    const show = x >= end && x + w + 4 <= length
    if (show) end = x + w + 10
    return { x, text: show ? text : '', pixels, minor }
  })
}
function rulers(
  c: Ink,
  doc: Sheet,
  s: Precision,
  area: Size,
  view: View,
  cursor?: Point,
  ranges: Bounds[] = [],
) {
  const o = screenPoint(s.origin, doc, area, view)
  for (const vertical of [false, true]) {
    c.save()
    if (vertical) c.transform(0, 1, -1, 0, bar, 0)
    const length = vertical ? area.height : area.width
    c.fillStyle = '#20242d'
    c.fillRect(0, 0, length, bar)
    for (const [i, b] of ranges.entries()) {
      const a = screenPoint(b, doc, area, view)
      c.fillStyle = i ? '#936ede75' : '#48c7f358'
      c.fillRect(vertical ? a.y : a.x, 0, (vertical ? b.height : b.width) * view.zoom, bar)
    }
    c.font = '10px system-ui'
    const k = factor(s.unit, doc.resolution, vertical ? doc.height : doc.width)
    for (const tick of labels(
      vertical ? o.y : o.x,
      length,
      view.zoom,
      k,
      s.unit === 'in',
      (x) => c.measureText(x).width,
    )) {
      c.fillStyle = '#dce2eb'
      if (tick.text) c.fillText(tick.text, tick.x + 2, vertical ? 21 : 11)
      for (let j = 0; j < tick.minor * 2; j++) {
        c.fillStyle = j ? '#929bac' : '#d1dbeb'
        const x = tick.x + (j * tick.pixels) / (2 * tick.minor)
        c.fillRect(
          Math.floor(x),
          vertical ? 0 : j === 0 ? 13 : j === tick.minor ? 16 : 20,
          1,
          j === 0 ? 11 : j === tick.minor ? 8 : 4,
        )
      }
    }
    if (cursor) {
      c.fillStyle = '#ffc167'
      c.fillRect(vertical ? cursor.y : cursor.x, 0, 1, bar)
    }
    c.restore()
  }
  c.fillStyle = '#333b49'
  c.fillRect(0, 0, bar, bar)
  c.fillStyle = '#99dff9'
  c.fillText(s.unit, 4, 15)
}
export interface Feedback {
  cursor?: Point
  ranges?: Bounds[]
  selected?: string[]
  mark?: string
  hint?: string
  hit?: Point
  guide?: string
  controls?: boolean
}
export function paint(
  c: Ink,
  d: Sheet,
  area: Size,
  view: View,
  s: Precision,
  f: Prefs,
  h: Feedback = {},
  mask?: HTMLCanvasElement,
) {
  const map = (p: Point) => screenPoint(p, d, area, view),
    zoom = view.zoom
  const region = getVisibleDocumentBounds(d, area, view)
  c.clearRect(0, 0, area.width, area.height)
  c.save()
  if (f.extras) {
    if (f.grid) {
      drawGrid(c, s.grid, d, region, zoom, map)
      if (s.grid.back && mask) {
        c.globalCompositeOperation = 'destination-out'
        c.drawImage(mask, 0, 0, area.width, area.height)
        c.globalCompositeOperation = 'source-over'
      }
      if (h.controls) {
        for (const [key, p] of Object.entries(handles(s.grid))) {
          const q = map(p)
          c.strokeStyle = '#111'
          c.fillStyle = '#7fe5fd'
          circle(c, q, 5)
          c.fill()
          c.stroke()
          label(
            c,
            add(q, pt(8, 0)),
            (
              { left: 'V1', right: 'V2', third: 'V3', origin: 'O', horizon: 'H' } as Record<
                string,
                string
              >
            )[key]!,
            '#7fe5fd',
            10,
          )
        }
      }
    }
    if (
      (f.pixels || (f.auto && zoom * 100 >= f.pixelZoom)) &&
      zoom >= 2 &&
      (!f.grid || s.grid.type !== 'pixel')
    ) {
      drawGrid(
        c,
        {
          ...s.grid,
          type: 'pixel',
          threshold: 1,
          pattern: 'solid',
          color: f.pixelColor,
          opacity: f.pixelOpacity,
        },
        d,
        region,
        zoom,
        map,
      )
    }
    if (f.guides) {
      c.globalAlpha = f.guideAlpha
      const ids = new Set(h.selected)
      for (const g of indexed(s)) {
        if (!g.visible) continue
        const ab = clipped({ point: map(g.point), angle: g.angle }, { x: 0, y: 0, ...area })
        if (!ab) continue
        c.strokeStyle =
          g.id === h.guide
            ? '#ff48c4'
            : g.locked || f.lock
              ? '#8797aa'
              : ids.has(g.id)
                ? '#ffffff'
                : g.color
        c.lineWidth = ids.has(g.id) ? 1.65 : 1
        line(c, ...ab)
      }
      if (s.print.enabled) {
        c.lineWidth = 1
        c.setLineDash([6, 3])
        for (const [i, b] of printFrames(d, s.print).entries()) {
          const p = map(b)
          c.strokeStyle = ['#fff', '#ff5252', '#47d18c', '#43bddb', '#ffc167'][i]!
          if (b.width >= 0 && b.height >= 0) c.strokeRect(p.x, p.y, b.width * zoom, b.height * zoom)
        }
        c.setLineDash([])
      }
      c.globalAlpha = 1
    }
    if (f.marks) for (const m of s.marks) drawMark(c, m, s, d, map, m.id === h.mark)
    if (h.hit) {
      const a = map(h.hit)
      c.strokeStyle = '#ff48c4'
      circle(c, a, 6)
      c.stroke()
    }
  }
  if (f.rulers) rulers(c, d, s, area, view, h.cursor, h.ranges)
  if (h.hint && h.cursor)
    label(
      c,
      pt(
        Math.max(bar + 4, Math.min(h.cursor.x + 14, area.width - c.measureText(h.hint).width - 65)),
        Math.max(bar + 16, h.cursor.y - 22),
      ),
      h.hint,
    )
  c.restore()
}
