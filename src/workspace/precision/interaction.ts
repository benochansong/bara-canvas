import { angleSnap } from '../../engines/alignment/path'
import { useMove } from '../../engines/transform/session'
import { available, guide, indexed, type Mark, type Precision } from '../../engines/precision/model'
import {
  dimensionSegment,
  dist,
  nearest,
  documentToPhysical,
  along,
  direction,
} from '../../engines/precision/math'
import { resolve } from '../../engines/precision/snap'
import { handles } from '../../engines/precision/grid'
import { bar, type Feedback } from '../../engines/precision/draw'
import { type Tab, useWorkspace } from '../../stores/workspace'
import { pt, sub, add, angle, length } from '../../engines/transform/matrix'
import { screenToViewport, documentPoint } from '../../engines/render/coordinates'
import type { Point, Size } from '../../core/types/geometry'
import type { Action } from '../../core/commands/layers'
import { settings, ui, configure, open } from '../../stores/precision'
import { commit, editable, removeGuides, removeMarks } from '../../services/precision'
import { messages } from '../../i18n'
import { move } from '../../engines/transform/session'
import { image } from '../../engines/image/controller'
import { useOperation } from '../../services/lifecycle'
export type Context = { x: number; y: number; kind: 'mark' | 'ruler' | 'guide' }
function markHit(s: Precision, p: Point, r: number, z: number) {
  for (const m of [...s.marks].reverse()) {
    const index = m.points.findIndex((q) => dist(q, p) < r)
    if (index >= 0) return { m, index }
  }
  for (const m of [...s.marks].reverse()) {
    if (m.dimension && m.kind === 'distance') {
      const { l, r: end } = dimensionSegment(m.points[0]!, m.points[1]!, m.dimension, z)
      const q = nearest(p, { point: l, angle: angle(sub(end, l)) })
      if (dist(q, p) < r && dist(q, l) + dist(q, end) <= dist(l, end) + 1e-6)
        return { m, index: -1 }
    }
    for (const [i, a] of m.points.entries()) {
      const b = m.points[i + 1] ?? (m.kind === 'area' ? m.points[0] : undefined)
      if (!b) continue
      const q = nearest(p, { point: a, angle: angle(sub(b, a)) })
      if (dist(q, p) < r && dist(q, a) + dist(q, b) <= dist(a, b) + 1e-6) return { m, index: -1 }
    }
  }
}
interface Drag {
  id: number
  update: (p: Point, e: PointerEvent) => Precision
  op: Action
  start: Point
  delete?: string[]
  ruler?: boolean
}
export function interact(
  el: HTMLElement,
  tab: Tab,
  area: Size,
  h: Feedback,
  redraw: (v?: Precision) => void,
  context: (v?: Context) => void,
) {
  const { doc, view } = tab,
    s = available(doc),
    z = view.zoom
  const ctl = new AbortController(),
    options = { signal: ctl.signal, capture: true }
  let drag: Drag | undefined, temp: Precision | undefined, poly: Mark | undefined
  const local = (e: MouseEvent) =>
    screenToViewport(pt(e.clientX, e.clientY), el.getBoundingClientRect(), area)
  const toDoc = (p: Point) => documentPoint(p, doc, area, view)
  const ruler = (p: Point) => settings().prefs.rulers && (p.x < bar || p.y < bar)
  const tool = () => useWorkspace.getState().tool
  const measure = () => tool() === 'measureTool'
  const busy = () =>
    tab.pending ||
    useOperation.getState().busy ||
    image().crop ||
    move().active ||
    move().dragging ||
    useWorkspace.getState().temporaryHand ||
    document.querySelector('dialog[open]')
  function hit(p: Point) {
    const f = settings().prefs
    if (f.guides && !f.lock && f.extras && !measure())
      return indexed(s).find((g) => g.visible && !g.locked && dist(p, nearest(p, g)) * z <= 4)
  }
  function at(q: Point, e: MouseEvent, skip: string[] = []) {
    const snap = e.ctrlKey || e.metaKey ? undefined : resolve(q, doc, s, z, settings().prefs, skip)
    h.hit = snap?.point
    h.guide = snap?.guide
    if (snap) {
      const t = messages()
      h.hint = { document: t.precDocument, grid: t.precGrid, guide: t.guideManager, pixel: 'px' }[
        snap.kind
      ]
    }
    return snap?.point ?? q
  }
  function stop() {
    const id = drag?.id
    drag = temp = poly = undefined
    h.hit = h.hint = h.guide = undefined
    if (id !== undefined && el.hasPointerCapture(id)) el.releasePointerCapture(id)
    redraw()
  }
  function finishPoly() {
    if (poly && poly.points.length >= 3) {
      commit(tab, 'measureNew', { ...s, marks: [...s.marks, poly] })
      stop()
    }
  }
  function start(e: PointerEvent) {
    if (
      e.button !== 0 ||
      busy() ||
      drag ||
      (e.target as Element).closest('button,input,.transform-context,.bbox circle,.bbox rect')
    )
      return
    const pos = local(e),
      p = toDoc(pos),
      f = settings().prefs,
      g = hit(p),
      origin = pos.x < bar && pos.y < bar
    const control =
      f.extras &&
      f.grid &&
      !measure() &&
      Object.entries(handles(s.grid)).find(([, q]) => dist(q, p) * z < 7)?.[0]
    const capture = (op: Action, update: Drag['update'], extra?: Partial<Drag>) => {
      drag = { id: e.pointerId, start: pos, op, update, ...extra }
      el.setPointerCapture(e.pointerId)
    }
    const select = (mark?: string, selected: string[] = []) => ui({ selected, mark })
    const consume = () => {
      e.preventDefault()
      e.stopPropagation()
      context()
      ;(document.activeElement as HTMLElement)?.blur()
    }
    if (ruler(pos)) {
      consume()
      if (origin) capture('rulerOrigin', (p, e) => ({ ...s, origin: at(p, e) }))
      else if (!f.lock) {
        const item = guide(0, 0, 0)
        select(undefined, [item.id])
        capture(
          'precNew',
          (p, e) => {
            const x = pos.x < bar !== e.altKey,
              q = at(p, e)
            const span = x ? doc.width : doc.height
            const k = documentToPhysical(1, s.unit, doc.resolution, span)
            const axis = x ? 'x' : 'y'
            const value = e.shiftKey
              ? Math.round((q[axis] - s.origin[axis]) * k) / k + s.origin[axis]
              : q[axis]
            h.hint =
              (x ? messages().precVertical : messages().precHorizontal) +
              ' ' +
              +((value - s.origin[axis]) * k).toFixed(3) +
              s.unit +
              ' · ' +
              +value.toFixed(3) +
              'px ' +
              (h.hint ?? '')
            return {
              ...s,
              guides: [
                ...s.guides,
                { ...item, angle: x ? 90 : 0, point: x ? pt(value, 0) : pt(0, value) },
              ],
            }
          },
          { ruler: true },
        )
      }
    } else if (control) {
      consume()
      capture('gridSettings', (p) => ({
        ...s,
        grid: {
          ...s.grid,
          [control]: control === 'horizon' ? p.y : ['left', 'right'].includes(control) ? p.x : p,
        },
      }))
    } else if (measure()) {
      consume()
      if (!f.extras || !f.marks) configure({ extras: true, marks: true })
      const found = !poly && f.extras && f.marks && !e.altKey && markHit(s, p, 7 / z, z)
      if (found) {
        const { m, index } = found
        select(m.id)
        capture('measureEdit', (v, e) => {
          const next = {
            ...m,
            points: m.points.map((q, i) =>
              index < 0 ? add(q, sub(v, p)) : index === i ? at(v, e) : q,
            ),
          }
          return { ...s, marks: s.marks.map((item) => (item === m ? next : item)) }
        })
      } else {
        const kind = poly?.kind ?? (e.altKey ? 'angle' : settings().mode),
          first = at(p, e)
        const m: Mark = poly ?? { id: crypto.randomUUID(), kind, direction: 'interior', points: [] }
        select(m.id)
        if (kind === 'distance') {
          capture('measureNew', (v, e) => {
            const b = at(v, e),
              d = sub(b, first)
            const end = e.shiftKey
              ? along(
                  first,
                  direction(angleSnap(angle(d), useMove.getState().settings.angleStep)),
                  length(d),
                )
              : b
            return { ...s, marks: [...s.marks, { ...m, points: [first, end] }] }
          })
        } else {
          if (
            kind === 'area' &&
            m.points.length >= 3 &&
            (dist(first, m.points[0]!) * z < 7 || dist(first, m.points.at(-1)!) * z < 2)
          ) {
            finishPoly()
            return
          }
          if (m.points.length >= 256) return
          poly = { ...m, points: [...m.points, first] }
          if (kind === 'angle' && poly.points.length === 3) finishPoly()
          else
            redraw(
              poly.points.length >= 2
                ? { ...s, marks: [...s.marks, poly] }
                : { ...s, marks: [...s.marks, { ...poly, points: [first, first] }] },
            )
        }
      }
    } else if (g) {
      consume()
      let ids = settings().selected
      if (e.shiftKey) ids = ids.includes(g.id) ? ids.filter((v) => v !== g.id) : [...ids, g.id]
      else if (!ids.includes(g.id)) ids = [g.id]
      select(undefined, ids)
      const set = editable(s, ids)
      if (!set.has(g.id)) return
      capture(
        'precMove',
        (v, e) => {
          const q = at(v, e, ids),
            offset = sub(q, nearest(p, g))
          const delta = e.shiftKey ? pt(Math.round(offset.x), Math.round(offset.y)) : offset
          const point = add(g.point, delta)
          const x = Math.abs(g.angle % 180) === 90
          h.hint =
            (x ? 'X ' : 'Y ') +
            +documentToPhysical(
              x ? point.x : point.y,
              s.unit,
              doc.resolution,
              x ? doc.width : doc.height,
            ).toFixed(3) +
            s.unit +
            ' ' +
            (h.hint ?? '')
          return {
            ...s,
            guides: s.guides.map((item) =>
              set.has(item.id)
                ? { ...item, point: add(item.point, delta), revision: item.revision + 1 }
                : item,
            ),
          }
        },
        { delete: ids },
      )
    } else if (settings().selected.length || settings().mark) select()
  }
  function motion(e: PointerEvent) {
    const pos = local(e),
      p = toDoc(pos)
    h.cursor = pos
    h.hint = h.guide = h.hit = undefined
    if (drag && e.pointerId === drag.id) {
      if (dist(pos, drag.start) < 1 && !temp) return
      temp = drag.update(p, e)
      redraw(temp)
    } else if (poly) {
      const next = { ...poly, points: [...poly.points, at(p, e)] }
      redraw({ ...s, marks: [...s.marks, next] })
    } else {
      const f = settings().prefs
      if (f.rulers) redraw()
      const mode = busy()
        ? ''
        : ruler(pos)
          ? 'crosshair'
          : measure()
            ? 'crosshair'
            : hit(p)
              ? 'move'
              : ''
      if (el.dataset.prec !== mode) el.dataset.prec = mode
    }
  }
  function finish(e?: PointerEvent) {
    if (!drag || (e && e.pointerId !== drag.id)) return
    if (e) motion(e)
    if (temp && !busy()) {
      if (drag.delete && h.cursor && ruler(h.cursor)) removeGuides(tab, drag.delete)
      else if (!(drag.ruler && h.cursor && ruler(h.cursor))) {
        if (drag.ruler) configure({ guides: true, extras: true })
        commit(tab, drag.op, temp)
      }
    }
    stop()
  }
  function key(e: KeyboardEvent) {
    if (
      busy() ||
      e.isComposing ||
      (e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable]')
    )
      return
    const { selected, mark, prefs } = settings()
    if (e.key === 'Escape' && (poly || drag || selected.length || mark)) {
      stop()
      ui({ selected: [], mark: undefined })
      context()
    } else if (e.key === 'Enter' && (drag || poly)) {
      if (drag) finish()
      else finishPoly()
    } else if (e.key === 'Backspace' && poly) {
      poly.points.pop()
      if (!poly.points.length) stop()
      else redraw(poly.points.length >= 2 ? { ...s, marks: [...s.marks, poly] } : undefined)
    } else if (e.key === 'Delete' && !drag && !poly) {
      if (
        prefs.extras &&
        prefs.guides &&
        !prefs.lock &&
        selected.some((id) => s.guides.some((g) => g.id === id))
      )
        removeGuides(tab, selected)
      else if (measure() && mark && s.marks.some((m) => m.id === mark)) removeMarks(tab, mark)
      else return
    } else return
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  function popup(e: MouseEvent) {
    if (busy()) return
    const pos = local(e),
      p = toDoc(pos),
      g = hit(p),
      m = measure() && markHit(s, p, 10 / z, z)
    const kind = ruler(pos) ? 'ruler' : g ? 'guide' : m ? 'mark' : undefined
    if (!kind) return
    e.stopPropagation()
    e.preventDefault()
    if (m) ui({ mark: m.m.id, selected: [] })
    if (g) ui({ selected: [g.id], mark: undefined })
    context({ kind, x: e.clientX, y: e.clientY })
  }
  el.addEventListener('pointerdown', start, options)
  el.addEventListener('pointermove', motion, options)
  el.addEventListener(
    'pointerleave',
    () => {
      if (!drag) {
        h.cursor = undefined
        redraw()
      }
    },
    options,
  )
  el.addEventListener('pointerup', finish, options)
  el.addEventListener('pointercancel', stop, options)
  el.addEventListener(
    'lostpointercapture',
    () => {
      if (drag) stop()
    },
    options,
  )
  el.addEventListener('contextmenu', popup, options)
  el.addEventListener(
    'dblclick',
    (e) => {
      if (busy()) return
      const pos = local(e),
        g = hit(toDoc(pos))
      if (ruler(pos)) {
        if (pos.x < bar && pos.y < bar) commit(tab, 'rulerOrigin', { ...s, origin: pt(0, 0) })
        else open('rulerSettings')
      } else if (g) {
        ui({ selected: [g.id] })
        open('guideEdit')
      } else if (poly?.kind === 'area') finishPoly()
      else return
      e.preventDefault()
      e.stopPropagation()
    },
    options,
  )
  window.addEventListener('keydown', key, options)
  window.addEventListener('blur', stop, options)
  return () => {
    ctl.abort()
    if (drag && el.hasPointerCapture(drag.id)) el.releasePointerCapture(drag.id)
    delete el.dataset.prec
  }
}
