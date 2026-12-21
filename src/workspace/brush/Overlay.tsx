import { useLayoutEffect, useRef } from 'react'
import {
  state,
  adjust,
  update,
  useBrush,
  choose,
  swap,
  blackWhite,
  maskActive,
  targetId,
} from '../../stores/brush'
import { useWorkspace } from '../../stores/workspace'
import { getTab } from '../../services/selection'
import { begin } from '../../services/brush'
import { messages, type TextKey } from '../../i18n'
import { point, diameter, type Sample } from '../../engines/brush/path'
import { clamp, hex } from '../../engines/brush/settings'
import { screenToDocument } from '../../engines/render/coordinates'
import { sample } from '../../engines/magnetic/source'
import { initial } from '../../engines/magnetic/settings'
import { sampleBox, sampleColor } from '../../engines/color/sample'
const workspace = useWorkspace.getState
const active = () => {
  const t = getTab()
  return t ? targetId(t) + '/' + maskActive(t) : ''
}
function connect(cursor: HTMLDivElement) {
  const canvas = cursor.parentElement!.querySelector('canvas')!
  const inner = cursor.querySelector('i')!,
    badge = cursor.querySelector('output')!
  const alert = cursor.nextElementSibling as HTMLElement
  const ctrl = new AbortController(),
    signal = ctrl.signal
  let event: PointerEvent | undefined,
    alt = false,
    frame = 0,
    timer = 0,
    context = false
  let origin: { id: number; x: number; y: number; size: number; hardness: number } | undefined
  let anchor: { target: string; p: Sample } | undefined
  let drag:
    | {
        id: number
        stroke: ReturnType<typeof begin>
        target: string
        last: Sample
        finishing: boolean
      }
    | undefined
  function warn(e: unknown) {
    const t = messages()
    alert.textContent = (e instanceof Error && t[e.message as TextKey]) || t.brBad
    window.clearTimeout(timer)
    timer = window.setTimeout(() => (alert.textContent = ''), 3000)
  }
  function coords(e: PointerEvent) {
    const t = getTab()!
    return point(
      screenToDocument(
        { x: e.clientX, y: e.clientY },
        canvas.getBoundingClientRect(),
        t.doc,
        workspace().area,
        t.view,
      ),
      e,
    )
  }
  function draw() {
    const t = getTab()
    const pick = alt && !origin && !drag
    canvas.style.cursor = pick ? 'copy' : ''
    cursor.hidden = !event || !t || workspace().temporaryHand
    if (cursor.hidden || !t || !event) return
    const s = state().settings,
      precise = state().precise && !origin,
      rect = canvas.getBoundingClientRect()
    const size = diameter(s, point({ x: 0, y: 0 }, event).pressure) * t.view.zoom
    const width = pick || precise ? 18 : size
    const height = pick || precise ? 18 : (size * s.roundness) / 100
    cursor.style.left = event.clientX - rect.left + 'px'
    cursor.style.top = event.clientY - rect.top + 'px'
    cursor.style.width = width + 'px'
    cursor.style.height = height + 'px'
    cursor.style.transform =
      'translate(-50%,-50%) rotate(' + (pick || precise ? 0 : s.angle) + 'deg)'
    cursor.classList.toggle('precise', precise || pick)
    inner.style.transform = 'scale(' + s.hardness / 100 + ')'
    badge.style.transform = 'rotate(' + (precise || pick ? 0 : -s.angle) + 'deg)'
    badge.textContent = origin
      ? s.size + ' px · ' + s.hardness + '%'
      : pick
        ? messages().eyedropper
        : ''
  }
  function release(id: number) {
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
  }
  function cancel() {
    const old = drag?.id ?? origin?.id
    drag?.stroke.cancel()
    drag = undefined
    origin = undefined
    cancelAnimationFrame(frame)
    frame = 0
    if (old !== undefined) release(old)
    draw()
  }
  function tick() {
    frame = 0
    if (!drag) return
    const { stroke, finishing, target, last } = drag
    try {
      const done = stroke.flush(10, true)
      if (stroke.ended) {
        cancel()
        return
      }
      if (!done) {
        frame = requestAnimationFrame(tick)
        return
      }
      if (finishing) {
        drag = undefined
        if (stroke.commit()) anchor = { target, p: last }
        draw()
      }
    } catch (e) {
      cancel()
      warn(e)
    }
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(tick)
  }
  function down(e: PointerEvent) {
    const t = getTab()
    if (!t || workspace().temporaryHand || drag || origin || document.querySelector('dialog[open]'))
      return
    event = e
    alt = e.altKey
    context = false
    if (e.altKey && (e.button === 2 || (e.ctrlKey && e.button === 0))) {
      context = e.button === 2
      origin = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        size: state().settings.size,
        hardness: state().settings.hardness,
      }
      e.preventDefault()
    } else if (e.button !== 0) return
    else {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      const p = coords(e),
        target = active()
      try {
        if (alt) {
          const { all, sample: size } = state()
          const rgba = sampleColor(
            sample(
              t.doc,
              { ...initial, source: all ? 'mgAll' : 'mgRendered', effects: true },
              sampleBox(t.doc, p, size),
              1,
            ),
            'cwWeighted',
          )
          if (rgba[3]) choose('foreground', { hex: hex(rgba.slice(0, 3)), alpha: 100 })
          draw()
          return
        }
        const from = e.shiftKey && anchor?.target === target ? anchor.p : undefined
        const stroke = begin(t, !!from)
        drag = { id: e.pointerId, stroke, target, last: p, finishing: false }
        if (from) stroke.engine.path.add({ ...p, x: from.x, y: from.y })
        stroke.engine.path.add(p)
        schedule()
      } catch (e) {
        cancel()
        warn(e)
        return
      }
    }
    try {
      canvas.setPointerCapture(e.pointerId)
    } catch {
      /* synthetic pen events */
    }
    draw()
  }
  function move(e: PointerEvent) {
    if (
      drag?.finishing ||
      (drag && e.pointerId !== drag.id) ||
      (origin && e.pointerId !== origin.id)
    )
      return
    event = e
    alt = e.altKey
    if (origin) {
      adjust({
        size: clamp('size', origin.size + (e.clientX - origin.x) / getTab()!.view.zoom),
        hardness: clamp('hardness', origin.hardness + origin.y - e.clientY),
      })
    } else if (drag) {
      try {
        const events = e.getCoalescedEvents?.() ?? []
        for (const v of events.length ? events : [e]) {
          const p = coords(v)
          drag.last = p
          drag.stroke.engine.path.add(p)
        }
        schedule()
      } catch (e) {
        cancel()
        warn(e)
      }
    }
    draw()
  }
  function up(e: PointerEvent) {
    if (origin?.id === e.pointerId) {
      origin = undefined
      release(e.pointerId)
      draw()
      return
    }
    if (!drag || drag.id !== e.pointerId || drag.finishing) return
    try {
      const p = coords(e)
      if (!p.pressure) p.pressure = drag.last.pressure
      drag.last = p
      drag.finishing = true
      drag.stroke.engine.path.add(p)
      drag.stroke.engine.path.finish()
      release(e.pointerId)
      cancelAnimationFrame(frame)
      tick()
    } catch (e) {
      cancel()
      warn(e)
    }
  }
  function lost(e: PointerEvent) {
    if ((drag?.id === e.pointerId && !drag.finishing) || origin?.id === e.pointerId) cancel()
  }
  function keys(e: KeyboardEvent) {
    if (
      e.isComposing ||
      document.querySelector('dialog[open]') ||
      (e.target instanceof HTMLElement &&
        e.target.closest('input,select,textarea,[contenteditable]'))
    )
      return
    const mod = e.ctrlKey || e.metaKey
    if (
      (drag || origin) &&
      (e.key === 'Escape' || (mod && ['KeyZ', 'KeyY', 'KeyS'].includes(e.code)))
    ) {
      cancel()
      if (mod && e.code === 'KeyS') return
    } else if (mod) return
    else if (e.key === 'Alt') {
      alt = true
      draw()
    } else if (e.altKey) return
    else if (e.code === 'CapsLock') {
      if (!e.repeat) update({ precise: !state().precise })
    } else if (e.code === 'KeyX' && !e.shiftKey) swap()
    else if (e.code === 'KeyD' && !e.shiftKey) blackWhite()
    else if (/^Digit[0-9]$/.test(e.code))
      adjust({ [e.shiftKey ? 'flow' : 'opacity']: (Number(e.code.slice(-1)) || 10) * 10 })
    else if (e.code === 'BracketLeft' || e.code === 'BracketRight') {
      const { size, hardness } = state().settings,
        dir = e.code === 'BracketLeft' ? -1 : 1
      adjust(
        e.shiftKey
          ? { hardness: clamp('hardness', hardness + dir * 5) }
          : { size: clamp('size', size + dir * Math.max(1, Math.round(size / 10))) },
      )
    } else return
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  const unwatch = useWorkspace.subscribe((w) => {
    if (drag && (w.tool !== 'brush' || !drag.stroke.compatible())) cancel()
    if (anchor && anchor.target !== active()) anchor = undefined
    draw()
  })
  const unbrush = useBrush.subscribe(() => {
    if (drag && (!drag.stroke.compatible() || state().picker)) cancel()
    if (anchor && anchor.target !== active()) anchor = undefined
    draw()
  })
  canvas.addEventListener('pointerdown', down, { signal })
  canvas.addEventListener('pointermove', move, { signal })
  canvas.addEventListener(
    'pointerleave',
    () => {
      event = undefined
      draw()
    },
    { signal },
  )
  canvas.addEventListener('pointerup', up, { signal })
  canvas.addEventListener('pointercancel', lost, { signal })
  canvas.addEventListener('lostpointercapture', lost, { signal })
  canvas.addEventListener(
    'contextmenu',
    (e) => {
      if (context) {
        e.preventDefault()
        context = false
      }
    },
    { signal },
  )
  window.addEventListener('keydown', keys, { capture: true, signal })
  window.addEventListener(
    'keyup',
    (e) => {
      if (e.key === 'Alt') {
        alt = false
        draw()
      }
    },
    { signal },
  )
  window.addEventListener(
    'blur',
    () => {
      event = undefined
      alt = false
      cancel()
    },
    { signal },
  )
  return () => {
    ctrl.abort()
    unwatch()
    unbrush()
    cancel()
    clearTimeout(timer)
    canvas.style.cursor = ''
  }
}
export function BrushOverlay() {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => connect(ref.current!), [])
  return (
    <>
      <div ref={ref} className="br-cursor" aria-hidden hidden>
        <i />
        <b />
        <output />
      </div>
      <div className="br-warning" role="status" />
    </>
  )
}
