import { useRef, type PointerEvent } from 'react'
import { Frame, Blend } from 'lucide-react'
import { useText } from '../../i18n'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { geometry, setOrigin, transformMask } from '../../engines/masks/geometry'
import type { Session } from '../../engines/masks/studio'
import {
  pt,
  reference,
  handles,
  manipulate,
  angle,
  length,
  add,
  sub,
  translate,
  around,
  rotate,
  project,
} from '../../engines/transform/matrix'
import { screenPoint, documentPoint } from '../../engines/render/coordinates'
import { changeDraft, displayDraft, canTransform, startDraft } from '../../services/maskEditor'
import { accessMask } from '../../services/masks'
import type { Point } from '../../core/types/geometry'
import { Compare } from './Compare'
import { snapDelta } from './snap'

export function MaskTools({ tab }: { tab: Tab }) {
  const t = useText(),
    a = accessMask(tab)
  if (!a.edit || !a.m?.pixels) return null
  return (
    <div className="mx-launch">
      <button
        title={t.mxTransform}
        disabled={!canTransform(tab)}
        onClick={() => startDraft(tab, 'mxTransform')}
      >
        <Frame size={16} />
      </button>
      <button title={t.mxGradient} onClick={() => startDraft(tab, 'mxGradient')}>
        <Blend size={16} />
      </button>
    </div>
  )
}

type Gesture = { id: number; start: Point; s: Session; part: string }
export function Handles({ tab, s }: { tab: Tab; s: Session }) {
  const area = useWorkspace((w) => w.area),
    drag = useRef<Gesture>(null)
  const screen = (p: Point) => screenPoint(p, tab.doc, area, tab.view)
  const local = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return pt(e.clientX - r.left, e.clientY - r.top)
  }
  const point = (e: PointerEvent<SVGSVGElement>) => documentPoint(local(e), tab.doc, area, tab.view)
  const transform = s.kind === 'mxTransform',
    gradient = s.kind === 'mxGradient'
  const g = geometry(s.l, s.mask),
    p = screen(g.pivot),
    top = screen(reference(g.q, 1)),
    dir = sub(top, screen(reference(g.q)))
  const rot = add(top, pt((28 * dir.x) / (length(dir) || 1), (28 * dir.y) / (length(dir) || 1)))
  const a = screen(s.gradient.start),
    b = screen(s.gradient.end),
    t = s.gradient.middle / 100
  const v = s.compare === 'mxVertical',
    line = ((v ? area.width : area.height) * s.split) / 100
  function move(e: PointerEvent<SVGSVGElement>) {
    const op = drag.current
    if (!op || op.id !== e.pointerId) return
    const { start, s: d, part } = op
    if (part === 'split') {
      displayDraft({
        split: Math.min(
          99,
          Math.max(1, 100 * (v ? local(e).x / area.width : local(e).y / area.height)),
        ),
      })
      return
    }
    const to = point(e)
    try {
      if (gradient) {
        const gr = { ...d.gradient }
        if (part === 'mid') {
          const u = sub(gr.end, gr.start),
            r = sub(to, gr.start)
          gr.middle = Math.min(99, Math.max(1, (100 * (u.x * r.x + u.y * r.y)) / length(u) ** 2))
        } else {
          if (part === 'new') gr.start = start
          const first = part === 'start',
            fixed = first ? gr.end : gr.start,
            delta = sub(to, fixed)
          if (length(delta) < 0.01) return
          const snap = 15 * Math.round(angle(delta) / 15)
          gr[first ? 'start' : 'end'] = e.shiftKey
            ? add(fixed, project(rotate(snap), pt(length(delta), 0)))
            : to
        }
        changeDraft({ gradient: gr })
      } else if (transform) {
        const { q, pivot } = geometry(d.l, d.mask)
        if (part === 'pivot') {
          changeDraft({ mask: setOrigin(d.l, d.mask, to), action: 'mxTransform' })
          return
        }
        if (part === 'rotate') {
          const angleChange = angle(sub(to, pivot)) - angle(sub(start, pivot))
          const r = e.shiftKey ? Math.round(angleChange / 15) * 15 : angleChange
          changeDraft({
            mask: transformMask(d.l, d.mask, around(pivot, rotate(r))),
            action: 'mxRotate',
          })
          return
        }
        if (part === 'move') {
          const delta = sub(to, start),
            u = e.ctrlKey || e.metaKey ? delta : snapDelta(tab, q, delta)
          changeDraft({ mask: transformMask(d.l, d.mask, translate(u.x, u.y)), action: 'lmMove' })
        } else {
          const n = Number(part),
            at = add(reference(q, n), sub(to, start))
          const delta = manipulate(q, n, at, e.altKey ? 'skew' : 'scale', d.lock || e.shiftKey)
          changeDraft({ mask: transformMask(d.l, d.mask, delta), action: 'mxTransform' })
        }
      }
    } catch {
      /* Ignore a singular frame while crossing an opposite handle. */
    }
  }
  function lost() {
    const prev = drag.current
    drag.current = null
    if (prev && prev.part !== 'split')
      changeDraft({ mask: prev.s.mask, gradient: prev.s.gradient, action: prev.s.action })
  }
  return (
    <>
      <Compare tab={tab} s={s} />
      <svg
        className="mx-handles"
        style={{ cursor: gradient ? 'crosshair' : transform ? 'move' : 'default' }}
        onWheel={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          useWorkspace
            .getState()
            .zoom(
              tab.view.zoom * Math.exp(-Math.max(-400, Math.min(400, e.deltaY)) * 0.002),
              pt(e.clientX - r.left, e.clientY - r.top),
            )
        }}
        onPointerDown={(e) => {
          if (e.button || drag.current) return
          const part = (e.target as SVGElement).dataset.part ?? (transform ? 'move' : 'new')
          if (part !== 'split' && !gradient && !transform) return
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { start: point(e), id: e.pointerId, s, part }
        }}
        onPointerMove={move}
        onPointerUp={(e) => {
          if (drag.current?.id === e.pointerId) drag.current = null
        }}
        onPointerCancel={lost}
        onLostPointerCapture={lost}
      >
        {transform && (
          <>
            <polygon
              points={g.q
                .map(screen)
                .map((k) => k.x + ',' + k.y)
                .join(' ')}
              fill="transparent"
            />
            <line x1={top.x} y1={top.y} x2={rot.x} y2={rot.y} />
            <circle data-part="rotate" cx={rot.x} cy={rot.y} r="5" style={{ cursor: 'grab' }} />
            {handles.map((n, i) => {
              const c = screen(reference(g.q, n))
              return (
                <rect
                  key={n}
                  data-part={n}
                  x={c.x - 4}
                  y={c.y - 4}
                  width="8"
                  height="8"
                  style={{ cursor: ['nwse', 'ns', 'nesw', 'ew'][i % 4] + '-resize' }}
                />
              )
            })}
            <circle data-part="pivot" cx={p.x} cy={p.y} r="5" className="mx-pivot" />
          </>
        )}
        {gradient && (
          <>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
            <circle data-part="start" cx={a.x} cy={a.y} r="7" style={{ fill: 'black' }} />
            <circle data-part="end" cx={b.x} cy={b.y} r="7" />
            <circle
              className="mx-pivot"
              data-part="mid"
              cx={a.x * (1 - t) + b.x * t}
              cy={a.y * (1 - t) + b.y * t}
              r="5"
            />
          </>
        )}
        {!s.hold && (v || s.compare === 'mxHorizontal') && (
          <>
            <line
              x1={v ? line : 0}
              x2={v ? line : area.width}
              y1={v ? 0 : line}
              y2={v ? area.height : line}
              style={{ stroke: 'white' }}
            />
            <rect
              data-part="split"
              x={v ? line - 6 : 0}
              y={v ? 0 : line - 6}
              width={v ? 12 : area.width}
              height={v ? area.height : 12}
              style={{ cursor: v ? 'ew-resize' : 'ns-resize', stroke: 'none', fill: 'transparent' }}
            />
          </>
        )}
      </svg>
    </>
  )
}
