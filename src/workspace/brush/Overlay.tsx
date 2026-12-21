import { useLayoutEffect, useRef } from 'react'
import { state, update, useBrush, choose, swap, blackWhite, targetId } from '../../stores/brush'
import { useWorkspace } from '../../stores/workspace'
import { getTab } from '../../services/selection'
import {
  activeTool,
  draw as options,
  profile,
  modify as adjust,
  useDrawing,
  change,
} from '../../stores/drawing'
import { showProtection } from './protection'
import { pixel } from '../../engines/brush/drawing'
import { snapped, layout } from '../../engines/brush/pencil'
import { layer } from '../../services/layerMask'
import { magic } from '../../services/magicEraser'
import { inDocument } from '../../engines/clipboard/mask'
import { project, matrix, inverse } from '../../engines/transform/matrix'
import { documentToViewport } from '../../engines/render/coordinates'
import { begin, reason, onMask } from '../../services/brush'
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
  return t ? targetId(t) + '/' + onMask(t) + '/' + activeTool() : ''
}
function connect(cursor: HTMLDivElement) {
  const canvas = cursor.parentElement!.querySelector('canvas')!
  const inner = cursor.querySelector('i')!,
    badge = cursor.querySelector('output')!
  const alert = cursor.nextElementSibling as HTMLElement
  const ctrl = new AbortController(),
    signal = ctrl.signal
  const protection = alert.nextElementSibling as HTMLElement
  let job: ReturnType<typeof magic> | undefined,
    click: { id: number; p: Sample } | undefined,
    protectFrame = 0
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
        line?: Sample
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
    protection.hidden = true
    cancelAnimationFrame(protectFrame)
    if (cursor.hidden || !t || !event) return
    const s = profile(),
      tool = activeTool(),
      isMagic = tool === 'magicEraser'
    const precise = (state().precise || isMagic) && !origin
    const rect = canvas.getBoundingClientRect()
    const d = diameter(s, point({ x: 0, y: 0 }, event).pressure)
    let size = d * t.view.zoom,
      x = event.clientX - rect.left,
      y = event.clientY - rect.top,
      transform = 'rotate(' + s.angle + 'deg)'
    if (pixel(tool, s) && !pick && !precise) {
      const l = layer(t)
      try {
        const m = onMask(t) && l.pasteMask ? inDocument(l, l.pasteMask).transform : matrix(l)
        const center = layout(project(inverse(m), coords(event)), d)
        const p = project(m, center)
        const v = documentToViewport(p, t.doc, workspace().area, t.view)
        x = v.x
        y = v.y
        size = center.size * t.view.zoom
        const u = project(m, { ...center, x: center.x + 1 }),
          b = project(m, { ...center, y: center.y + 1 })
        transform = 'matrix(' + [u.x - p.x, u.y - p.y, b.x - p.x, b.y - p.y, 0, 0].join(',') + ')'
      } catch {
        return
      }
    }
    if (tool === 'backgroundEraser' && s.protect && options().preview && !drag && !pick) {
      const p = coords(event)
      protectFrame = requestAnimationFrame(() => {
        try {
          showProtection(protection, t, s, p)
        } catch {
          protection.hidden = true
        }
      })
    }
    cursor.style.left = x + 'px'
    cursor.style.top = y + 'px'
    cursor.style.width = (pick || precise ? 18 : size) + 'px'
    cursor.style.height = (pick || precise ? 18 : (size * s.roundness) / 100) + 'px'
    cursor.style.transform = 'translate(-50%,-50%) ' + (pick || precise ? '' : transform)
    cursor.classList.toggle(
      'square',
      pixel(tool, s) &&
        (s.rubber === 'drBlock' || s.shape === 'drSquare' || s.shape === 'drHardSquare'),
    )
    cursor.classList.toggle('sample', tool === 'backgroundEraser')
    cursor.classList.toggle('precise', precise || pick)
    inner.style.transform = 'scale(' + s.hardness / 100 + ')'
    badge.style.transform = 'rotate(' + (precise || pick ? 0 : -s.angle) + 'deg)'
    badge.textContent = origin
      ? s.size + ' px · ' + s.hardness + '%'
      : pick
        ? messages().eyedropper
        : isMagic
          ? '✦'
          : tool === 'backgroundEraser' && s.protect
            ? messages().drProtect
            : ''
  }
  function release(id: number) {
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
  }
  function cancel() {
    const old = drag?.id ?? origin?.id ?? click?.id
    job?.cancel()
    job = undefined
    click = undefined
    alert.textContent = ''
    drag?.stroke.cancel()
    drag = undefined
    origin = undefined
    cancelAnimationFrame(frame)
    frame = 0
    if (options().tip) change({ tip: undefined })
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
        if (options().tip) change({ tip: undefined })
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
    if (
      !t ||
      workspace().temporaryHand ||
      drag ||
      origin ||
      click ||
      job ||
      document.querySelector('dialog[open]')
    )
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
        size: profile().size,
        hardness: profile().hardness,
      }
      e.preventDefault()
    } else if (e.button !== 0 && !(e.pointerType === 'pen' && (e.button === 5 || e.buttons === 32)))
      return
    else {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      if (!alt && e.pointerType === 'pen' && (e.button === 5 || e.buttons === 32))
        change({ tip: 'eraser' })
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
        if (activeTool() === 'magicEraser') {
          const problem = reason(t)
          if (problem) throw Error(problem)
          click = { id: e.pointerId, p }
          try {
            canvas.setPointerCapture(e.pointerId)
          } catch {
            /* synthetic */
          }
          return
        }
        const from = e.shiftKey && anchor?.target === target ? anchor.p : undefined
        if (from) Object.assign(p, snapped(from, p, profile()))
        const stroke = begin(t, !!from, p)
        drag = { id: e.pointerId, stroke, target, last: p, line: from, finishing: false }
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
    } else if (drag && !drag.line) {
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
    if (click && click.id === e.pointerId) {
      const t = getTab()!,
        p = click.p,
        opts = profile(),
        target = active()
      click = undefined
      release(e.pointerId)
      const task = magic(t, p, opts)
      job = task
      clearTimeout(timer)
      alert.textContent = messages().drLoading
      void task
        .run()
        .then((r) => {
          if (job !== task) return
          alert.textContent = ''
          if (
            !r?.mask.count ||
            active() !== target ||
            getTab()?.doc !== t.doc ||
            profile() !== opts
          ) {
            job = undefined
            return
          }
          const stroke = begin(t, false, p, r.mask)
          job = undefined
          drag = { id: e.pointerId, stroke, target, last: p, finishing: true }
          stroke.engine.path.add(p)
          stroke.engine.path.finish()
          tick()
        })
        .catch((err) => {
          if (job === task) {
            cancel()
            warn(err)
          }
        })
      return
    }
    if (origin?.id === e.pointerId) {
      origin = undefined
      release(e.pointerId)
      draw()
      return
    }
    if (!drag || drag.id !== e.pointerId || drag.finishing) return
    try {
      const p = drag.line ? drag.last : coords(e)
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
    if (
      click?.id === e.pointerId ||
      (drag?.id === e.pointerId && !drag.finishing) ||
      origin?.id === e.pointerId
    )
      cancel()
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
      (drag || origin || job || click) &&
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
      const { size, hardness } = profile(),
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
  const undraw = useDrawing.subscribe((s, prev) => {
    if (
      (drag && !drag.stroke.compatible()) ||
      ((click || job) && (s.tool !== prev.tool || s.profiles !== prev.profiles))
    )
      cancel()
    if (anchor && anchor.target !== active()) anchor = undefined
    draw()
  })
  const unwatch = useWorkspace.subscribe((w, old) => {
    if (
      (job || click) &&
      (w.tool !== 'brush' ||
        w.activeId !== old.activeId ||
        w.tabs.find((v) => v.doc.id === w.activeId)?.doc !==
          old.tabs.find((v) => v.doc.id === old.activeId)?.doc)
    )
      cancel()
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
    undraw()
    cancelAnimationFrame(protectFrame)
    event = undefined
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
      <div className="dr-protect" hidden />
    </>
  )
}
