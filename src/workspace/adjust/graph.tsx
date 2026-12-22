import { useRef, useState, type PointerEvent } from 'react'
import { clamp, interpolate, removePoint, sCurve, setPoint } from '../../engines/adjust/curves'
import type { Point } from '../../engines/adjust/model'
import { useText } from '../../i18n'
import { cancel, useAdjust } from './session'
import { Slider, Pickers } from './controls'
import type { Histogram } from '../../engines/adjust/histogram'

const colors = ['#ff716d', '#61ecac', '#65abff', '#c8ceda', '#a3adca']
export function Plot({ h, channel }: { h?: Histogram; channel: number }) {
  if (!h) return null
  const lines = channel === 5 ? [0, 1, 2] : [channel],
    height = Math.max(1, ...lines.map((i) => Math.max(...h.bins[i]!)))
  return (
    <g opacity=".7">
      {lines.map((i) => (
        <path
          key={i}
          fill={colors[i]}
          style={{ mixBlendMode: 'screen' }}
          d={
            'M0 256' +
            Array.from(
              h.bins[i]!,
              (n, j) => 'L' + j + ' ' + (256 - 252 * Math.sqrt(n / height)),
            ).join('') +
            'L256 256Z'
          }
        />
      ))}
    </g>
  )
}
export function Graph({
  points,
  h,
  update,
  finish,
}: {
  points: Point[]
  h?: Histogram
  update: (v: Point[], commit?: boolean) => void
  finish: () => void
}) {
  const t = useText(),
    line = interpolate(points),
    channel = useAdjust((s) => s.channel),
    [index, focus] = useState(0)
  const i = Math.min(index, points.length - 1),
    point = points[i]!,
    inner = i > 0 && i < points.length - 1
  const drag = useRef<number | undefined>(undefined)
  const coords = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return {
      x: clamp(Math.round(((e.clientX - r.left) * 255) / r.width)),
      y: clamp(Math.round(255 - ((e.clientY - r.top) * 255) / r.height)),
    }
  }
  const del = (j: number) => {
    update(removePoint(points, j), true)
    focus(0)
  }
  return (
    <>
      <svg
        className="aj-graph"
        viewBox="0 0 255 255"
        aria-label={t.ajcurves}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault()
            e.stopPropagation()
            del(i)
          }
          if (e.key === 'Escape') drag.current = undefined
        }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          const { x, y } = coords(e),
            hit = points.findIndex((p) => Math.hypot(p.x - x, p.y - y) < 9)
          if (e.button === 2) {
            if (hit >= 0) del(hit)
            return
          }
          if (e.button !== 0) return
          let j = hit
          if (j < 0) {
            const next = setPoint(points, -1, x, y)
            if (next === points) return
            update(next)
            j = next.findIndex((p) => Math.abs(p.x - x) < 1)
          }
          if (j < 0) return
          focus(j)
          drag.current = j
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (drag.current === undefined || !e.currentTarget.hasPointerCapture(e.pointerId)) return
          const p = coords(e)
          update(setPoint(points, drag.current, p.x, p.y))
        }}
        onPointerUp={() => {
          drag.current = undefined
          finish()
        }}
        onPointerCancel={() => {
          drag.current = undefined
          cancel()
        }}
      >
        <g opacity=".48">
          <Plot h={h} channel={channel ? channel - 1 : 4} />
        </g>
        <path
          fill="none"
          stroke="#3d4650"
          d="M0 255L255 0M64 0V255M128 0V255M192 0V255M0 64H255M0 128H255M0 192H255"
        />
        <polyline
          fill="none"
          strokeWidth="2"
          stroke={channel ? colors[channel - 1] : '#71d8ff'}
          points={Array.from({ length: 256 }, (_, x) => x + ',' + (255 - line(x))).join(' ')}
        />
        {points.map((p, j) => (
          <circle
            key={j}
            cx={p.x}
            cy={255 - p.y}
            r={j === i ? 5 : 3.6}
            stroke="#101620"
            fill={j === i ? '#4ee5ff' : '#fbfbff'}
          />
        ))}
      </svg>
      <div className="aj-strip" />
      <Slider
        label={t.ajIn}
        v={point.x}
        min={inner ? points[i - 1]!.x + 1 : point.x}
        max={inner ? points[i + 1]!.x - 1 : point.x}
        change={(x) => update(setPoint(points, i, x, point.y))}
        finish={finish}
      />
      <Slider
        label={t.ajOut}
        v={point.y}
        min={0}
        max={255}
        change={(y) => update(setPoint(points, i, point.x, y))}
        finish={finish}
      />
      <div className="aj-grid">
        <button onClick={() => update(sCurve(), true)}>{t.ajS}</button>
        <button onClick={() => update(sCurve(-1), true)}>{t.ajInverse}</button>
        <button disabled={!inner} onClick={() => del(i)}>
          {t.ajRemove}
        </button>
      </div>
      <Pickers list={['ajTarget']} />
    </>
  )
}
