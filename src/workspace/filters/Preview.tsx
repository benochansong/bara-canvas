import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { Point } from '../../core/types/geometry'
import { clamp } from '../../engines/adjust/curves'
import {
  anchor,
  component,
  path,
  createVector,
  type Vector,
  type Anchor,
} from '../../engines/vector/model'
import { identity, project, inverse } from '../../engines/transform/matrix'
import { brush } from '../../engines/filters/masks'
import { compute } from '../../engines/filters/jobs'
import { empty, type Filter, type Stack } from '../../engines/filters/model'
import { source } from '../../services/filters'
import { useText } from '../../i18n'
import { Choices } from '../adjust/controls'
import { modes } from '../adjust/session'
import type { Sheet } from './state'
import type { MaskUI } from './Mask'
const scopes = ['sfStack', 'sfCurrent', 'ajSession'] as const
export function Preview({
  sheet,
  s,
  f,
  update,
  edit,
  ui,
  settings,
}: {
  sheet: Sheet
  s: Stack
  f?: Filter
  update: (s: Stack) => void
  edit: (f: Filter) => void
  ui: MaskUI
  settings: (v: Partial<MaskUI>) => void
}) {
  const { tab, l } = sheet,
    t = useText()
  const [mode, show] = useState<(typeof modes)[number]>('ajAfter'),
    [scope, compare] = useState<(typeof scopes)[number]>('sfStack')
  const [zoom, setZoom] = useState(0),
    [pan, move] = useState({ x: 0, y: 0 }),
    [cut, divide] = useState(0.5),
    [hold, press] = useState(false)
  const [pending, wait] = useState(0)
  const panel = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    before = useRef<HTMLCanvasElement>(null)
  const [bounds, size] = useState({ w: 500, h: 400 })
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry) size({ w: entry.contentRect.width, h: entry.contentRect.height })
    })
    observer.observe(panel.current!)
    return () => observer.disconnect()
  }, [])
  const z = zoom || Math.min((bounds.w - 28) / l.width, (bounds.h - 28) / l.height)
  const native = zoom >= 1
  const input = useMemo(() => source(tab, l, native ? Infinity : 1024), [tab, l, native])
  const alt = useMemo(
    () =>
      scope === 'ajSession'
        ? (l.filterStack ?? empty())
        : scope === 'sfCurrent'
          ? { ...s, filters: s.filters.filter((a) => a.id !== f?.id) }
          : empty(),
    [scope, l, s, f?.id],
  )
  const compareOn = mode !== 'ajAfter' || hold
  useEffect(() => {
    const ctrl = new AbortController()
    const paint = async (stack: Stack, target: HTMLCanvasElement, notify?: boolean) => {
      const { image, scale } = input
      const bytes =
        stack.filters.length && stack.enabled
          ? await compute(
              tab.doc.id,
              l.id,
              tab.session,
              stack,
              new ImageData(image.data.slice(), image.width),
              scale,
              ctrl.signal,
              (v) => {
                if (notify && !ctrl.signal.aborted) wait(v * 0.98)
              },
            )
          : image.data
      if (ctrl.signal.aborted) return
      target.width = image.width
      target.height = image.height
      const g = target.getContext('2d')!
      const next = g.createImageData(image.width, image.height)
      next.data.set(bytes)
      g.putImageData(next, 0, 0)
    }
    const timer = setTimeout(async () => {
      try {
        wait(0.01)
        if (compareOn) await paint(alt, before.current!)
        await paint(s, canvas.current!, true)
        if (!ctrl.signal.aborted) wait(0)
      } catch {
        if (!ctrl.signal.aborted) wait(-1)
      }
    }, 65)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [input, alt, s, compareOn, tab, l])
  type Event = PointerEvent<HTMLDivElement>
  const drag = useRef<((point: Point, e: Event) => void) | undefined>(undefined)
  const xy = (e: Event) => {
    const box = canvas.current!.getBoundingClientRect()
    return {
      x: clamp((e.clientX - box.left) / z, 0, l.width),
      y: clamp((e.clientY - box.top) / z, 0, l.height),
    }
  }
  const vector = (v: Vector) => update({ ...s, vector: { ...v, revision: v.revision + 1 } })
  function start(e: Event) {
    const a = xy(e),
      px = e.clientX,
      py = e.clientY
    const target = e.target as HTMLElement
    e.currentTarget.setPointerCapture(e.pointerId)
    if (target.closest('.sf-cut')) {
      drag.current = (p) => divide(mode === 'ajHorizontal' ? p.y / l.height : p.x / l.width)
    } else if (ui.tool === 'sfDirection' && f) {
      const v = f.parameters
      if (v.type === 'motionBlur')
        drag.current = (b) =>
          edit({
            ...f,
            parameters: {
              ...v,
              distance: Math.min(2000, Math.round(Math.hypot(b.y - a.y, b.x - a.x))),
              angle: Math.round((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI),
            },
          })
      if (v.type === 'radialBlur')
        drag.current = (b) =>
          edit({
            ...f,
            parameters: {
              ...v,
              centerX: +((100 * b.x) / l.width).toFixed(1),
              centerY: +((100 * b.y) / l.height).toFixed(1),
            },
          })
    } else if (ui.tool === 'sfPaint' || ui.tool === 'sfGradient') {
      const stack = ui.scope === 'stack',
        gradient = ui.tool === 'sfGradient'
      let mask = stack ? s.mask : f?.mask,
        prev = a
      drag.current = (b) => {
        mask = brush(l, mask, gradient ? a : prev, b, ui.radius, ui.value, gradient)
        if (stack) update({ ...s, mask })
        else if (f) edit({ ...f, mask })
        prev = b
      }
    } else if (ui.tool === 'sfVector') {
      const v = s.vector ?? {
        ...createVector(l, path('Filter')),
        transform: identity,
        initial: identity,
      }
      const back = inverse(v.transform),
        p = project(back, a),
        handle = target.dataset.handle
      let id = target.dataset.anchor,
        parts = v.path.parts
      if (!id) {
        const next = anchor(p),
          last = parts.at(-1)
        id = next.id
        parts =
          last && !last.closed
            ? [...parts.slice(0, -1), { ...last, anchors: [...last.anchors, next] }]
            : [...parts, component([next])]
      }
      const adding = !target.dataset.anchor
      drag.current = (b) => {
        const q = project(back, b)
        function anchorAt(n: Anchor) {
          if (n.id !== id) return n
          if (handle === 'in' || handle === 'out') return { ...n, [handle]: q }
          if (adding)
            return Math.hypot(q.x - p.x, q.y - p.y) * z < 2
              ? n
              : { ...n, out: q, in: { x: 2 * n.x - q.x, y: 2 * n.y - q.y } }
          const shift = (r: Point | null) => r && { x: r.x + q.x - n.x, y: r.y + q.y - n.y }
          return { ...n, ...q, in: shift(n.in), out: shift(n.out) }
        }
        vector({
          ...v,
          path: {
            ...v.path,
            revision: v.path.revision + 1,
            parts: parts.map((part) => ({ ...part, anchors: part.anchors.map(anchorAt) })),
          },
        })
      }
    } else drag.current = (_, e) => move({ x: pan.x + e.clientX - px, y: pan.y + e.clientY - py })
    drag.current?.(a, e)
  }
  const split = !hold && (mode === 'ajVertical' || mode === 'ajHorizontal')
  const zoomTo = (next: number) => {
    setZoom(next ? clamp(next, 0.01, 16) : 0)
    if (!next) move({ x: 0, y: 0 })
  }
  const v = s.vector,
    to = (q: Point) => project(v!.transform, q)
  const coords = (q: Point) => to(q).x + ' ' + to(q).y
  const directed = f?.parameters.type === 'motionBlur' || f?.parameters.type === 'radialBlur'
  return (
    <main className="sf-main">
      <div className="sf-tools">
        <button onClick={() => zoomTo(z / 1.5)}>−</button>
        <span>{+(100 * z).toFixed(1)}%</span>
        <button onClick={() => zoomTo(z * 1.5)}>+</button>
        <button onClick={() => zoomTo(1)}>100%</button>
        <button onClick={() => zoomTo(0)}>{t.sfFit}</button>
        <button aria-pressed={ui.tool === 'sfHand'} onClick={() => settings({ tool: 'sfHand' })}>
          {t.sfHand}
        </button>
        {directed && (
          <button
            aria-pressed={ui.tool === 'sfDirection'}
            onClick={() => settings({ tool: 'sfDirection' })}
          >
            {t.sfDirection}
          </button>
        )}
      </div>
      <div
        className="sf-screen"
        ref={panel}
        style={{ cursor: ui.tool === 'sfHand' ? 'grab' : 'crosshair' }}
        onWheel={(e) => zoomTo(z * (e.deltaY < 0 ? 1.2 : 1 / 1.2))}
        onPointerDown={start}
        onPointerMove={(e) => drag.current?.(xy(e), e)}
        onLostPointerCapture={() => (drag.current = undefined)}
      >
        <div
          className="sf-paper"
          style={{
            width: l.width * z,
            height: l.height * z,
            transform: 'translate(' + pan.x + 'px,' + pan.y + 'px)',
          }}
        >
          <canvas
            ref={canvas}
            style={{
              visibility: hold || mode === 'ajBefore' ? 'hidden' : 'visible',
              clipPath: split
                ? mode === 'ajVertical'
                  ? 'inset(0 0 0 ' + 100 * cut + '%)'
                  : 'inset(' + 100 * cut + '% 0 0 0)'
                : undefined,
            }}
          />
          <canvas
            ref={before}
            style={{
              visibility: compareOn ? 'visible' : 'hidden',
              clipPath: split
                ? mode === 'ajVertical'
                  ? 'inset(0 ' + 100 * (1 - cut) + '% 0 0)'
                  : 'inset(0 0 ' + 100 * (1 - cut) + '% 0)'
                : undefined,
            }}
          />
          {split && (
            <div
              className={'sf-cut ' + (mode === 'ajVertical' ? 'aj-v' : 'aj-h')}
              style={mode === 'ajVertical' ? { left: cut * 100 + '%' } : { top: cut * 100 + '%' }}
            />
          )}
          {ui.tool === 'sfDirection' && f?.parameters.type === 'radialBlur' && (
            <b
              className="sf-center"
              style={{ left: f.parameters.centerX + '%', top: f.parameters.centerY + '%' }}
            >
              ⊕
            </b>
          )}
          {ui.tool === 'sfVector' && v && (
            <svg viewBox={'0 0 ' + l.width + ' ' + l.height}>
              {v.path.parts.map((part) => (
                <g key={part.id}>
                  <path
                    fill="none"
                    stroke="#54dfff"
                    strokeWidth={1.5 / z}
                    d={part.anchors
                      .map((n, i, arr) => {
                        const next = arr[(i + 1) % arr.length]!
                        return (
                          (i ? '' : 'M' + coords(n)) +
                          (i === arr.length - 1 && !part.closed
                            ? ''
                            : 'C' +
                              coords(n.out ?? n) +
                              ' ' +
                              coords(next.in ?? next) +
                              ' ' +
                              coords(next))
                        )
                      })
                      .join(' ')}
                  />
                  {part.anchors.map((n) => (
                    <g key={n.id}>
                      {(['in', 'out'] as const).map(
                        (k) =>
                          n[k] && (
                            <g key={k}>
                              <path
                                d={'M' + coords(n) + ' L' + coords(n[k])}
                                stroke="white"
                                strokeWidth={1 / z}
                              />
                              <circle
                                data-anchor={n.id}
                                data-handle={k}
                                cx={to(n[k]).x}
                                cy={to(n[k]).y}
                                r={4 / z}
                                fill="#ffb457"
                              />
                            </g>
                          ),
                      )}
                      <circle
                        data-anchor={n.id}
                        cx={to(n).x}
                        cy={to(n).y}
                        r={4.5 / z}
                        fill="#25ddff"
                        stroke="black"
                        strokeWidth={1 / z}
                      />
                    </g>
                  ))}
                </g>
              ))}
            </svg>
          )}
        </div>
      </div>
      <div className="sf-status">
        {input.scale === 1 ? t.sfFull : t.sfPreview} · {input.image.width} × {input.image.height}{' '}
        {pending > 0 ? <progress value={pending} max={1} /> : pending < 0 ? t.sfError : null}
      </div>
      <div className="sf-row">
        <Choices label="ajView" items={modes} value={mode} on={show} />
        <Choices label="ajScope" items={scopes} value={scope} on={compare} />
        <button
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            press(true)
          }}
          onLostPointerCapture={() => press(false)}
        >
          {t.ajHold}
        </button>
      </div>
    </main>
  )
}
