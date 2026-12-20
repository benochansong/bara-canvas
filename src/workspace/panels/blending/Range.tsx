import { useRef, type PointerEvent } from 'react'
import { useText } from '../../../i18n'
import {
  moveStop,
  split,
  full,
  stops,
  type Channel,
  type Side,
  type Range,
} from '../../../engines/blend/settings'
import type { Action } from '../../../core/commands/layers'
export function BlendRange({
  side,
  channel,
  value: r,
  on,
}: {
  side: Side
  channel: Channel
  value: Range
  on: (r: Range, key: Action) => void
}) {
  const t = useText()
  const track = useRef<HTMLDivElement>(null)
  const gesture = useRef<
    { start: number; range: Range; at: number; index: number; alt: boolean } | undefined
  >(undefined)
  const values = stops.map((k) => r[k])
  function start(e: PointerEvent<HTMLButtonElement>, i: number) {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    gesture.current = { start: e.clientX, range: r, at: values[i]!, index: i, alt: e.altKey }
  }
  function drag(e: PointerEvent<HTMLButtonElement>) {
    const g = gesture.current
    if (!g || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const dx = ((e.clientX - g.start) * 255) / track.current!.getBoundingClientRect().width
    const white = g.index > 1
    const joined = white
      ? g.range.whiteInner === g.range.whiteOuter
      : g.range.blackInner === g.range.blackOuter
    const i = g.alt && joined ? (white ? 2 : 0) + Number(dx > 0) : g.index
    on(moveStop(g.range, i, g.at + dx, joined && !g.alt), g.alt ? 'splitBlend' : 'changeBlendRange')
  }
  return (
    <section className="blend-range" data-side={side}>
      <div className="blend-line">
        <label>
          <input
            type="checkbox"
            checked={r.enabled}
            onChange={(e) => on({ ...r, enabled: e.target.checked }, 'changeBlendIf')}
          />
          {t[side]}
        </label>
        <button type="button" onClick={() => on(full(), 'resetRange')}>
          {t.resetRange}
        </button>
      </div>
      <div ref={track} className={'blend-track ' + channel} data-enabled={r.enabled}>
        <div
          className="blend-band"
          style={{ left: r.blackInner / 2.55 + '%', right: (255 - r.whiteInner) / 2.55 + '%' }}
        />
        {stops.map((k, i) => (
          <button
            type="button"
            key={k}
            role="slider"
            aria-label={t[side] + ' · ' + t[k]}
            title={t[k] + ' · ' + r[k]}
            aria-valuenow={r[k]}
            aria-valuemin={values[i - 1] ?? 0}
            aria-valuemax={values[i + 1] ?? 255}
            className={'blend-handle ' + (i % 2 ? 'right' : 'left') + (i > 1 ? ' white' : ' black')}
            style={{ left: r[k] / 2.55 + '%' }}
            onPointerDown={(e) => start(e, i)}
            onPointerMove={drag}
            onLostPointerCapture={() => {
              gesture.current = undefined
            }}
            onDoubleClick={() => on(moveStop(r, i, i < 2 ? 0 : 255, true), 'resetRange')}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 10 : 1
              const v = (
                {
                  ArrowRight: r[k] + step,
                  ArrowUp: r[k] + step,
                  ArrowLeft: r[k] - step,
                  ArrowDown: r[k] - step,
                  Home: 0,
                  End: 255,
                } as Record<string, number>
              )[e.key]
              if (v === undefined) return
              e.preventDefault()
              on(moveStop(r, i, v, !e.altKey && r[k] === values[i ^ 1]), 'changeBlendRange')
            }}
          />
        ))}
      </div>
      <div className="blend-stops">
        {stops.map((k, i) => (
          <label key={k}>
            {t[k]}
            <input
              type="number"
              min={values[i - 1] ?? 0}
              max={values[i + 1] ?? 255}
              value={r[k]}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => {
                if (e.target.value !== '')
                  on(moveStop(r, i, e.target.valueAsNumber), 'changeBlendRange')
              }}
            />
          </label>
        ))}
        {[false, true].map((white, i) => (
          <button key={i} type="button" onClick={() => on(split(r, white), 'splitBlend')}>
            {t[white ? 'white' : 'black']} ·{' '}
            {values[2 * i] === values[2 * i + 1] ? t.splitBlend : t.joinBlend}
          </button>
        ))}
      </div>
    </section>
  )
}
