import type { Point } from '../../core/types/geometry'
import { origin } from '../render/coordinates'
import { angle, sub } from '../transform/matrix'
import { dist, type Node } from './path'
import { lp } from '../../stores/lasso'
import { useWorkspace } from '../../stores/workspace'
import { getTab } from '../../services/selection'
import type { Live } from './input'

export function renderer(g: CanvasRenderingContext2D) {
  let frame = 0,
    l: Live = {},
    cache: Node[] | undefined,
    trace = new Path2D(),
    size = 0
  function paint() {
    frame = 0
    const t = getTab(),
      v = lp(),
      o = v.options
    if (!t) return
    const area = useWorkspace.getState().area,
      dpr = devicePixelRatio || 1,
      z = t.view.zoom,
      a = origin(t.doc, area, t.view)
    const width = Math.round(area.width * dpr),
      height = Math.round(area.height * dpr)
    if (g.canvas.width !== width || g.canvas.height !== height) {
      g.canvas.width = width
      g.canvas.height = height
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, area.width, area.height)
    const points = v.compare && v.original ? v.original.points : (l.moving ?? v.path.points)
    const run = l.run ?? []
    if (!o.path || (!points.length && !run.length)) {
      if (size) {
        size = 0
        trace = new Path2D()
      }
      cache = undefined
      return
    }
    const first = (points[0] ?? run[0])!,
      last = (run.at(-1) ?? points.at(-1))!,
      cursor = l.cursor
    g.save()
    g.translate(a.x, a.y)
    g.scale(z, z)
    g.lineJoin = 'round'
    g.lineCap = 'round'
    const src = points.length ? points : run
    if (cache !== src || size > src.length) {
      trace = new Path2D()
      cache = src
      size = 0
    }
    for (; size < src.length; size++) {
      const p = src[size]!
      if (!size) trace.moveTo(p.x, p.y)
      else trace.lineTo(p.x, p.y)
    }
    const path = new Path2D(trace)
    if (points.length) for (const p of run) path.lineTo(p.x, p.y)
    if (v.path.closed) path.closePath()
    const fill = new Path2D(path)
    if (cursor && !v.path.closed) fill.lineTo(cursor.x, cursor.y)
    if (o.fill && !v.preview) {
      g.fillStyle = o.color
      g.globalAlpha = o.opacity / 100
      g.fill(fill, o.rule)
      g.globalAlpha = 1
    }
    function stroke(shape: Path2D, c: string) {
      g.strokeStyle = '#0b1422'
      g.lineWidth = 3.5 / z
      g.stroke(shape)
      g.strokeStyle = c
      g.lineWidth = 1.65 / z
      g.stroke(shape)
    }
    stroke(path, v.error ? '#ff626d' : o.color)
    const join = (p: Point, q: Point, c: string) => {
      const line = new Path2D()
      line.moveTo(p.x, p.y)
      line.lineTo(q.x, q.y)
      stroke(line, c)
    }
    if (v.edge >= 0 && points[v.edge]) {
      const edgePath = new Path2D()
      for (const i of v.pick) if (points[i]) edgePath.lineTo(points[i]!.x, points[i]!.y)
      stroke(edgePath, '#ffd166')
    }
    if (!v.path.closed) {
      if (cursor && !l.pan) join(last, cursor, o.color)
      if (o.closing) {
        g.setLineDash([5 / z, 4 / z])
        join(cursor ?? last, first, '#ffd166')
        g.setLineDash([])
      }
    }
    function dot(p: Point, r: number, c: string) {
      g.beginPath()
      g.arc(p.x, p.y, r / z, 0, Math.PI * 2)
      g.fillStyle = c
      g.strokeStyle = '#111824'
      g.lineWidth = 1.5 / z
      g.fill()
      g.stroke()
    }
    if (o.showPoints) {
      const step = Math.max(1, Math.ceil(points.length / 2500))
      for (let i = 0; i < points.length; i += step) {
        const p = points[i]!
        if (p.k !== 'free' || v.path.closed) dot(p, p.k === 'free' ? 2 : 3, o.color)
      }
      dot(last, 3, o.color)
      dot(first, l.near ? 7 : 4, '#57e6a2')
      if (l.near) dot(first, 3, 'white')
      for (const i of v.edge < 0 ? v.pick : [v.edge, v.pick.at(-1)!])
        if (points[i]) dot(points[i]!, 5, 'white')
    }
    g.restore()
    if (cursor && !v.path.closed && !l.pan && (o.length || o.degrees || l.near)) {
      const text = [
        l.near ? '⤾' : '',
        o.length ? dist(last, cursor).toFixed(1) + ' px' : '',
        o.degrees ? angle(sub(cursor, last)).toFixed(1) + '°' : '',
      ]
        .filter(Boolean)
        .join('  ')
      g.font = '12px system-ui'
      const w = g.measureText(text).width + 16,
        x = Math.max(0, Math.min(area.width - w, a.x + cursor.x * z + 14)),
        y = Math.max(0, Math.min(area.height - 24, a.y + cursor.y * z + 16))
      g.fillStyle = '#091422ef'
      g.fillRect(x, y, w, 24)
      g.fillStyle = l.near ? '#57e6a2' : 'white'
      g.fillText(text, x + 8, y + 16)
    }
  }
  return {
    draw(live: Live) {
      l = live
      if (!frame) frame = requestAnimationFrame(paint)
    },
    dispose() {
      cancelAnimationFrame(frame)
      g.canvas.width = 0
    },
  }
}
