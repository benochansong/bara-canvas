import { origin } from '../render/coordinates'
import { lp } from '../../stores/lasso'
import { mg } from '../../stores/magnetic'
import { getTab } from '../../services/selection'
import { useWorkspace } from '../../stores/workspace'
import type { Point, Bounds } from '../../core/types/geometry'
import type { Frame } from './engine'
import type { Node } from '../lasso/path'
import type { Span } from './model'
import { radius } from './settings'

export type Ink = {
  cursor?: Point
  target?: Point
  region?: Bounds
  span?: Span
  near?: boolean
  run?: Node[]
}
export function renderer(g: CanvasRenderingContext2D, back: CanvasRenderingContext2D) {
  let frame = 0,
    bitmap: Frame | undefined,
    dirty = true
  const ink: Ink = {}
  function paint() {
    frame = 0
    const t = getTab()
    if (!t) return
    const m = mg(),
      v = lp(),
      o = v.options,
      area = useWorkspace.getState().area
    const z = t.view.zoom,
      a = origin(t.doc, area, t.view),
      dpr = window.devicePixelRatio || 1
    const { points, magnetic, closed } = v.path
    const w = Math.round(area.width * dpr),
      h = Math.round(area.height * dpr)
    for (const c of [back, g]) {
      if (c.canvas.width !== w || c.canvas.height !== h) {
        c.canvas.width = w
        c.canvas.height = h
        dirty = true
      }
      c.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    if (dirty) {
      dirty = false
      back.clearRect(0, 0, area.width, area.height)
      if (m.show && bitmap && m.style.view !== 'selOriginal') {
        const { box, scale, pixels } = bitmap
        const c = document.createElement('canvas')
        c.width = box.width
        c.height = box.height
        const b = c.getContext('2d')!
        const image = b.createImageData(box.width, box.height)
        image.data.set(pixels)
        b.putImageData(image, 0, 0)
        back.globalAlpha = m.style.opacity / 100
        back.imageSmoothingEnabled = false
        back.drawImage(
          c,
          a.x + box.x * scale * z,
          a.y + box.y * scale * z,
          c.width * scale * z,
          c.height * scale * z,
        )
        c.width = 0
      }
    }
    g.clearRect(0, 0, area.width, area.height)
    g.save()
    g.translate(a.x, a.y)
    g.scale(z, z)
    g.lineJoin = 'round'
    g.lineCap = 'round'
    function stroke(p: Path2D, color: string, width = 1.6) {
      g.strokeStyle = '#071525'
      g.lineWidth = (width + 1.8) / z
      g.stroke(p)
      g.lineWidth = width / z
      g.strokeStyle = color
      g.stroke(p)
    }
    const line = (p: Point, b: Point, c: string) => {
      const s = new Path2D()
      s.moveTo(p.x, p.y)
      s.lineTo(b.x, b.y)
      stroke(s, c, 1)
    }
    function route(src: Point[], from = 0, to = src.length, close = false) {
      const p = new Path2D()
      for (let i = from; i < to; i++) {
        const q = src[i]!
        if (i === from) p.moveTo(q.x, q.y)
        else p.lineTo(q.x, q.y)
      }
      if (close) p.closePath()
      return p
    }
    const dot = (p: Point, r: number, c: string, square = false) => {
      const u = r / z
      g.beginPath()
      if (square) g.rect(p.x - u, p.y - u, 2 * u, 2 * u)
      else g.arc(p.x, p.y, u, 0, Math.PI * 2)
      g.fillStyle = c
      g.fill()
      g.strokeStyle = '#071222'
      g.lineWidth = 1.4 / z
      g.stroke()
    }
    const { cursor: p, target: b, region, span, run } = ink
    if (m.style.region && region) {
      g.strokeStyle = '#f3ce61'
      g.setLineDash([4 / z, 4 / z])
      g.lineWidth = 1 / z
      g.strokeRect(region.x, region.y, region.width, region.height)
      g.setLineDash([])
    }
    const anchors = magnetic?.anchors ?? []
    if (points.length) {
      const path = route(points, 0, points.length, closed)
      const trail = run ?? span?.points
      if (o.fill && !v.preview) {
        const fill = new Path2D(path)
        if (!closed && trail) for (const q of trail) fill.lineTo(q.x, q.y)
        g.fillStyle = 'rgba(84,200,255,.13)'
        g.fill(fill, o.rule)
      }
      stroke(path, o.color)
      for (const [i, anchor] of anchors.entries()) {
        if (!i && !closed) continue
        const chosen = m.selected === i && m.segment
        if (!chosen && !anchor.fixed && anchor.confidence >= m.options.weak) continue
        const j = i || anchors.length,
          sub = route(points, anchors[j - 1]!.index, i ? anchor.index + 1 : points.length)
        if (!i) sub.lineTo(points[0]!.x, points[0]!.y)
        stroke(sub, chosen ? '#c6a3ff' : anchor.fixed ? '#dde6ff' : '#ff9860', 2.2)
      }
      if (trail?.length) {
        stroke(route(trail), span?.limited && !run ? '#ff895e' : '#ffd166')
        if (!closed && o.closing && points.length > 2) {
          g.setLineDash([4 / z, 5 / z])
          line(trail.at(-1)!, points[0]!, '#ffd166')
          g.setLineDash([])
        }
      }
      if (o.showPoints)
        for (const [i, k] of anchors.entries()) {
          const pt = points[k.index]!
          dot(
            pt,
            ink.near && !i ? 7 : m.selected === i ? 5.5 : !i ? 5 : 3.8,
            m.selected === i ? '#be94ff' : !i ? '#ffd166' : k.kind === 'auto' ? '#58e4ad' : '#fff',
            k.kind !== 'auto',
          )
          if (k.locked) dot(pt, 1.8, '#283447')
        }
    }
    if (p && m.status !== 'panning') {
      const r = radius(m.options, z)
      if (m.style.cursor === 'mgFull') {
        const ring = new Path2D()
        ring.arc(p.x, p.y, r, 0, 2 * Math.PI)
        g.fillStyle = '#51d1ff10'
        g.fill(ring)
        stroke(ring, '#ccedff', 1)
      }
      const s = m.style.cursor === 'mgCompact' ? 3 : 7
      line({ x: p.x - s / z, y: p.y }, { x: p.x + s / z, y: p.y }, 'white')
      line({ x: p.x, y: p.y - s / z }, { x: p.x, y: p.y + s / z }, 'white')
      if (m.style.target && b) {
        line(p, b, m.weak ? '#ff9860' : '#ffd166')
        dot(b, 3, m.weak ? '#ff9860' : '#ffd166')
      }
      g.translate(p.x, p.y)
      g.scale(1 / z, 1 / z)
      if (m.style.cursor === 'mgStandard' || m.style.cursor === 'mgCompact') {
        const icon = new Path2D('M10 -10 v5 a5 5 0 0 0 10 0 v-5 h-3 v5 a2 2 0 0 1-4 0 v-5 Z')
        stroke(icon, '#9be3ff')
      }
      g.font = 'bold 14px system-ui'
      g.strokeStyle = '#101520'
      g.fillStyle = 'white'
      g.lineWidth = 2.5
      const label = { replace: '', add: '+', subtract: '−', intersect: '∩' }[v.mode ?? o.mode]
      g.strokeText(label, 11, 14)
      g.fillText(label, 11, 14)
    }
    g.restore()
  }
  const draw = (background = false) => {
    if (background) dirty = true
    if (!frame) frame = requestAnimationFrame(paint)
  }
  return {
    ink,
    draw,
    image(v?: Frame) {
      bitmap = v
      draw(true)
    },
    dispose() {
      cancelAnimationFrame(frame)
      g.canvas.width = back.canvas.width = 0
    },
  }
}
export type Renderer = ReturnType<typeof renderer>
