import type { PointerEvent as ReactEvent } from 'react'
import { screenToDocument } from '../render/coordinates'
import {
  add,
  angle,
  length,
  mapQuad,
  pt,
  reference,
  rotate,
  sub,
  translate,
  validateQuad,
  project,
} from '../transform/matrix'
import type { Point } from '../../core/types/geometry'
import { cropQuad, image, setImage, updateCrop, workspace, type CropState } from './controller'
import { middle, rotationBounds, straighten } from './geometry'
import { ratio } from './units'
export function angleBox(s: CropState, degrees: number, fit = s.rotationFit) {
  const doc = s.tab.doc,
    to = rotationBounds(doc, -degrees, fit)
  return { ...to, x: (doc.width - to.width) / 2, y: (doc.height - to.height) / 2 }
}
export function dragBox(
  s: CropState,
  start: Point,
  p: Point,
  handle: number,
  alt: boolean,
  shift: boolean,
): Partial<CropState> {
  const b = s.box,
    q = cropQuad(s),
    delta = sub(p, start)
  if (s.straight) return { line: [start, p] }
  if (handle === 4)
    return {
      box: { ...b, x: b.x + delta.x, y: b.y + delta.y },
      quad: s.quad ? mapQuad(translate(delta.x, delta.y), q) : undefined,
    }
  if (s.quad) {
    const to = structuredClone(s.quad),
      i = [0, 2, 8, 6].indexOf(handle)
    if (i < 0) return {}
    to[i] = add(to[i]!, delta)
    if (validateQuad(to) !== validateQuad(q)) throw Error()
    return { quad: to }
  }
  const c = middle(b)
  if (handle === 9) {
    const v = s.angle + angle(sub(p, c)) - angle(sub(start, c))
    return { angle: shift ? Math.round(v / 15) * 15 : v }
  }
  const drawing = handle === -1,
    a = drawing ? 0 : s.angle
  const pos = drawing ? start : alt ? c : reference(q, 8 - handle)
  const end = drawing ? p : add(reference(q, handle), delta)
  const diff = project(rotate(-a), sub(end, pos))
  const horizontal = handle === 3 || handle === 5,
    vertical = handle === 1 || handle === 7
  const lock = shift ? (s.lock ? 0 : ratio(b)) : s.lock
  let w = vertical ? b.width : Math.max(1, Math.abs(diff.x) * (alt ? 2 : 1)),
    h = horizontal ? b.height : Math.max(1, Math.abs(diff.y) * (alt ? 2 : 1))
  if (lock) {
    if (vertical || (!horizontal && w / h < lock)) w = h * lock
    else h = w / lock
  }
  const offset = pt(
    vertical ? 0 : (Math.sign(diff.x) * w) / 2,
    horizontal ? 0 : (Math.sign(diff.y) * h) / 2,
  )
  const center = alt ? pos : add(pos, project(rotate(a), offset))
  return { box: { width: w, height: h, x: center.x - w / 2, y: center.y - h / 2 }, angle: a }
}
export function cropPointer(e: ReactEvent, handle: number) {
  const s = image().crop,
    tab = workspace().tabs.find((t) => t.session === s?.tab.session)
  if (!s || !tab || e.button !== 0 || image().dragging) return
  e.stopPropagation()
  const el = e.currentTarget,
    id = e.pointerId,
    area = workspace().area
  const rect = el.closest('.stage')!.querySelector('canvas')!.getBoundingClientRect()
  const point = (v: PointerEvent) =>
    screenToDocument(pt(v.clientX, v.clientY), rect, tab.doc, area, tab.view)
  const start = point(e.nativeEvent)
  let frame = 0,
    drag = false
  const controller = new AbortController(),
    opts = { signal: controller.signal }
  const end = (abort: boolean) => {
    controller.abort()
    cancelAnimationFrame(frame)
    if (el.hasPointerCapture(id)) el.releasePointerCapture(id)
    setImage({ dragging: false, ...(abort ? { crop: s } : {}) })
  }
  const abort = () => end(true)
  function update(v: PointerEvent) {
    if (v.pointerId !== id || !s || !tab) return
    const p = point(v)
    if (!drag && length(sub(p, start)) * tab.view.zoom < 3) return
    drag = true
    try {
      updateCrop(dragBox(s, start, p, handle, v.altKey, v.shiftKey))
    } catch {
      setImage({ problem: 'badCrop' })
    }
  }
  el.setPointerCapture(id)
  setImage({ dragging: true })
  window.addEventListener(
    'pointermove',
    (v) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => update(v))
    },
    opts,
  )
  window.addEventListener(
    'pointerup',
    (v) => {
      if (v.pointerId !== id) return
      update(v)
      end(false)
      if (s.straight) {
        const p = point(v)
        if (length(sub(p, start)) * tab.view.zoom < 8) {
          setImage({ crop: s, problem: 'badCrop' })
          return
        }
        const angle = straighten(start, p, s.vertical)
        updateCrop({
          box: angleBox(s, angle),
          angle,
          line: undefined,
          straightened: true,
          straight: false,
          quad: undefined,
          lock: 0,
          ratioName: 'freeRatio',
        })
      }
    },
    opts,
  )
  el.addEventListener('lostpointercapture', abort, opts)
  window.addEventListener('blur', abort, opts)
  window.addEventListener('pointercancel', abort, opts)
  window.addEventListener('resize', abort, opts)
  window.addEventListener(
    'keydown',
    (v) => {
      if (v.key === 'Escape') {
        v.preventDefault()
        v.stopImmediatePropagation()
        abort()
      }
    },
    { capture: true, ...opts },
  )
}
export function gridPaths(s: CropState) {
  const lines: Point[][] = []
  function line(x: number, y: number, u: number, v: number) {
    lines.push([pt(x, y), pt(u, v)])
  }
  if (s.grid === 'thirds' || s.grid === 'goldenRatio' || s.grid === 'gridLines') {
    const parts = s.grid === 'gridLines' ? s.divisions : 3
    for (let i = 1; i < parts; i++) {
      const f = s.grid === 'goldenRatio' ? (i === 1 ? 0.381966 : 0.618034) : i / parts
      line(f, 0, f, 1)
      line(0, f, 1, f)
    }
  } else if (s.grid === 'diagonalLines') {
    line(0, 0, 1, 1)
    line(1, 0, 0, 1)
  } else if (s.grid === 'triangles') {
    line(0, 0, 1, 1)
    line(0, 1, 0.3, 0.3)
    line(1, 0, 0.7, 0.7)
  } else if (s.grid === 'centerCross') {
    line(0.5, 0, 0.5, 1)
    line(0, 0.5, 1, 0.5)
  } else if (s.grid === 'goldenSpiral') {
    const points = Array.from({ length: 270 }, (_, i) => {
      const a = i / 20,
        r = Math.pow((1 + Math.sqrt(5)) / 2, (-2 * a) / Math.PI)
      return pt(r * Math.cos(a), r * Math.sin(a))
    })
    const xs = points.map((p) => p.x),
      ys = points.map((p) => p.y)
    const fit = (n: number, v: number[]) => (n - Math.min(...v)) / (Math.max(...v) - Math.min(...v))
    lines.push(points.map((p) => pt(fit(p.x, xs), fit(p.y, ys))))
  }
  return lines.map((l) =>
    l.map((p) => {
      let v = p
      for (let i = 0; i < s.turn; i++) v = pt(1 - v.y, v.x)
      return v
    }),
  )
}
