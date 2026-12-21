import { style, strokeOptions, useLibrary } from '../../stores/library'
import { useLayoutEffect, useRef, useState } from 'react'
import { useWords, type Word } from '../../i18n/dynamics'
import { Stroke } from '../../engines/brush/engine'
import { point, batch, type Sample } from '../../engines/brush/input'
import { identity } from '../../engines/transform/matrix'
import { eraseTool } from '../../engines/brush/drawing'
import { profile, activeTool, useDrawing } from '../../stores/drawing'
import { useBrush } from '../../stores/brush'
import { capabilities, signalInput, snapshot, useSignal, useProfiles } from '../../stores/dynamics'
import type { Pressure } from '../../engines/brush/pressure'
const modes = ['rise', 'fall', 'arch', 'sCurve', 'calligraphy', 'shading', 'live'] as const
export function Pad({
  live = false,
  trial,
  collect,
}: {
  live?: boolean
  trial?: Pressure
  collect?: (v: number) => void
}) {
  const t = useWords(),
    ref = useRef<HTMLCanvasElement>(null),
    [mode, set] = useState<Word>(live ? 'live' : 'arch'),
    [revision, clear] = useState(0)
  const profiles = useProfiles(),
    active = useLibrary((s) => s.active),
    drawing = useDrawing(),
    brush = useBrush((s) => s.settings)
  useLayoutEffect(() => {
    const canvas = ref.current!,
      g = canvas.getContext('2d', { willReadFrequently: true })!,
      { width, height } = canvas
    const tool = activeTool() === 'magicEraser' ? 'brush' : activeTool(),
      v = profile(tool)
    const settings = {
      ...v,
      size: Math.min(52, v.size),
      flow: mode === 'shading' ? Math.min(18, v.flow) : v.flow,
    }
    if (mode === 'calligraphy') settings.roundness = Math.min(34, v.roundness)
    const real = mode === 'live',
      remove = eraseTool(tool)
    g.clearRect(0, 0, width, height)
    if (remove) {
      g.fillStyle = '#c8ebff'
      g.fillRect(0, 0, width, height)
    }
    let stroke: Stroke | undefined,
      id: number | undefined,
      frame = 0,
      last: Sample | undefined,
      original: ImageData
    function start() {
      original = g.getImageData(0, 0, width, height)
      const opts = strokeOptions(snapshot(1, false, tool))
      if (trial) opts.pressure = trial
      if (!real && !opts.d.seed) opts.seed = 31
      stroke = new Stroke(
        {
          width,
          height,
          doc: { width, height },
          tool,
          settings,
          matrix: identity,
          mask: false,
          locked: false,
          dynamics: opts,
          style: style(tool),
          caps: real ? capabilities : undefined,
          read: (_k, x, y, w, h) => g.getImageData(x, y, w, h).data,
        },
        settings,
        { hex: '#c8ebff', alpha: 100 },
      )
    }
    function render() {
      if (!stroke) return
      stroke.flush()
      for (const v of stroke.updated.values())
        g.putImageData(new ImageData(v.data, v.width, v.height), v.x, v.y)
      stroke.updated.clear()
    }
    if (!real) {
      start()
      for (let i = 0; i <= 96; i++) {
        const t = i / 96,
          a = t * Math.PI * 2,
          pressure = mode === 'rise' ? t : mode === 'fall' ? 1 - t : Math.sin(Math.PI * t)
        const x = 26 + t * (width - 52),
          y =
            height / 2 +
            Math.sin(a) *
              (mode === 'sCurve' || mode === 'calligraphy' ? height * 0.23 : height * 0.07)
        stroke!.path.add({
          ...point({ x, y }),
          pointerType: 'pen',
          time: i * 6,
          pressure,
          raw: pressure,
          tiltX: 55 * Math.cos(a),
          tiltY: 42 * Math.sin(a),
          twist: 355 * t,
        })
      }
      stroke!.path.finish()
      render()
      return
    }
    function tick() {
      frame = 0
      if (!stroke) return
      const chase = stroke.path.chase()
      render()
      if (chase) frame = requestAnimationFrame(tick)
    }
    function feed(e: PointerEvent) {
      if (e.pointerId !== id || !stroke) return
      const rect = canvas.getBoundingClientRect(),
        events = batch(e)
      for (const item of events) {
        if (item.type === 'pointerup') continue
        const p = point(
          {
            x: ((item.clientX - rect.left) * width) / rect.width,
            y: ((item.clientY - rect.top) * height) / rect.height,
          },
          item,
        )
        p.count = events.length > 1 ? events.length : 0
        if (p.pointerType === 'pen' && p.raw !== undefined) collect?.(p.raw)
        stroke.path.add(p)
        last = stroke.path.current
        if (last) signalInput(last, capabilities)
      }
      if (!frame) frame = requestAnimationFrame(tick)
    }
    function down(e: PointerEvent) {
      if (id !== undefined || (e.button !== 0 && e.button !== 5)) return
      id = e.pointerId
      last = undefined
      try {
        canvas.setPointerCapture(id)
      } catch {
        /* synthetic events */
      }
      start()
      feed(e)
    }
    function up(e: PointerEvent) {
      if (e.pointerId !== id || !stroke) return
      feed(e)
      stroke.path.finish()
      render()
      if (last) signalInput({ ...last, contact: false, buttons: 0 }, capabilities)
      stroke = undefined
      id = undefined
    }
    function cancel() {
      if (stroke) g.putImageData(original, 0, 0)
      stroke = undefined
      id = undefined
    }
    const ctrl = new AbortController(),
      options = { signal: ctrl.signal }
    canvas.addEventListener('pointerdown', down, options)
    canvas.addEventListener('pointermove', feed, options)
    canvas.addEventListener('pointerup', up, options)
    canvas.addEventListener('pointercancel', cancel, options)
    canvas.addEventListener('lostpointercapture', cancel, options)
    window.addEventListener('blur', cancel, options)
    return () => {
      ctrl.abort()
      cancelAnimationFrame(frame)
    }
  }, [mode, revision, trial, collect, profiles, drawing, brush, active])
  return (
    <div className="dy-pad">
      <div className="dy-row">
        <strong>{mode === 'live' ? t.test : t.synthetic}</strong>
        {!live && (
          <select aria-label={t.preview} value={mode} onChange={(e) => set(e.target.value as Word)}>
            {modes.map((k) => (
              <option key={k} value={k}>
                {t[k]}
              </option>
            ))}
          </select>
        )}
        {mode === 'live' && <button onClick={() => clear(revision + 1)}>{t.clear}</button>}
      </div>
      <canvas
        ref={ref}
        width={320}
        height={mode === 'live' ? 162 : 88}
        aria-label={t.test}
        className={mode === 'live' ? 'live' : ''}
      />
    </div>
  )
}
const fmt = (x?: number) => (x === undefined ? '—' : Number(x.toFixed(3)))
export function Meter({ full = false }: { full?: boolean }) {
  const t = useWords(),
    { last: q, caps, trace, total, rate } = useSignal()
  return (
    <div className="dy-meter">
      <div className="dy-row">
        <strong>
          {q?.pointerType ?? t.unknown} {q ? '#' + q.pointerId : ''}
        </strong>
        <span>
          {t.raw} {fmt(q?.raw)}
        </span>
        <span>
          {t.output} {fmt(q?.pressure)}
        </span>
      </div>
      <progress value={q?.pressure ?? 0} max="1" />
      {!full && (
        <small>
          {t.tilt} {fmt(q?.tilt)} · {t.rotation} {fmt(q?.rotation)}° · {fmt(q?.velocity)} px/s
        </small>
      )}
      {full && (
        <>
          <svg className="dy-trace" viewBox="0 0 320 62">
            <polyline
              points={trace.map((p, i) => [i * 1.92, 58 - 54 * p].join(',')).join(' ')}
              fill="none"
              stroke="#38d9a9"
              strokeWidth={1.5}
            />
            <circle cx="285" cy="31" r="24" fill="none" stroke="#59616e" />
            <line
              x1="285"
              y1="31"
              x2={285 + 24 * (q?.tilt ?? 0)}
              y2="31"
              stroke="#32c5ff"
              strokeWidth="3"
              transform={'rotate(' + (q?.bearing ?? 0) + ' 285 31)'}
            />
            {q?.rotation !== undefined && (
              <line
                x1="302"
                y1="31"
                x2="311"
                y2="31"
                stroke="#ffb84d"
                strokeWidth="3"
                transform={'rotate(' + q.rotation + ' 285 31)'}
              />
            )}
          </svg>
          <div className="dy-stats">
            {Object.entries({
              [t.contact]: q?.contact ? '●' : '○',
              [t.input]: fmt(q?.normalized),
              'Tilt X / Y': fmt(q?.tiltX) + ' / ' + fmt(q?.tiltY),
              [t.rotation]: fmt(q?.twist),
              [t.direction]: fmt(q?.direction),
              [t.tangential]: fmt(q?.tangential),
              [t.velocity]: fmt(q?.velocity) + ' px/s',
              [t.buttons]: (q?.button ?? '—') + ' / ' + (q?.buttons ?? '—'),
              [t.eraser]: q?.eraser ? '●' : '○',
              [t.coalesced]: q?.count ?? 0,
              [t.samples]: total,
              [t.rate]: rate,
            }).map(([k, v]) => (
              <span key={k}>
                {k}
                <b>{v}</b>
              </span>
            ))}
          </div>
          <div className="dy-stats">
            {(['pressure', 'tilt', 'rotation', 'eraser', 'coalesced', 'touch'] as const).map(
              (k) => (
                <span key={k}>
                  {t[k]}
                  <b>{t[caps[k]]}</b>
                </span>
              ),
            )}
          </div>
        </>
      )}
    </div>
  )
}
