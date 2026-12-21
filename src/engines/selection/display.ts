import type { Tab } from '../../stores/workspace'
import { prefs } from '../../stores/selection'
import type { Size } from '../../core/types/geometry'
import { at, type Mask } from './mask'
import { contours } from './contours'
import { origin } from '../render/coordinates'
import { handles, mapQuad, rect, reference, project } from '../transform/matrix'
export function display(
  g: CanvasRenderingContext2D,
  ant: CanvasRenderingContext2D,
  t: Tab,
  s: Size,
  o: ReturnType<typeof prefs>,
  m?: Mask,
) {
  const { draft: r, quick, boundary, reverse, opacity, speed } = o
  const draft = r?.session === t.session ? r : undefined
  const transform = draft?.matrix ?? o.transform
  if (!m && !draft) {
    g.canvas.width = ant.canvas.width = 0
    return
  }
  const view =
      o.radius !== undefined && o.view === 'selAnts' ? 'selRed' : quick ? 'selRed' : o.view,
    z = t.view.zoom,
    p = origin(t.doc, s, t.view)
  const dpr = window.devicePixelRatio || 1
  const w = Math.round(s.width * dpr),
    h = Math.round(s.height * dpr)
  for (const c of [g, ant]) {
    if (c.canvas.width !== w) c.canvas.width = w
    if (c.canvas.height !== h) c.canvas.height = h
    c.resetTransform()
    c.clearRect(0, 0, w, h)
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  if (!w || !h) return
  const point = (x: number, y: number) => {
    const v = transform ? project(transform, { x, y }) : { x, y }
    return { x: p.x + v.x * z, y: p.y + v.y * z }
  }
  if (m && !o.hidden && view !== 'selAnts' && view !== 'selOriginal') {
    const rgb =
      view === 'selBlue'
        ? [37, 128, 255]
        : view === 'selBlack'
          ? [0, 0, 0]
          : view === 'selWhite'
            ? [255, 255, 255]
            : [1, 3, 5].map((i) => parseInt(o.color.slice(i, i + 2), 16))
    const x0 = Math.max(0, Math.floor(p.x * dpr)),
      y0 = Math.max(0, Math.floor(p.y * dpr)),
      x1 = Math.min(w, Math.ceil((p.x + m.width * z) * dpr)),
      y1 = Math.min(h, Math.ceil((p.y + m.height * z) * dpr))
    if (x1 > x0 && y1 > y0) {
      const img = g.createImageData(x1 - x0, y1 - y0),
        data = img.data
      let i = 0
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const v = at(
              m,
              Math.floor(((x + 0.5) / dpr - p.x) / z),
              Math.floor(((y + 0.5) / dpr - p.y) / z),
            ),
            a = reverse !== (view === 'cwSelected') ? 255 - v : v
          if (view === 'selBW') {
            data[i++] = a
            data[i++] = a
            data[i++] = a
            data[i++] = 255
          } else {
            const value = (Math.floor(x / (8 * dpr)) + Math.floor(y / (8 * dpr))) % 2 ? 180 : 232
            for (let j = 0; j < 3; j++) data[i++] = view === 'selTrans' ? value : rgb[j]!
            data[i++] =
              (255 - a) *
              (view === 'selBlue' ||
              view === 'selRed' ||
              view === 'cwSelected' ||
              view === 'cwMasked'
                ? opacity / 100
                : 1)
          }
        }
      g.putImageData(img, x0, y0)
    }
  }
  const path = new Path2D()
  let draw = false
  if (m && (!o.hidden || transform) && ((view !== 'selOriginal' && boundary) || transform)) {
    const lines = contours(m)
    draw = !!lines.length
    for (const [x, y, u, v] of lines) {
      const a = point(x, y),
        b = point(u, v)
      const align = (v: number) => Math.floor(v * dpr) / dpr + 0.5
      path.moveTo(align(a.x), align(a.y))
      path.lineTo(align(b.x), align(b.y))
    }
    if (o.transform) {
      const q = mapQuad(transform!, rect(m.box, m.box))
      g.beginPath()
      for (const v of q) g.lineTo(p.x + z * v.x, p.y + z * v.y)
      g.closePath()
      g.lineWidth = 1
      g.strokeStyle = '#60adff'
      g.stroke()
      for (const k of handles) {
        const v = reference(q, k),
          x = p.x + z * v.x,
          y = p.y + z * v.y
        g.fillStyle = '#fff'
        g.fillRect(x - 4, y - 4, 8, 8)
        g.strokeRect(x - 4, y - 4, 8, 8)
      }
    }
  }
  if (draft?.box && !draft.matrix) {
    const b = draft.box,
      x = p.x + z * b.x,
      y = p.y + z * b.y
    if (draft.ellipse)
      path.ellipse(
        x + (z * b.width) / 2,
        y + (z * b.height) / 2,
        (z * b.width) / 2,
        (z * b.height) / 2,
        0,
        0,
        Math.PI * 2,
      )
    else path.rect(x, y, z * b.width, z * b.height)
    draw = true
  }
  if (!draw) return
  let frame = 0
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  function paint(ms: number) {
    if (document.hidden) return
    ant.clearRect(0, 0, s.width, s.height)
    ant.lineWidth = 1
    ant.setLineDash([])
    ant.strokeStyle = 'black'
    ant.stroke(path)
    ant.setLineDash([4, 4])
    ant.lineDashOffset = -((ms * 0.024 * speed) % 8)
    ant.strokeStyle = 'white'
    ant.stroke(path)
    if (!reduce && speed > 0 && !draft?.box) frame = requestAnimationFrame(paint)
  }
  const resume = () => {
    cancelAnimationFrame(frame)
    paint(performance.now())
  }
  resume()
  document.addEventListener('visibilitychange', resume)
  return () => {
    cancelAnimationFrame(frame)
    document.removeEventListener('visibilitychange', resume)
  }
}
