import { getTab } from '../../services/selection'
import { watchPreview, discard } from '../../services/lasso'
import { lp, update, useLasso } from '../../stores/lasso'
import { useWorkspace } from '../../stores/workspace'
import { mg, show, useMagnetic, configureMagnet, reset } from '../../stores/magnetic'
import { screenToDocument } from '../render/coordinates'
import { operation } from '../selection/shapes'
import { add, sub, pt } from '../transform/matrix'
import { dist, node, type Node } from '../lasso/path'
import { Session, current } from './session'
import { hitAnchor, hitSegment } from './anchors'
import type { Renderer } from './draw'
import { stamp } from './source'

const state = useWorkspace.getState
const client = (e: MouseEvent) => pt(e.clientX, e.clientY)
export function connectMagnetic(canvas: HTMLCanvasElement, view: Renderer) {
  const session = new Session(view),
    controller = new AbortController(),
    signal = controller.signal
  let space = false,
    holdAlt = false
  let drag:
    | {
        id: number
        down: MouseEvent
        last: MouseEvent
        pan: boolean
        pick: number
        manual: boolean
        run: Node[]
        replace: boolean
      }
    | undefined
  const position = (e: MouseEvent) => {
    const t = getTab()!,
      p = screenToDocument(client(e), canvas.getBoundingClientRect(), t.doc, state().area, t.view)
    return pt(Math.max(0, Math.min(t.doc.width, p.x)), Math.max(0, Math.min(t.doc.height, p.y)))
  }
  const manual = (e: MouseEvent) => e.altKey && !holdAlt
  function release() {
    if (!drag) return
    const id = drag.id
    drag = undefined
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    view.ink.run = undefined
    show({ status: lp().path.closed ? 'editing' : lp().mode ? 'tracking' : 'idle' })
    view.draw()
  }
  function begin(e: PointerEvent) {
    const t = getTab()
    if (!t || t.pending || drag || !e.isPrimary || e.button !== 0 || lp().busy) return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    canvas.setPointerCapture(e.pointerId)
    if (!space && !lp().mode) {
      holdAlt = e.altKey
      update({ mode: operation(lp().options.mode, e.shiftKey, e.altKey), error: undefined })
    }
    const w = current(),
      p = position(e),
      replace = mg().replace
    const pick = replace || space || manual(e) ? -1 : hitAnchor(w, p, 6 / t.view.zoom)
    drag = {
      id: e.pointerId,
      down: e,
      last: e,
      pan: space,
      pick,
      manual: manual(e),
      run: [node(p, 'free')],
      replace,
    }
    if (space) {
      show({ status: 'panning' })
      return
    }
    session.clearTrail()
    if (replace) {
      show({ status: 'drawing' })
      return
    }
    if (pick >= 0) {
      show({ selected: pick, segment: false, status: 'moving' })
      return
    }
    if (w.closed) {
      const h = hitSegment(w, p, 7 / t.view.zoom)
      show({ selected: h.end, segment: h.end >= 0 })
      return
    }
    show({ selected: -1, segment: false, status: 'drawing' })
  }
  function move(e: PointerEvent) {
    if (!getTab() || getTab()?.pending) return
    const p = position(e),
      d = drag
    if (!d) {
      if (!space) session.hover(p, manual(e) || e.ctrlKey || e.metaKey)
      return
    }
    if (d.id !== e.pointerId) return
    const delta = sub(client(e), client(d.last))
    d.last = e
    if (d.pan || space) {
      d.pan = true
      state().pan(add(getTab()!.view.pan, delta))
      return
    }
    const w = current()
    view.ink.cursor = p
    if (d.pick >= 0) {
      const at = w.magnetic.anchors[d.pick]?.index
      if (at !== undefined) view.ink.run = [w.points[at]!, node(p)]
    } else if (d.replace || (!w.closed && (d.manual || mg().options.mode === 'lpFree'))) {
      if (dist(d.run.at(-1)!, p) > 0.25 && d.run.length < 99998) d.run.push(node(p, 'free'))
      view.ink.run = d.run
    } else if (!w.closed) session.hover(p, false)
    view.draw()
  }
  function finish(e: PointerEvent) {
    const d = drag
    if (!d || d.id !== e.pointerId) return
    release()
    if (d.pan || space || !getTab()) return
    const w = current(),
      p = position(e),
      moved = dist(client(e), client(d.down)) > 3
    if (d.replace) {
      if (moved) session.modify('free', mg().selected, undefined, d.run)
      return
    }
    if (d.pick >= 0) {
      if (moved) session.modify('move', d.pick, p)
      else if (d.pick === 0 && !w.closed && w.magnetic.anchors.length >= 2) session.close()
      return
    }
    if (w.closed) return
    const mode = d.manual ? (moved ? 'lpFree' : 'lpPoly') : mg().options.mode
    if (!w.points.length && moved && mode === 'lpFree') session.place(d.run[0]!, mode, true)
    session.place(p, mode, e.ctrlKey || e.metaKey, moved ? d.run : [])
  }
  function key(e: KeyboardEvent) {
    const k = e.key.toLowerCase(),
      cmd = e.ctrlKey || e.metaKey
    if (e.type === 'keyup') {
      if (k === 'alt') holdAlt = false
      if (e.code === 'Space') space = false
      return
    }
    if (
      e.isComposing ||
      document.querySelector('dialog[open]') ||
      (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]'))
    )
      return
    if (e.code === 'Space') space = true
    else if (k === '[' || k === ']')
      configureMagnet({
        width: Math.min(
          500,
          Math.max(1, mg().options.width + (k === '[' ? -1 : 1) * (e.shiftKey ? 10 : 1)),
        ),
      })
    else if (k === 'capslock' && !e.repeat)
      configureMagnet(
        {},
        { cursor: mg().style.cursor === 'mgPrecision' ? 'mgFull' : 'mgPrecision' },
      )
    else if (k === 'escape' && lp().menu) update({ menu: undefined })
    else if (!lp().mode) return
    else if (k === 'escape') {
      release()
      session.reset()
    } else if ((cmd && ['z', 'y'].includes(k)) || k === 'backspace') {
      release()
      session.action(k === 'backspace' ? 'back' : k === 'y' || e.shiftKey ? 'forward' : 'undo')
    } else if (k === 'delete' && !drag) session.action('remove')
    else if (k === 'enter' && !drag && !e.repeat) session.close()
    else if (k === 'q' && !cmd) session.action('toggle')
    else if (k.startsWith('arrow') && mg().selected >= 0) {
      const w = current(),
        id = mg().selected,
        a = w.magnetic.anchors[id],
        n = e.shiftKey ? 10 : 1
      if (a)
        session.modify(
          'move',
          id,
          add(
            w.points[a.index]!,
            pt(
              k === 'arrowleft' ? -n : k === 'arrowright' ? n : 0,
              k === 'arrowup' ? -n : k === 'arrowdown' ? n : 0,
            ),
          ),
        )
    } else if (k !== 'alt' && !(cmd && ['a', 'd', 'i', 'c', 'x', 'v', 'j', 't'].includes(k))) return
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  show({ action: session.action })
  const unwatch = watchPreview()
  const off = useLasso.subscribe((v, b) => {
    if (!v.mode && b.mode) {
      release()
      session.clearTrail()
      show(reset)
    }
    view.draw()
  })
  const unmag = useMagnetic.subscribe((m, b) => {
    if (m.options !== b.options) session.changeOptions(b.options)
    if (m.style !== b.style || m.show !== b.show) session.redraw()
    else view.draw()
  })
  const unview = useWorkspace.subscribe((v, b) => {
    if (v.activeId !== b.activeId || v.tool !== b.tool) {
      release()
      session.reset()
      return
    }
    const t = getTab(),
      prev = b.tabs.find((a) => a.doc.id === b.activeId)
    if (!t || !prev) return
    if (stamp(t) !== stamp(prev) || t.pending !== prev.pending) {
      release()
      session.stop()
      view.image()
      session.redraw()
    } else if (v.area !== b.area || t.view !== prev.view) session.redraw()
  })
  canvas.addEventListener('pointerdown', begin, { capture: true, signal })
  canvas.addEventListener('pointermove', move, { signal })
  canvas.addEventListener('pointerup', finish, { signal })
  canvas.addEventListener(
    'pointerleave',
    () => {
      if (!drag) {
        view.ink.cursor = undefined
        view.draw()
      }
    },
    { signal },
  )
  for (const k of ['pointercancel', 'lostpointercapture'] as const)
    canvas.addEventListener(
      k,
      (e) => {
        if (drag?.id === e.pointerId) release()
      },
      { signal },
    )
  canvas.addEventListener(
    'dblclick',
    (e) => {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!getTab() || lp().busy) return
      if (lp().path.closed) session.split(position(e))
      else if (lp().mode) session.close()
    },
    { capture: true, signal },
  )
  window.addEventListener('keydown', key, { capture: true, signal })
  window.addEventListener('keyup', key, { capture: true, signal })
  window.addEventListener(
    'blur',
    () => {
      space = holdAlt = false
      release()
    },
    { signal },
  )
  session.redraw()
  return () => {
    controller.abort()
    release()
    unwatch()
    off()
    unview()
    unmag()
    session.cleanup()
    if (lp().path.magnetic || !lp().path.points.length) discard()
  }
}
