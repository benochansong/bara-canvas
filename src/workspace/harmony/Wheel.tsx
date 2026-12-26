import { useEffect, useRef, useState } from 'react'
import { LockKeyhole } from 'lucide-react'
import {
  active,
  axes,
  locate,
  position,
  radius,
  snap,
  type Harmony,
} from '../../core/chroma/harmony/model'
import { background, Frames, type Frame } from '../../core/chroma/harmony/wheel'
import { add, move, output } from '../../core/chroma/harmony/rules'
import { clamp, luminance } from '../../core/chroma/math'
import { hex } from '../../core/chroma/text'
import { useT } from '../chroma/controls'
import { type Edit } from './controls'
function useWheel({ mode, space, relative }: Harmony, l: number) {
  const ref = useRef<HTMLCanvasElement>(null),
    [size, set] = useState(320)
  const worker = useRef<Worker | null>(null),
    seq = useRef(new Frames())
  useEffect(() => {
    const canvas = ref.current!
    const obs = new ResizeObserver(() =>
      set(
        Math.min(
          1024,
          Math.max(
            160,
            Math.round(canvas.parentElement!.getBoundingClientRect().width * devicePixelRatio),
          ),
        ),
      ),
    )
    obs.observe(canvas)
    try {
      worker.current = new Worker(new URL('./wheel.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      worker.current = null
    }
    return () => {
      obs.disconnect()
      worker.current?.terminate()
    }
  }, [])
  useEffect(() => {
    const p: Frame = { mode, space, relative, l, size },
      id = seq.current.request()
    function paint(pixels: Uint8ClampedArray) {
      const canvas = ref.current
      if (!canvas || !seq.current.current(id)) return
      canvas.width = canvas.height = size
      const ctx = canvas.getContext('2d')!,
        data = ctx.createImageData(size, size)
      data.data.set(pixels)
      ctx.putImageData(data, 0, 0)
    }
    const timer = setTimeout(() => {
      const w = worker.current
      if (!w) return paint(background(p))
      w.onmessage = (e) => {
        if (e.data.id === id) paint(e.data.pixels)
      }
      w.onerror = () => {
        w.terminate()
        worker.current = null
        paint(background(p))
      }
      w.postMessage({ p, id })
    }, 25)
    return () => clearTimeout(timer)
  }, [l, size, mode, relative, space])
  return ref
}
type Drag = {
  s: Harmony
  id: number
  frame: number
  startX: number
  startY: number
  newPoint: boolean
}
export function Wheel({ s, send }: Edit) {
  const c = active(s),
    v = axes(s, c.color, c.angle),
    t = useT(),
    canvas = useWheel(s, +v.l.toFixed(5))
  const drag = useRef<Drag | null>(null)
  useEffect(() => {
    const cancel = () => {
      if (drag.current) cancelAnimationFrame(drag.current.frame)
      drag.current = null
      send('cancel')
    }
    const el = canvas.current?.parentElement
    el?.addEventListener('abort-drag', cancel)
    window.addEventListener('blur', cancel)
    return () => {
      el?.removeEventListener('abort-drag', cancel)
      window.removeEventListener('blur', cancel)
      if (drag.current) cancelAnimationFrame(drag.current.frame)
    }
  }, [send, canvas])
  const points = s.colors.map((item) => {
    const a = axes(s, item.color, item.angle),
      max = radius(s, a.h, a.l)
    return position(a.h, max ? clamp(a.r / max) : 0, 50, s.rotation)
  })
  const base = active(s, s.base),
    axis = position(base.angle, 50, 1, s.rotation)
  function track(e: React.PointerEvent<HTMLDivElement>, end = false) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const event = e.nativeEvent.getCoalescedEvents?.().at(-1) ?? e.nativeEvent
    cancelAnimationFrame(d.frame)
    if (
      !d.newPoint &&
      Math.hypot(event.clientX - d.startX, event.clientY - d.startY) < 1 &&
      !d.frame
    )
      return
    const box = e.currentTarget.getBoundingClientRect()
    const a = active(d.s),
      l = axes(d.s, a.color, a.angle).l
    const point = locate(
      event.clientX - box.left - box.width / 2,
      event.clientY - box.top - box.height / 2,
      box.width / 2,
      d.s.rotation,
      a.angle,
    )
    const h = e.shiftKey ? snap(point.h, d.s.snap) : point.h
    const apply = () =>
      send(
        move(
          d.s,
          a.id,
          { h, r: point.r * radius(d.s, h, l) },
          event.altKey || d.newPoint ? 'independent' : d.s.link,
        ),
      )
    if (end) apply()
    else d.frame = requestAnimationFrame(apply)
  }
  return (
    <div
      className="hm-wheel"
      data-mode={s.mode}
      onPointerDown={(e) => {
        if (e.button || drag.current) return
        const id = (e.target as Element).closest('button')?.dataset.id
        const newPoint = !id && s.rule === 'custom' && s.colors.length < 16
        const start = id ? { ...s, selected: id } : newPoint ? add(s) : s
        e.currentTarget.setPointerCapture(e.pointerId)
        send('begin')
        send(start)
        drag.current = {
          s: start,
          id: e.pointerId,
          frame: 0,
          startX: e.clientX,
          startY: e.clientY,
          newPoint,
        }
        if (!id) {
          drag.current.frame = -1
          track(e)
        }
      }}
      onPointerMove={(e) => track(e)}
      onPointerUp={(e) => {
        if (drag.current?.id === e.pointerId) {
          track(e, true)
          drag.current = null
          send('end')
        }
      }}
      onPointerCancel={(e) => {
        if (drag.current?.id === e.pointerId) {
          cancelAnimationFrame(drag.current.frame)
          drag.current = null
          send('cancel')
        }
      }}
      onLostPointerCapture={(e) => {
        if (drag.current?.id === e.pointerId) {
          cancelAnimationFrame(drag.current.frame)
          drag.current = null
          send('cancel')
        }
      }}
    >
      <canvas ref={canvas} style={{ transform: 'rotate(' + -s.rotation + 'deg)' }} />
      <svg viewBox="-50 -50 100 100" fill="none" stroke="white" strokeWidth=".45">
        <g opacity=".5" strokeWidth=".22">
          <circle r="25" strokeDasharray=".6 .9" />
          <circle r="49.9" />
          {Array.from({ length: 72 }, (_, i) => (
            <line
              key={i}
              x1={i % 6 ? 49 : 46.5}
              x2="50"
              transform={'rotate(' + (i * 5 - s.rotation) + ')'}
            />
          ))}
          <line x1={-axis.x} x2={axis.x} y1={-axis.y} y2={axis.y} strokeDasharray="1 .65" />
        </g>
        <polygon
          points={points.map((p) => p.x + ',' + p.y).join(' ')}
          stroke="#0007"
          strokeWidth="1"
        />
        <polygon points={points.map((p) => p.x + ',' + p.y).join(' ')} />
        {s.colors.map((item, i) => (
          <line key={item.id} x2={points[i]!.x} y2={points[i]!.y} strokeWidth=".25" opacity=".75" />
        ))}
        <circle r=".6" fill="white" />
      </svg>
      {s.colors.map((item, i) => {
        const p = points[i]!,
          ink = output(s, item),
          selected = item.id === s.selected
        return (
          <button
            key={item.id}
            className={'hm-pin' + (item.id === s.base ? ' base' : '')}
            data-id={item.id}
            aria-label={t('Color Handle ', '색상 조절점 ') + (i + 1)}
            aria-pressed={selected}
            style={{
              left: p.x + 50 + '%',
              top: p.y + 50 + '%',
              background: hex(ink),
              color: luminance(ink) > 0.24 ? '#10141d' : 'white',
            }}
            onClick={(e) => {
              if (!e.detail) send({ ...s, selected: item.id })
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || !e.key.startsWith('Arrow')) return
              e.preventDefault()
              const a = axes(s, item.color, item.angle)
              send(
                move(
                  { ...s, selected: item.id },
                  item.id,
                  e.key === 'ArrowUp' || e.key === 'ArrowDown'
                    ? {
                        r:
                          a.r +
                          (e.key === 'ArrowUp' ? 1 : -1) * (s.mode === 'oklch' ? 0.001 : 0.01),
                      }
                    : { h: a.h + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? s.snap : 1) },
                  e.altKey ? 'independent' : s.link,
                ),
              )
            }}
          >
            {i + 1}
            {!!item.locks.length && <LockKeyhole size={13} />}
          </button>
        )
      })}
    </div>
  )
}
