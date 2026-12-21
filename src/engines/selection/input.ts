import { maskActive } from '../../stores/brush'
import { lp } from '../../stores/lasso'
import { physicalToDocument } from '../precision/math'
import type { Point } from '../../core/types/geometry'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { prefs, ui } from '../../stores/selection'
import { settings } from '../../stores/precision'
import { screenToDocument } from '../render/coordinates'
import { layerBounds } from '../render/regions'
import {
  handles,
  manipulate,
  mapQuad,
  mul,
  rect,
  reference,
  translate,
  sub,
  add,
  type Matrix,
} from '../transform/matrix'
import {
  active,
  cancel,
  command,
  getTab,
  marquee,
  nudge,
  run,
  soften,
  stop,
  transform,
  valid,
} from '../../services/selection'
import { paintSelection } from '../../services/selectedPixels'
import { resolve } from '../precision/snap'
import { available } from '../precision/model'
import { at } from './mask'
import { geometry, operation, type Options } from './shapes'
const state = useWorkspace.getState
export function snapPoint(t: Tab, p: Point, f = settings().prefs, objects = true) {
  if (!f.snap) return p
  const hit = resolve(p, t.doc, available(t.doc), t.view.zoom, f)
  if (hit) return hit.point
  if (!objects) return p
  const d = f.tolerance / t.view.zoom
  let dx = d,
    dy = d
  for (const l of t.doc.layers) {
    if (!l.visible || l.type === 'background' || l.type === 'group') continue
    const b = layerBounds(l)
    for (const k of [0, 0.5, 1]) {
      const x = b.x + k * b.width - p.x,
        y = b.y + k * b.height - p.y
      if (Math.abs(x) < Math.abs(dx)) dx = x
      if (Math.abs(y) < Math.abs(dy)) dy = y
    }
  }
  return { x: p.x + (dx === d ? 0 : dx), y: p.y + (dy === d ? 0 : dy) }
}
export function interact(canvas: HTMLCanvasElement) {
  let drag:
    | {
        id: number
        t: Tab
        a: Point
        b: Point
        opts: Options
        shift: boolean
        alt: boolean
        move: boolean
        matrix?: Matrix
        handle: number
        space: boolean
        last: PointerEvent
      }
    | undefined
  let frame = 0
  const position = (e: PointerEvent, t: Tab) =>
    screenToDocument(
      { x: e.clientX, y: e.clientY },
      canvas.getBoundingClientRect(),
      t.doc,
      state().area,
      t.view,
    )
  function down(e: PointerEvent) {
    const t = getTab()
    if (
      !e.isPrimary ||
      e.button ||
      drag ||
      !t ||
      t.pending ||
      state().temporaryHand ||
      state().tool !== 'marquee' ||
      e.target !== canvas ||
      document.querySelector('dialog[open]')
    )
      return
    const p = position(e, t),
      m = active(t),
      o = prefs()
    if (!o.transform && (p.x < 0 || p.y < 0 || p.x >= t.doc.width || p.y >= t.doc.height)) return
    e.preventDefault()
    e.stopPropagation()
    stop()
    const mode = operation(o.tool.mode, e.shiftKey, e.altKey)
    let handle = -1
    if (m && o.transform) {
      const q = mapQuad(o.transform, rect(m.box, m.box))
      handle =
        handles.find((k) => {
          const v = sub(reference(q, k), p)
          return Math.hypot(v.x, v.y) * t.view.zoom <= 7
        }) ?? -1
    }
    const move =
      !!o.transform ||
      !!(
        m &&
        mode === 'replace' &&
        o.tool.style !== 'selSize' &&
        o.tool.shape !== 'selRow' &&
        o.tool.shape !== 'selColumn' &&
        at(m, Math.floor(p.x), Math.floor(p.y)) > 0
      )
    drag = {
      id: e.pointerId,
      t,
      a: p,
      b: p,
      opts: { ...o.tool, mode },
      shift: e.shiftKey,
      alt: e.altKey,
      space: false,
      move,
      matrix: o.transform,
      handle,
      last: e,
    }
    canvas.setPointerCapture(e.pointerId)
    update(e)
  }
  function update(e: PointerEvent) {
    const d = drag,
      t = getTab()
    if (!d || e.pointerId !== d.id || !t) return
    if (!valid(d.t)) {
      finish(false)
      return
    }
    const p = position(e, t)
    if (d.space && !d.move) d.a = add(d.a, sub(p, d.b))
    d.b = p
    d.last = e
    if (!e.shiftKey) d.shift = false
    if (!e.altKey) d.alt = false
    const m = active(t)
    if (d.move && m) {
      let matrix: Matrix
      if (d.handle >= 0 && d.matrix) {
        const q = mapQuad(d.matrix, rect(m.box, m.box))
        try {
          matrix = mul(
            manipulate(
              q,
              d.handle,
              p,
              e.ctrlKey ? 'skew' : 'scale',
              e.shiftKey,
              e.altKey ? reference(q, 4) : undefined,
            ),
            d.matrix,
          )
        } catch {
          return
        }
      } else {
        let delta = sub(p, d.a)
        if (!d.matrix && !e.ctrlKey && (Math.abs(delta.x) > 1 || Math.abs(delta.y) > 1)) {
          const raw = add(m.box, delta)
          delta = sub(snapPoint(t, raw), m.box)
        }
        const move = translate(Math.round(delta.x), Math.round(delta.y))
        matrix = d.matrix ? mul(move, d.matrix) : move
      }
      ui({ draft: { session: t.session, matrix, point: p, box: m.box, label: '↔' } })
    } else {
      const box = geometry(t.doc, d.a, p, d.opts, e.shiftKey && !d.shift, e.altKey && !d.alt)
      const unit = d.opts.unit === 'inch' ? 'in' : d.opts.unit
      const clipped =
        d.opts.style === 'selSize' &&
        !['selRow', 'selColumn'].includes(d.opts.shape) &&
        (box.width <
          Math.round(physicalToDocument(d.opts.w, unit, t.doc.resolution, t.doc.width)) ||
          box.height <
            Math.round(physicalToDocument(d.opts.h, unit, t.doc.resolution, t.doc.height)))
      ui({
        draft: {
          session: t.session,
          box,
          clipped,
          point: p,
          ellipse: d.opts.shape === 'selEllipse',
          label: { replace: '', add: '+', subtract: '−', intersect: '∩' }[d.opts.mode],
        },
      })
    }
    cancelAnimationFrame(frame)
    const b = canvas.getBoundingClientRect()
    const speed = (x: number, v: number, n: number) =>
      Math.min(24, Math.max(0, v + 12 - x)) - Math.min(24, Math.max(0, x - n + 12))
    const dx = speed(e.clientX, b.left, b.right),
      dy = speed(e.clientY, b.top, b.bottom)
    if (dx || dy)
      frame = requestAnimationFrame(() => {
        const curr = getTab()
        if (drag && curr && valid(drag.t)) {
          state().pan(add(curr.view.pan, { x: dx, y: dy }))
          update(e)
        }
      })
  }
  function finish(commit: boolean) {
    const d = drag
    if (!d) return
    drag = undefined
    cancelAnimationFrame(frame)
    if (canvas.hasPointerCapture(d.id)) canvas.releasePointerCapture(d.id)
    const v = prefs().draft
    ui({ draft: undefined })
    if (!commit || !v || !valid(d.t)) return
    run(() => {
      if (v.matrix) {
        if (d.matrix) ui({ transform: v.matrix })
        else if (v.matrix[2] || v.matrix[5]) return transform(d.t, v.matrix, true)
      } else if (v.box?.width && v.box.height) return marquee(d.t, v.box, d.opts)
      else if (d.opts.mode === 'replace') command(d.t, 'selClear')
    })
  }
  function end(e: PointerEvent) {
    if (drag?.id !== e.pointerId) return
    if (e.type === 'pointerup') update(e)
    finish(e.type === 'pointerup')
  }
  const blur = () => finish(false)
  function key(e: KeyboardEvent) {
    if (
      (state().tool === 'lasso' && lp().mode) ||
      ((state().tool === 'quick' || state().tool === 'wand') && prefs().draft)
    )
      return
    if (
      e.isComposing ||
      document.querySelector('dialog[open]') ||
      (e.target instanceof HTMLElement &&
        e.target.closest('input,textarea,select,[contenteditable]'))
    )
      return
    const t = getTab()
    if (!t) return
    const down = e.type === 'keydown'
    if (drag) {
      if (e.code === 'Space') drag.space = down
      if (e.key === 'Escape' || e.key === 'Enter') finish(e.key === 'Enter')
      if (!down && drag) {
        if (e.key === 'Shift') drag.shift = false
        if (e.key === 'Alt') drag.alt = false
      }
      if (!e.key.startsWith('Shift') && !e.key.startsWith('Alt')) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
      return
    }
    if (!down) return
    const o = prefs()
    if (o.radius !== undefined && e.key === 'Enter') {
      run(() => soften(t, o.radius!, true))
      e.preventDefault()
      e.stopImmediatePropagation()
      return
    }
    if (
      e.key === 'Escape' &&
      (o.transform || o.menu || o.radius !== undefined || o.working || o.error)
    )
      cancel()
    else if (o.transform && e.key === 'Enter') run(() => transform(t))
    else if (active(t) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const step = e.shiftKey ? 10 : 1
      const x = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0,
        y = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
      if ((x || y) && state().tool === 'marquee') {
        if (o.transform) ui({ transform: mul(translate(x, y), o.transform) })
        else run(() => nudge(t, x, y))
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !o.transform && !maskActive(t))
        run(() => paintSelection(t, 'selDelete'))
      else return
    } else return
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  canvas.addEventListener('pointerdown', down, true)
  canvas.addEventListener('pointermove', update)
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    canvas.addEventListener(name, end)
  window.addEventListener('blur', blur)
  window.addEventListener('keydown', key, true)
  window.addEventListener('keyup', key, true)
  const unsub = useWorkspace.subscribe((v, prev) => {
    if (v.tool !== prev.tool || v.activeId !== prev.activeId) {
      blur()
      cancel()
    }
  })
  return () => {
    unsub()
    blur()
    cancel()
    canvas.removeEventListener('pointerdown', down, true)
    canvas.removeEventListener('pointermove', update)
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      canvas.removeEventListener(name, end)
    window.removeEventListener('blur', blur)
    window.removeEventListener('keydown', key, true)
    window.removeEventListener('keyup', key, true)
  }
}
