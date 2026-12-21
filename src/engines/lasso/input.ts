import type { Point } from '../../core/types/geometry'
import { getTab } from '../../services/selection'
import {
  close,
  discard,
  edit,
  insert,
  nudge,
  preview,
  push,
  select,
  travel,
  watchPreview,
  interrupt,
} from '../../services/lasso'
import { lp, update, useLasso } from '../../stores/lasso'
import { useWorkspace } from '../../stores/workspace'
import { screenToDocument, screenToViewport } from '../render/coordinates'
import { operation } from '../selection/shapes'
import { add, sub, pt } from '../transform/matrix'
import {
  dist,
  hit,
  runIndices,
  collapse,
  maxPoints,
  node,
  shift,
  spliceEdge,
  velocity,
  within,
  type Node,
} from './path'
import { Sampler } from './sampling'
import { snap } from './snap'

const state = useWorkspace.getState
const client = (e: PointerEvent | MouseEvent) => pt(e.clientX, e.clientY)
type Drag = {
  id: number
  down: Point
  last: Point
  start: Point
  sampler: Sampler
  run: Node[]
  drawing: boolean
  pan: boolean
  moving?: Node[]
  near: boolean
  event: PointerEvent
}
export type Live = { cursor?: Point; near?: boolean; run?: Node[]; moving?: Node[]; pan?: boolean }
export function connect(canvas: HTMLCanvasElement, draw: (l: Live) => void) {
  let drag: Drag | undefined,
    space = false,
    holdAlt = false,
    holdShift = false,
    live: Live = {},
    lastClose = -Infinity
  const points = new Map<number, Point>()
  const controller = new AbortController(),
    signal = controller.signal
  const rect = () => canvas.getBoundingClientRect()
  function position(e: MouseEvent) {
    const t = getTab()!
    return screenToDocument(client(e), rect(), t.doc, state().area, t.view)
  }
  function reading(e: PointerEvent, p: Point) {
    return {
      ...p,
      time: e.timeStamp,
      tiltX: e.tiltX,
      tiltY: e.tiltY,
      pressure: e.pressure,
      pointerType: e.pointerType,
    }
  }
  function line(e: MouseEvent, p: Point) {
    const v = lp()
    return snap(
      getTab()!,
      p,
      v.path.points,
      v.options,
      e.shiftKey && !holdShift,
      e.ctrlKey || e.metaKey,
    )
  }
  function near(p: Point) {
    const { points, closed } = lp().path
    return (
      !closed &&
      points.length >= 3 &&
      within(p, points[0]!, getTab()!.view.zoom, lp().options.close)
    )
  }
  function refresh() {
    draw(live)
  }
  function release(keepCapture = false) {
    const d = drag
    drag = undefined
    straightEnd = undefined
    cancelAnimationFrame(frame)
    frame = 0
    live = {}
    if (d && !keepCapture && canvas.hasPointerCapture(d.id)) canvas.releasePointerCapture(d.id)
    refresh()
  }
  function cancel() {
    release()
    points.clear()
    holdAlt = holdShift = space = false
    discard()
  }
  function blur() {
    space = false
    points.clear()
    holdAlt = holdShift = false
    if (drag || lp().busy) cancel()
  }
  function begin(e: PointerEvent) {
    if (state().tool !== 'lasso' || getTab()?.pending || document.querySelector('dialog[open]'))
      return
    if (e.button !== 0) {
      if (e.pointerType === 'pen' && e.button === 2 && lp().mode) travel()
      return
    }
    if (e.pointerType === 'touch') {
      if (drag && drag.event.pointerType !== 'touch') return
      points.set(e.pointerId, client(e))
      canvas.setPointerCapture(e.pointerId)
      if (points.size > 1) {
        release(true)
        if (!lp().path.points.length && !lp().undo && !lp().redo) update({ mode: undefined })
        return
      }
    }
    if (
      drag ||
      !e.isPrimary ||
      lp().busy ||
      (e.timeStamp - lastClose < 250 && dist(client(e), lastEnd) < 4)
    )
      return
    e.preventDefault()
    e.stopPropagation()
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    const p = position(e),
      v = lp(),
      o = v.options
    if (!space && v.mode === undefined) {
      holdAlt = e.altKey
      holdShift = e.shiftKey
      update({ mode: operation(o.mode, holdShift, holdAlt) })
    }
    if (v.path.closed && !v.replace && !space) {
      const h = hit(v.path.points, p, 7 / getTab()!.view.zoom, true, e.altKey)
      if (h.point >= 0) {
        const ids = v.pick.includes(h.point)
        select(
          e.shiftKey
            ? ids
              ? v.pick.filter((i) => i !== h.point)
              : [...v.pick, h.point]
            : ids && v.edge < 0
              ? v.pick
              : [h.point],
        )
      } else if (h.edge >= 0) {
        const picked = runIndices(v.path.points, h.edge)
        select(picked, picked[0])
      } else select([])
    }
    const down = client(e),
      free = o.type === 'lasso',
      start = free || space || v.path.closed ? p : line(e, p)
    drag = {
      down,
      last: down,
      start,
      id: e.pointerId,
      event: e,
      near: near(p),
      sampler: new Sampler(reading(e, p)),
      drawing: (free && !v.path.closed) || v.replace,
      run: [node(start)],
      pan: space,
    }
    canvas.setPointerCapture(e.pointerId)
    live = { cursor: start, near: drag.near, run: v.path.closed ? undefined : drag.run, pan: space }
    refresh()
  }
  function sample(d: Drag, e: PointerEvent, end: boolean) {
    const p = position(e),
      v = lp(),
      o = v.options
    const temporary = e.altKey && !holdAlt
    if (
      !d.drawing &&
      dist(d.down, client(e)) >= 4 &&
      (o.type === 'lpHybrid' || (o.type === 'lpPolygon' && temporary))
    ) {
      d.drawing = true
      d.near = false
    }
    if (d.drawing) {
      const straight = o.type === 'lasso' && temporary && !v.replace
      if (straight) {
        live.cursor = line(e, p)
        straightEnd = live.cursor
      } else {
        if (straightEnd) {
          d.run.push(node(straightEnd))
          straightEnd = undefined
          d.sampler = new Sampler(reading(e, p))
        }
        const q = d.sampler.next(reading(e, p), o, getTab()!.view.zoom, end)
        if (q && dist(q, d.run.at(-1)!) > 1e-7) d.run.push(q)
        live.cursor = p
      }
      live.run = d.run
      if (d.run.length + v.path.points.length > maxPoints) {
        cancel()
        update({ error: 'lpLimit' })
      }
    } else {
      live.near = near(p)
      live.cursor = live.near ? v.path.points[0] : line(e, p)
    }
  }
  let straightEnd: Point | undefined,
    lastEnd = pt(0, 0)
  function move(e: PointerEvent, scroll = false) {
    const d = drag
    if (!getTab()) return
    if (points.has(e.pointerId)) {
      const before = [...points.values()]
      points.set(e.pointerId, client(e))
      if (points.size >= 2) {
        const after = [...points.values()]
        const mid = (a: Point[]) => pt((a[0]!.x + a[1]!.x) / 2, (a[0]!.y + a[1]!.y) / 2)
        const scale = dist(after[0]!, after[1]!) / Math.max(1, dist(before[0]!, before[1]!))
        state().zoom(
          getTab()!.view.zoom * scale,
          screenToViewport(mid(before), rect(), state().area),
        )
        state().pan(add(getTab()!.view.pan, sub(mid(after), mid(before))))
        return
      }
    }
    if (!d) {
      if (lp().path.closed || !lp().path.points.length || lp().busy) return
      const p = position(e)
      live = { near: near(p), cursor: near(p) ? lp().path.points[0] : line(e, p) }
      refresh()
      return
    }
    if (d.id !== e.pointerId) return
    if (!e.buttons && e.type === 'pointermove') {
      cancel()
      return
    }
    const delta = sub(client(e), d.last)
    d.last = client(e)
    d.event = e
    if (space || d.pan) {
      state().pan(add(getTab()!.view.pan, delta))
      live.pan = true
      refresh()
      return
    }
    live.pan = false
    if (lp().path.closed && !lp().replace) {
      const { pick, path } = lp()
      if (pick.length && dist(d.down, d.last) > 0.5) {
        const p = line(e, position(e))
        d.moving = shift(path.points, pick, sub(p, d.start))
        live.moving = d.moving
      }
    } else {
      const batch = !scroll && e.getCoalescedEvents?.()
      if (batch)
        for (const v of batch) {
          if (!drag) return
          sample(d, v, false)
        }
      if (drag) sample(d, e, false)
    }
    if (!scroll && drag && !frame) {
      clock = performance.now()
      frame = requestAnimationFrame(scrollStep)
    }
    refresh()
  }
  let frame = 0,
    clock = 0
  function scrollStep(time: number) {
    frame = 0
    if (!drag || space || drag.pan || !lp().options.auto || !getTab()) return
    const r = rect(),
      { margin, speed } = lp().options,
      s = Math.min(50, Math.max(0, time - clock)) / 1000
    clock = time
    const x = velocity(drag.last.x - r.left, r.width, margin, speed),
      y = velocity(drag.last.y - r.top, r.height, margin, speed)
    if (x || y) {
      const was = getTab()!.view.pan
      state().pan(add(was, pt(x * s, y * s)))
      if (drag && dist(was, getTab()!.view.pan) > 0) move(drag.event, true)
      if (drag) frame = requestAnimationFrame(scrollStep)
    }
  }
  function finish(e: PointerEvent) {
    points.delete(e.pointerId)
    const d = drag
    if (!d || d.id !== e.pointerId) return
    const { path, pick, replace, edge, options: o } = lp(),
      p = path.points
    if (d.pan || space) {
      if (!p.length && !lp().undo && !lp().redo) update({ mode: undefined })
      release()
      return
    }
    if (path.closed && !replace) {
      if (d.moving) {
        push(d.moving)
        select(pick, edge)
      }
      release()
      return
    }
    sample(d, e, true)
    if (!drag) return
    if (straightEnd) d.run.push(node(straightEnd))
    const q = live.cursor ?? d.start
    release()
    if (replace) {
      if (edge >= 0 && d.run.length > 1)
        push(
          spliceEdge(
            collapse(p, pick),
            edge,
            d.run.map((v) => node(v, 'free')),
            'anchor',
          ),
        )
      return
    }
    if (d.drawing) {
      const run = d.run
      if (run.length > 1)
        run[run.length - 1] = node(run.at(-1)!, run.at(-1)!.k === 'line' ? 'line' : 'anchor')
      if (p.length && dist(p.at(-1)!, run[0]!) < 1e-7) run.shift()
      if (run.length) push(p.concat(run), false)
      if (o.type === 'lasso') {
        if (lp().path.points.length < 3) {
          if (!p.length) discard()
          update({ error: 'lpInvalid' })
        } else close()
      }
    } else if (d.near && near(position(e))) {
      lastClose = e.timeStamp
      lastEnd = client(e)
      close()
    } else if (!p.length || dist(q, p.at(-1)!) > 1e-6) push([...p, node(q)], false)
  }
  function doubleClick(e: MouseEvent) {
    if (lp().busy || !lp().mode || (e.timeStamp - lastClose < 250 && dist(client(e), lastEnd) < 4))
      return
    e.preventDefault()
    e.stopPropagation()
    if (lp().path.closed) {
      const h = hit(lp().path.points, position(e), 7 / getTab()!.view.zoom, true, e.altKey)
      if (h.edge >= 0) insert(h.edge, h.q)
    } else close()
  }
  function key(e: KeyboardEvent) {
    if (
      e.isComposing ||
      document.querySelector('dialog[open]') ||
      (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]'))
    )
      return
    const down = e.type === 'keydown',
      k = e.key,
      v = lp()
    if (!down) {
      if (k === 'Alt') holdAlt = false
      if (k === 'Shift') holdShift = false
      if (e.code === 'Space') {
        space = false
        live.pan = false
        refresh()
      }
      return
    }
    if (e.code === 'Space') space = true
    else if (k === 'Escape' && v.menu) update({ menu: undefined })
    else if (!v.mode) return
    else if (k === 'Escape') cancel()
    else if (k === 'Alt' || k === 'Shift') {
      if (k === 'Shift') return
    } else if ((e.ctrlKey || e.metaKey) && ['z', 'y'].includes(k.toLowerCase())) {
      if (drag) release()
      else travel(e.shiftKey || k.toLowerCase() === 'y')
    } else if (k === 'Enter') {
      if (drag) finish(drag.event)
      else close()
    } else if (k === 'Backspace') {
      if (!drag) travel()
    } else if (k === 'Delete') {
      if (v.path.closed && !drag) edit('delete')
    } else if (k.startsWith('Arrow')) {
      const n = e.shiftKey ? 10 : 1
      if (v.path.closed)
        nudge(
          pt(
            k === 'ArrowLeft' ? -n : k === 'ArrowRight' ? n : 0,
            k === 'ArrowUp' ? -n : k === 'ArrowDown' ? n : 0,
          ),
        )
    } else if (k.toLowerCase() === 'q' && !e.ctrlKey) preview()
    else if (e.ctrlKey || e.metaKey) {
      if (!['a', 'd', 'i', 'c', 'x', 'v', 'j', 't'].includes(k.toLowerCase())) return
    } else return
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  const unwatch = watchPreview()
  const off = useLasso.subscribe((v, b) => {
    if (v.path !== b.path || v.mode !== b.mode) {
      live = {}
      straightEnd = undefined
    }
    refresh()
  })
  const unview = useWorkspace.subscribe((v, b) => {
    if (v.activeId !== b.activeId || v.tool !== b.tool) {
      update({ panel: undefined })
      cancel()
      return
    }
    if (getTab()?.stateId !== b.tabs.find((t) => t.doc.id === b.activeId)?.stateId && lp().busy)
      interrupt()
    if (v.area !== b.area || v.tabs !== b.tabs) refresh()
  })
  const observer = new MutationObserver(() => {
    if (document.querySelector('dialog[open]') && drag) blur()
  })
  observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] })
  canvas.addEventListener('pointerdown', begin, { capture: true, signal })
  canvas.addEventListener('pointermove', (e) => move(e), { signal })
  canvas.addEventListener('pointerup', finish, { signal })
  for (const k of ['lostpointercapture', 'pointercancel'] as const)
    canvas.addEventListener(
      k,
      (e) => {
        points.delete(e.pointerId)
        if (drag?.id === e.pointerId) cancel()
      },
      { signal },
    )
  canvas.addEventListener('dblclick', doubleClick, { capture: true, signal })
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
  window.addEventListener('keydown', key, { signal, capture: true })
  window.addEventListener('keyup', key, { signal, capture: true })
  window.addEventListener('blur', blur, { signal })
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) blur()
    },
    { signal },
  )
  return () => {
    controller.abort()
    observer.disconnect()
    unwatch()
    off()
    unview()
    if (lp().path.magnetic) release()
    else cancel()
  }
}
