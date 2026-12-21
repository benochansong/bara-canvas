import { useLayoutEffect, useRef } from 'react'
import { quick, useQuick, configure, update } from '../../stores/quick'
import { useWorkspace } from '../../stores/workspace'
import { getTab } from '../../services/selection'
import { accept, cancelQuick, collect, processBrush, strokes } from '../../services/quick'
import { append, diameter, dabs, start } from '../../engines/quick/brush'
import type { Mark, Stroke } from '../../engines/quick/settings'
import { origin, screenToDocument } from '../../engines/render/coordinates'
import { stamp } from '../../engines/magnetic/source'
import { ui, prefs } from '../../stores/selection'
import { useText } from '../../i18n'
const state = useWorkspace.getState
function connect(el: HTMLDivElement, root: ShadowRoot) {
  const canvas = el.parentElement!.querySelector('canvas')!
  const surface = document.createElement('canvas'),
    g = surface.getContext('2d')!
  surface.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'
  root.appendChild(surface)
  const controller = new AbortController(),
    signal = controller.signal
  let drag: { stroke: Stroke; id: number } | undefined,
    frame = 0,
    last = 0,
    cursor: Mark | undefined,
    modifier: Stroke['mode'] | undefined
  let processing = false
  const queue: Stroke[] = []
  async function submit(s: Stroke) {
    if (processing) {
      queue.push(s)
      return
    }
    processing = true
    try {
      let next: Stroke | undefined = s
      while (next) {
        if (quick().ready) accept()
        await processBrush(collect(next), quick().options.preview ? 'preview' : 'commit')
        next = queue.shift()
      }
    } finally {
      processing = false
    }
  }
  function paint() {
    frame = 0
    const t = getTab()
    if (!t) return
    const v = quick(),
      o = v.options,
      z = t.view.zoom,
      area = state().area,
      p = origin(t.doc, area, t.view),
      dpr = devicePixelRatio || 1
    const width = Math.round(area.width * dpr),
      height = Math.round(area.height * dpr)
    if (surface.width !== width || surface.height !== height) {
      surface.width = width
      surface.height = height
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, width, height)
    g.save()
    g.translate(p.x, p.y)
    g.scale(z, z)
    const box = v.result?.box,
      map = v.result?.map
    if (map && o.map !== 'lpOff') {
      const c = document.createElement('canvas')
      c.width = map.width
      c.height = map.height
      const ctx = c.getContext('2d')!,
        im = ctx.createImageData(c.width, c.height)
      im.data.set(map.pixels)
      ctx.putImageData(im, 0, 0)
      g.drawImage(c, map.box.x, map.box.y, map.box.width, map.box.height)
      c.width = 0
    }
    if (box && o.region) {
      g.lineWidth = 1 / z
      g.strokeStyle = '#edc563'
      g.strokeRect(box.x, box.y, box.width, box.height)
    }
    const marks = o.seeds ? (v.draft ?? strokes(t)).slice() : []
    if (drag && marks.at(-1) !== drag.stroke) marks.push(drag.stroke)
    g.globalAlpha = 0.48
    for (const s of marks) {
      g.beginPath()
      g.fillStyle = s.mode === 'subtract' ? '#ff5576' : '#33ecc7'
      dabs(s, (q, r) => {
        if (
          (q.x + r) * z + p.x < 0 ||
          (q.y + r) * z + p.y < 0 ||
          (q.x - r) * z + p.x > area.width ||
          (q.y - r) * z + p.y > area.height
        )
          return
        g.moveTo(
          q.x + r * Math.cos((s.angle * Math.PI) / 180),
          q.y + r * Math.sin((s.angle * Math.PI) / 180),
        )
        g.ellipse(q.x, q.y, r, (r * s.roundness) / 100, (s.angle * Math.PI) / 180, 0, Math.PI * 2)
      })
      g.fill()
    }
    g.restore()
    if (!cursor || !o.cursor || state().temporaryHand) return
    const x = p.x + cursor.x * z,
      y = p.y + cursor.y * z
    const brush = drag?.stroke ?? o,
      mode = drag?.stroke.mode ?? modifier ?? o.mode
    const size = diameter(brush, cursor.pressure),
      r = (size * z) / 2
    g.save()
    g.translate(x, y)
    for (const dark of [true, false]) {
      g.lineWidth = dark ? 3 : 1
      g.strokeStyle = dark ? '#091324' : '#fff'
      g.beginPath()
      if (!v.precision) {
        for (const u of [r, (r * brush.hardness) / 100]) {
          if (u < 0.5) continue
          const angle = (brush.angle * Math.PI) / 180
          g.moveTo(u * Math.cos(angle), u * Math.sin(angle))
          g.ellipse(0, 0, u, (u * brush.roundness) / 100, angle, 0, Math.PI * 2)
        }
      }
      g.setLineDash(dark ? [] : [4, 3])
      g.stroke()
      g.setLineDash([])
      g.beginPath()
      g.moveTo(-4, 0)
      g.lineTo(4, 0)
      if (mode !== 'subtract') {
        g.moveTo(0, -4)
        g.lineTo(0, 4)
      }
      g.stroke()
      const label =
        (mode === 'subtract' ? '− ' : mode === 'add' ? '+ ' : '') + Math.round(size) + ' px'
      g.font = '11px sans-serif'
      if (dark) g.strokeText(label, 9, -10)
      else {
        g.fillStyle = 'white'
        g.fillText(label, 9, -10)
      }
    }
    g.restore()
  }
  const draw = () => {
    if (!frame) frame = requestAnimationFrame(paint)
  }
  const read = (e: PointerEvent) => {
    const t = getTab()!
    const p = screenToDocument(
      { x: e.clientX, y: e.clientY },
      canvas.getBoundingClientRect(),
      t.doc,
      state().area,
      t.view,
    )
    return { ...p, pressure: e.pointerType === 'pen' ? e.pressure || 0.5 : 1, time: e.timeStamp }
  }
  const mod = (e: MouseEvent | KeyboardEvent) =>
    e.altKey ? 'subtract' : e.shiftKey ? 'add' : undefined
  function release(cancel = false) {
    const d = drag
    drag = undefined
    if (d && canvas.hasPointerCapture(d.id)) canvas.releasePointerCapture(d.id)
    if (cancel) {
      queue.length = 0
      cancelQuick()
    }
    update({ drawing: false })
    draw()
  }
  canvas.addEventListener(
    'contextmenu',
    (e) => {
      e.preventDefault()
      if (!drag) update({ panel: 'qsSettings' })
    },
    { signal },
  )
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      const t = getTab()
      if (!t || t.pending || e.button !== 0 || !e.isPrimary || drag || state().temporaryHand) return
      const p = read(e)
      if (p.x < 0 || p.y < 0 || p.x >= t.doc.width || p.y >= t.doc.height) return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      if (!processing && quick().progress !== undefined) return
      if (quick().ready) accept()
      const o = quick().options,
        mode = mod(e) ?? (processing && o.auto && o.mode === 'replace' ? 'add' : o.mode)
      if (!processing) cancelQuick()
      canvas.setPointerCapture(e.pointerId)
      cursor = p
      drag = { id: e.pointerId, stroke: start(o, mode, p) }
      update({ drawing: true })
      last = performance.now()
      draw()
    },
    { signal, capture: true },
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!getTab()) return
      cursor = read(e)
      modifier = mod(e)
      if (drag && e.pointerId === drag.id) {
        const s = drag.stroke
        try {
          for (const v of e.getCoalescedEvents?.() ?? []) append(s, read(v))
          append(s, cursor)
          if (!processing && performance.now() - last > 125 && quick().progress === undefined) {
            last = performance.now()
            void processBrush(collect({ ...s, points: s.points.slice() }), 'draw')
          }
        } catch {
          release(true)
          ui({ error: 'lpLimit' })
        }
      }
      draw()
    },
    { signal },
  )
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (!drag || drag.id !== e.pointerId || !getTab()) return
      const s = drag.stroke
      try {
        append(s, read(e), true)
      } catch {
        release(true)
        ui({ error: 'lpLimit' })
        return
      }
      release()
      void submit(s)
    },
    { signal },
  )
  canvas.addEventListener(
    'pointerleave',
    () => {
      cursor = undefined
      draw()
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
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!e.altKey || drag) return
      e.preventDefault()
      e.stopImmediatePropagation()
      configure({
        size: Math.max(1, Math.min(2000, quick().options.size + (e.deltaY > 0 ? -2 : 2))),
      })
    },
    { capture: true, passive: false, signal },
  )
  function key(e: KeyboardEvent) {
    if (
      e.isComposing ||
      document.querySelector('dialog[open]') ||
      (e.target instanceof HTMLElement &&
        e.target.closest('input,select,textarea,[contenteditable]'))
    )
      return
    modifier = mod(e)
    draw()
    if (e.type === 'keyup') return
    const v = quick(),
      o = v.options
    if (e.code === 'BracketLeft' || e.code === 'BracketRight') {
      const step = e.code === 'BracketLeft' ? -1 : 1
      configure(
        e.shiftKey
          ? { hardness: Math.max(0, Math.min(100, o.hardness + step * 5)) }
          : { size: Math.max(1, Math.min(2000, o.size + step)) },
      )
    } else if (e.key === 'CapsLock' && !e.repeat) update({ precision: !v.precision })
    else if (!drag && !v.draft) return
    else if (e.key === 'Escape') release(true)
    else if (e.key === 'Enter') accept()
    else if (e.key.toLowerCase() === 'q') ui({ quick: !prefs().quick, hidden: false })
    else if (!['Delete', 'Backspace'].includes(e.key)) return
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  window.addEventListener('keydown', key, { capture: true, signal })
  window.addEventListener('keyup', key, { capture: true, signal })
  window.addEventListener(
    'blur',
    () => {
      if (drag) release(true)
    },
    { signal },
  )
  const off = useWorkspace.subscribe((s, b) => {
    const t = getTab(),
      prev = b.tabs.find((v) => v.doc.id === b.activeId)
    if (
      !t ||
      !prev ||
      s.tool !== 'quick' ||
      stamp(t) !== stamp(prev) ||
      t.pending !== prev.pending
    ) {
      if (
        !quick().result ||
        t?.doc.marquee?.active?.id !== quick().result?.mask.id ||
        !t ||
        !prev ||
        t.session !== prev.session ||
        s.tool !== 'quick' ||
        t.pending !== prev.pending
      )
        release(true)
    }
    draw()
  })
  const stop = useQuick.subscribe((v, b) => {
    if (!v.result && !v.draft && b.draft) queue.length = 0
    draw()
  })
  draw()
  return () => {
    controller.abort()
    off()
    stop()
    release()
    cancelQuick(true)
    update({ panel: undefined })
    cancelAnimationFrame(frame)
    root.replaceChildren()
    surface.width = 0
  }
}
export default function Overlay() {
  const el = useRef<HTMLDivElement>(null),
    root = useRef<ShadowRoot | null>(null),
    v = useQuick(),
    t = useText()
  useLayoutEffect(() => {
    const host = el.current!
    return connect(host, root.current ?? (root.current = host.attachShadow({ mode: 'closed' })))
  }, [])
  return (
    <>
      <div
        className="sel-ink lp-overlay qs-layer"
        ref={el}
        data-drawing={v.drawing}
        data-ready={v.ready}
      />
      {v.progress !== undefined && (
        <div className="sel-note" role="status">
          {t.selWork} · {Math.round(v.progress * 100)}% · Esc
        </div>
      )}
    </>
  )
}
