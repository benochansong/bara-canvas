import { useLayoutEffect, useRef } from 'react'
import { useText } from '../../i18n'
import { useWand, wand, update, configure, type Input } from '../../stores/wand'
import { useWorkspace } from '../../stores/workspace'
import { getTab, problem } from '../../services/selection'
import { cancelWand, schedule } from '../../services/wand'
import { operation } from '../../engines/selection/shapes'
import { channel, effective, tolerance } from '../../engines/wand/settings'
import { sampleBox, sampleColor } from '../../engines/color/sample'
import { describe } from '../../engines/color/space'
import { sample, stamp } from '../../engines/magnetic/source'
import { initial } from '../../engines/magnetic/settings'
import { screenToDocument } from '../../engines/render/coordinates'
import { ui, prefs } from '../../stores/selection'
import { WandSparkles } from 'lucide-react'

function connect(host: HTMLDivElement) {
  const canvas = host.parentElement!.querySelector('canvas')!
  const controller = new AbortController(),
    signal = controller.signal
  let drag: { input: Input; id: number; x: number; value: number; fine: boolean } | undefined,
    frame = 0
  const state = useWorkspace.getState
  function pos(e: PointerEvent) {
    const t = getTab()
    if (!t || t.pending || state().temporaryHand) return
    const p = screenToDocument(
      { x: e.clientX, y: e.clientY },
      canvas.getBoundingClientRect(),
      t.doc,
      state().area,
      t.view,
    )
    if (p.x < 0 || p.y < 0 || p.x >= t.doc.width || p.y >= t.doc.height) return
    return { x: Math.floor(p.x), y: Math.floor(p.y) }
  }
  function release(cancel: boolean) {
    const d = drag
    drag = undefined
    if (d && canvas.hasPointerCapture(d.id)) canvas.releasePointerCapture(d.id)
    if (cancel) {
      if (d?.input.drag) configure({ [channel(effective(wand().options))]: d.value })
      cancelWand()
    }
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      const p = pos(e)
      if (!p || e.button !== 0 || !e.isPrimary || drag) return
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      e.preventDefault()
      e.stopImmediatePropagation()
      const background = wand().draft?.kind === 'cwBackground'
      cancelWand()
      const o = wand().options,
        mode = operation(o.mode, e.shiftKey, e.altKey)
      const kind = o.background === 'cwClick' && background ? 'cwBackground' : 'wand'
      const input = { point: p, mode, kind } as Input
      canvas.setPointerCapture(e.pointerId)
      drag = { input, id: e.pointerId, x: e.clientX, value: tolerance(o), fine: e.shiftKey }
      update({ cursor: p })
    },
    { capture: true, signal },
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      const t = getTab(),
        p = pos(e),
        o = wand().options
      host.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)'
      host.dataset.mode = drag?.input.mode ?? operation(o.mode, e.shiftKey, e.altKey)
      host.hidden = !p && !drag
      if (drag && drag.id === e.pointerId && o.interactive) {
        const delta = e.clientX - drag.x
        if (Math.abs(delta) >= 3 || drag.input.drag) {
          drag.input.drag = true
          const v = Math.max(
            0,
            Math.min(255, Math.round(drag.value + delta * (e.shiftKey && !drag.fine ? 0.1 : 1))),
          )
          if (v !== tolerance(o)) {
            update({ options: { ...o, [channel(effective(o))]: v } })
            schedule(drag.input, false, 55)
          }
        }
      }
      if (!t || !p || !wand().inspector) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        try {
          const b = sampleBox(t.doc, p, o.size)
          const pixels = sample(t.doc, { ...initial, source: o.source, effects: o.effects }, b, 1)
          update({ cursor: p, hover: describe(sampleColor(pixels, o.average)) })
        } catch (e) {
          problem(e)
        }
      })
    },
    { signal },
  )
  canvas.addEventListener(
    'pointerup',
    (e) => {
      const d = drag
      if (!d || d.id !== e.pointerId) return
      release(false)
      if (d.input.drag) configure({})
      schedule(d.input, d.input.kind === 'wand' && (!!d.input.drag || !wand().options.live))
    },
    { signal },
  )
  canvas.addEventListener(
    'pointerleave',
    () => {
      if (!drag) host.hidden = true
    },
    { signal },
  )
  for (const k of ['pointercancel', 'lostpointercapture'] as const)
    canvas.addEventListener(
      k,
      (e) => {
        if (drag?.id === e.pointerId) release(true)
      },
      { signal },
    )
  window.addEventListener(
    'blur',
    () => {
      if (drag) release(true)
    },
    { signal },
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (
        e.isComposing ||
        document.querySelector('dialog[open]') ||
        (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]'))
      )
        return
      const v = wand()
      if (e.key === 'CapsLock' && !e.repeat) update({ precision: !v.precision })
      else if (!drag && !v.draft) return
      else if (e.key === 'Escape') release(true)
      else if (e.key === 'Enter' && v.draft) schedule(v.draft, true)
      else if (e.key.toLowerCase() === 'q') ui({ quick: !prefs().quick, hidden: false })
      else if (!['Delete', 'Backspace'].includes(e.key)) return
      e.preventDefault()
      e.stopImmediatePropagation()
    },
    { signal, capture: true },
  )
  const off = useWorkspace.subscribe((s, b) => {
    const before = b.tabs.find((t) => t.doc.id === b.activeId),
      now = getTab()
    if (s.tool !== 'wand' || !now || !before || now.session !== before.session) {
      release(false)
      cancelWand(true)
      return
    }
    if (stamp(before) !== stamp(now) || now.pending !== before.pending) {
      release(false)
      cancelWand()
      if (now.doc.marquee?.active?.id !== wand().mask?.id)
        update({ sample: undefined, mask: undefined, last: undefined })
    }
  })
  return () => {
    controller.abort()
    cancelAnimationFrame(frame)
    release(false)
    off()
    cancelWand(true)
  }
}
export default function Overlay() {
  const ref = useRef<HTMLDivElement>(null),
    t = useText(),
    v = useWand()
  useLayoutEffect(() => connect(ref.current!), [])
  return (
    <>
      <div
        ref={ref}
        hidden
        className="cw-cursor"
        aria-hidden="true"
        style={{ borderColor: v.hover?.hex }}
      >
        {!v.precision && <WandSparkles size={18} />}
        {v.progress !== undefined && <b>{Math.round(v.progress * 100)}%</b>}
      </div>
      {v.progress !== undefined && (
        <div className="sel-note" role="status">
          {t.selWork} · {Math.round(v.progress * 100)}% · Esc
        </div>
      )}
    </>
  )
}
