import { memo, useEffect, useRef, useState, type PointerEvent as PE } from 'react'
import type { Edit } from './edit'
import { type Definition, type Stop, handles } from '../../core/chroma/gradient/model'
import { handle, edge, at } from '../../core/chroma/gradient/mesh'
import { matrix } from '../../core/chroma/gradient/geometry'
import { renderer } from '../../core/chroma/gradient/render'
import { image } from '../../core/chroma/gradient/worker'
import { project, inverse, add, sub, pt } from '../../engines/transform/matrix'
import { hex } from '../../core/chroma/text'
import { clamp } from '../../core/chroma/math'
import { mapPixel, sampler } from '../../core/chroma/gradient/curve'
import type { Point, Size } from '../../core/types/geometry'
import { useT } from '../chroma/controls'
import { styled, type Setup } from '../../services/gradients'
import { sample } from '../../engines/magnetic/source'
import { initial } from '../../engines/magnetic/settings'
import type { Tab } from '../../stores/workspace'
type Drag = (p: Point, e: PE) => void
const scale = (p: Point, s: Size) => pt(p.x * s.width, p.y * s.height)
const norm = (p: Point, s: Size) => pt(p.x / s.width, p.y / s.height)
export function Canvas({
  e,
  tab,
  setup,
  notice,
  source,
  open,
}: {
  e: Edit
  tab: Tab
  setup: Setup
  notice: (s: string) => void
  source: ImageData
  open: () => void
}) {
  const { g } = e,
    t = useT(),
    [zoom, set] = useState(1),
    [handlesOn, toggle] = useState(true),
    [photo, original] = useState(false)
  const el = useRef<HTMLCanvasElement>(null),
    svg = useRef<SVGSVGElement>(null),
    drag = useRef<Drag | null>(null)
  const size = { width: source.width, height: source.height },
    w = size.width,
    h = size.height,
    m = matrix(g, size),
    inv = inverse(m)
  const [moving, motion] = useState(false)
  const [radius, resize] = useState(5)
  useEffect(() => {
    const node = svg.current!
    const ro = new ResizeObserver(() => {
      resize(Math.min(24, (5 * w) / Math.max(1, node.getBoundingClientRect().width)))
    })
    ro.observe(node)
    return () => ro.disconnect()
  }, [w, zoom])
  const display = (p: Point) => project(m, scale(p, size))
  useEffect(() => {
    const c = el.current!,
      ctx = c.getContext('2d', { willReadFrequently: true })!,
      control = new AbortController()
    c.setAttribute('aria-busy', 'true')
    const id = requestAnimationFrame(() => {
      try {
        let waiting = false
        try {
          if (photo) {
            ctx.putImageData(source, 0, 0)
            return
          }
          if (
            setup.target === 'Map' &&
            tab.doc.layers.find((l) => l.id === tab.doc.activeLayerId)?.type !== 'adjustment'
          ) {
            const m = mapPixel(g),
              out = Uint8ClampedArray.from(source.data)
            for (let i = 0; i < out.length; i += 4) {
              const c = m([out[i]! / 255, out[i + 1]! / 255, out[i + 2]! / 255])
              for (let k = 0; k < 3; k++)
                out[i + k] = out[i + k]! * (1 - setup.opacity) + 255 * c[k]! * setup.opacity
            }
            ctx.putImageData(new ImageData(out, w, h), 0, 0)
            return
          }
          if (
            ['Overlay', 'Stroke', 'Map'].includes(setup.target) &&
            !(
              setup.target === 'Map' &&
              tab.doc.layers.find((l) => l.id === tab.doc.activeLayerId)?.type !== 'adjustment'
            )
          ) {
            const data = sample(
              styled(tab, g, setup),
              { ...initial, effects: true, source: 'mgAll' },
              { x: 0, y: 0, width: w, height: h },
              Math.max(tab.doc.width / w, tab.doc.height / h),
            )
            ctx.putImageData(new ImageData(Uint8ClampedArray.from(data.data), w, h), 0, 0)
            return
          }
          if (moving) {
            const scale = Math.max(
              1,
              Math.max(w, h) / (g.type === 'Freeform' ? 96 : g.type === 'Mesh' ? 132 : 224),
            )
            const width = Math.max(1, Math.round(w / scale)),
              height = Math.max(1, Math.round(h / scale))
            const draft = new OffscreenCanvas(width, height)
            const data = renderer(g, { width, height }, false)(0, height)
            draft.getContext('2d')!.putImageData(new ImageData(data, width, height), 0, 0)
            ctx.clearRect(0, 0, w, h)
            ctx.globalAlpha = setup.opacity
            ctx.drawImage(draft, 0, 0, w, h)
            ctx.globalAlpha = 1
            c.dataset.draft = String(Number(c.dataset.draft ?? 0) + 1)
          } else if (g.type === 'Freeform' || g.type === 'Mesh' || g.type === 'Noise') {
            waiting = true
            void image(g, { width: w, height: h }, control.signal, false)
              .then((canvas) => {
                if (!control.signal.aborted) {
                  ctx.clearRect(0, 0, w, h)
                  ctx.globalAlpha = setup.opacity
                  ctx.drawImage(canvas, 0, 0)
                  ctx.globalAlpha = 1
                }
                canvas.width = 0
                if (!control.signal.aborted) c.setAttribute('aria-busy', 'false')
              })
              .catch((err) => {
                if (!control.signal.aborted) {
                  c.setAttribute('aria-busy', 'false')
                  notice(err.message)
                }
              })
          } else {
            const data = renderer(g, { width: w, height: h }, false)(0, h)
            for (let j = 3; j < data.length; j += 4) data[j] = data[j]! * setup.opacity
            ctx.putImageData(new ImageData(data, w, h), 0, 0)
          }
        } finally {
          if (!waiting && !moving) c.setAttribute('aria-busy', 'false')
        }
      } catch (err) {
        notice(String(err))
      }
    })
    return () => {
      cancelAnimationFrame(id)
      control.abort()
    }
  }, [g, w, h, setup, photo, source, notice, tab, moving])
  function pos(ev: PE) {
    const b = svg.current!.getBoundingClientRect()
    return norm(
      project(
        inv,
        pt(((ev.clientX - b.left) * w) / b.width, ((ev.clientY - b.top) * h) / b.height),
      ),
      size,
    )
  }
  function start(ev: PE, fn: Drag) {
    ev.stopPropagation()
    motion(true)
    svg.current!.setPointerCapture(ev.pointerId)
    e.begin()
    drag.current = fn
  }
  function direction(a: Point, p: Point, shift: boolean) {
    if (!shift) return p
    const delta = scale(sub(p, a), size),
      angle = (Math.round((Math.atan2(delta.y, delta.x) * 12) / Math.PI) * Math.PI) / 12,
      len = Math.hypot(delta.x, delta.y)
    return add(a, norm(pt(Math.cos(angle) * len, Math.sin(angle) * len), size))
  }
  function move(ev: PE, id: string) {
    const before = pos(ev),
      old = e.current.current
    const keys = e.pick(id, ev.ctrlKey || ev.metaKey)
    start(ev, () => {})
    const copy = ev.altKey && g.type === 'Freeform' ? e.duplicate(id) : undefined
    const base = copy ? e.current.current : old
    drag.current = (p) => {
      const delta = sub(p, before)
      function shift<T extends Point & { id: string; locked: boolean }>(v: T) {
        if (v.locked || !(copy ? [copy] : keys).includes(v.id)) return v
        return { ...v, ...add(v, delta) }
      }
      if (g.type === 'Mesh') e.edit({ mesh: { ...base.mesh, nodes: base.mesh.nodes.map(shift) } })
      else
        e.edit({
          free: base.free.map((v) => {
            const changed = shift(v)
            if (changed !== v && v.path)
              changed.path = {
                ...v.path,
                end: add(v.path.end, delta),
                c1: add(v.path.c1, delta),
                c2: add(v.path.c2, delta),
              }
            return changed
          }),
        })
    }
  }
  function dot(
    p: Point,
    name: string,
    down: (ev: PE) => void,
    fill = '#58e1ff',
    on = false,
    locked = false,
  ) {
    const v = display(p)
    return (
      <circle
        key={name}
        cx={v.x}
        cy={v.y}
        r={radius * (on ? 1.5 : 1)}
        stroke={locked ? '#ffab58' : on ? '#64f2ff' : '#f5f8ff'}
        fill={fill}
        strokeWidth={on ? 3 : 1.5}
        vectorEffect="non-scaling-stroke"
        data-handle={name}
        onPointerDown={(ev) => {
          if (ev.detail === 2 && on && name !== 'Focal') {
            ev.stopPropagation()
            open()
          } else down(ev)
        }}
        onDoubleClick={() => {
          if (on && name !== 'Focal') open()
        }}
      >
        <title>{name}</title>
      </circle>
    )
  }
  function segment(a: Point, b: Point, key: string) {
    const p = display(a),
      q = display(b)
    return (
      <line
        key={key}
        x1={p.x}
        y1={p.y}
        x2={q.x}
        y2={q.y}
        stroke="#fff"
        vectorEffect="non-scaling-stroke"
        pointerEvents="none"
      />
    )
  }
  const curve = (points: Point[], close = false) =>
    'M ' +
    points
      .map((p) => {
        const { x, y } = display(p)
        return x + ' ' + y
      })
      .join(' ')
      .replace(/^(\S+ \S+) /, points.length === 4 ? '$1 C ' : '$1 L ') +
    (close ? ' Z' : '')
  const line = sub(g.end, g.start)
  function focus(ev: PE) {
    start(ev, (q) => {
      const a = scale(sub(q, g.start), size),
        d = scale(line, size),
        den = d.x * d.x + d.y * d.y
      if (!den) return
      const x = (a.x * d.x + a.y * d.y) / den,
        y = (a.y * d.x - a.x * d.y) / (den * g.aspect),
        k = Math.max(1, Math.hypot(x, y) / 0.9999)
      e.edit({ focal: pt(x / k, y / k) })
    })
  }
  const normal = pt((-line.y * h) / w, (line.x * w) / h)
  const focal = add(
    g.start,
    pt(
      line.x * g.focal.x + normal.x * g.aspect * g.focal.y,
      line.y * g.focal.x + normal.y * g.aspect * g.focal.y,
    ),
  )
  return (
    <>
      <div className="gd-row">
        <strong>{tab.doc.name}</strong>
        <button onClick={() => original(!photo)} aria-pressed={photo}>
          {t('Source', '원본')}
        </button>
        <button aria-pressed={handlesOn} onClick={() => toggle(!handlesOn)}>
          {t('Handles', '핸들')}
        </button>
        <button onClick={() => set(Math.max(0.5, zoom - 0.25))}>−</button>
        <button onClick={() => set(1)}>{Math.round(zoom * 100)}%</button>
        <button onClick={() => set(Math.min(4, zoom + 0.25))}>+</button>
      </div>
      <div className="gd-bed">
        <div
          className="gd-paper"
          style={{ width: Math.min(100, (w / h) * 54) * zoom + '%', aspectRatio: w + '/' + h }}
        >
          <canvas ref={el} width={w} height={h} />
          <svg
            ref={svg}
            viewBox={'0 0 ' + w + ' ' + h}
            aria-label="Gradient canvas"
            onPointerDown={(ev) => {
              const a = pos(ev)
              if (g.type === 'Mesh') return
              if (g.type === 'Freeform') {
                e.addField(a, ev.shiftKey)
                return
              }
              start(ev, (p, k) => e.edit({ start: a, end: direction(a, p, k.shiftKey) }))
            }}
            onPointerMove={(ev) => drag.current?.(pos(ev), ev)}
            onPointerUp={() => {
              drag.current = null
              motion(false)
              e.end()
            }}
            onPointerCancel={() => {
              drag.current = null
              motion(false)
              e.end(true)
            }}
          >
            {handlesOn &&
              (g.type === 'Mesh' ? (
                <>
                  {g.mesh.nodes.flatMap((v, i) =>
                    [false, true].map((vertical) => {
                      const x = i % g.mesh.cols,
                        y = Math.floor(i / g.mesh.cols),
                        next = vertical ? y + 1 < g.mesh.rows : x + 1 < g.mesh.cols
                      if (!next) return null
                      return (
                        <path
                          key={i + '-' + vertical}
                          d={curve(
                            edge(
                              v,
                              at(g.mesh, x + Number(!vertical), y + Number(vertical)),
                              vertical,
                            ),
                          )}
                        />
                      )
                    }),
                  )}
                  {g.mesh.nodes.map((n, i) =>
                    dot(
                      n,
                      'Node ' + i,
                      (ev) => move(ev, n.id),
                      hex(n.color),
                      e.selected(n),
                      n.locked,
                    ),
                  )}
                  {e.node &&
                    handles.map((k) => {
                      const n = e.node!,
                        q = add(n, n[k])
                      return (
                        <g key={k}>
                          {segment(n, q, k)}
                          {dot(
                            q,
                            k,
                            (ev) =>
                              start(ev, (p) =>
                                e.edit({
                                  mesh: {
                                    ...g.mesh,
                                    nodes: g.mesh.nodes.map((v) =>
                                      v === n ? handle(n, k, sub(p, n)) : v,
                                    ),
                                  },
                                }),
                              ),
                            '#f6adff',
                          )}
                        </g>
                      )
                    })}
                </>
              ) : g.type === 'Freeform' ? (
                g.free.map((p, i) => (
                  <g key={p.id}>
                    {p.path && (
                      <path
                        d={curve(
                          p.path.straight ? [p, p.path.end] : [p, p.path.c1, p.path.c2, p.path.end],
                          p.path.closed,
                        )}
                      />
                    )}
                    {e.selected(p) && (
                      <>
                        <ellipse
                          cx={display(p).x}
                          cy={display(p).y}
                          rx={p.radius * w}
                          ry={p.radius * h}
                        />
                        {dot(add(p, pt(p.radius, 0)), 'Radius', (ev) =>
                          start(ev, (q) =>
                            e.edit({
                              free: g.free.map((v) =>
                                v === p && !v.locked
                                  ? { ...p, radius: Math.max(0.001, Math.abs(q.x - p.x)) }
                                  : v,
                              ),
                            }),
                          ),
                        )}
                        {p.path &&
                          (['c1', 'c2', 'end'] as const).map((k) =>
                            dot(
                              p.path![k],
                              k,
                              (ev) =>
                                start(ev, (q) =>
                                  e.edit({
                                    free: g.free.map((v) =>
                                      v === p && !v.locked
                                        ? { ...p, path: { ...p.path!, [k]: q } }
                                        : v,
                                    ),
                                  }),
                                ),
                              '#ffc3fb',
                            ),
                          )}
                      </>
                    )}
                    {dot(
                      p,
                      'Point ' + i,
                      (ev) => move(ev, p.id),
                      hex(p.color),
                      e.selected(p),
                      p.locked,
                    )}
                  </g>
                ))
              ) : (
                <>
                  {segment(g.start, g.end, 'axis')}
                  {['Radial', 'Elliptical'].includes(g.type) && (
                    <>
                      {dot(
                        add(g.start, pt(normal.x * g.aspect * 0.5, normal.y * g.aspect * 0.5)),
                        'Aspect',
                        (ev) =>
                          start(ev, (q) => {
                            const delta = scale(sub(q, g.start), size),
                              n = scale(normal, size)
                            const den = n.x * n.x + n.y * n.y
                            if (den)
                              e.edit({
                                aspect: clamp(
                                  Math.abs((2 * (delta.x * n.x + delta.y * n.y)) / den),
                                  100,
                                  0.001,
                                ),
                              })
                          }),
                        '#8ef0ac',
                      )}
                      {dot(focal, 'Focal', focus, '#ff9862', true)}
                    </>
                  )}
                  {dot(g.start, 'Start', (ev) =>
                    ev.altKey && ['Radial', 'Elliptical'].includes(g.type)
                      ? focus(ev)
                      : start(ev, (p) => e.edit({ start: p })),
                  )}
                  {dot(
                    g.end,
                    'End',
                    (ev) => start(ev, (p, k) => e.edit({ end: direction(g.start, p, k.shiftKey) })),
                    '#ffdf5a',
                  )}
                  {dot(
                    add(g.start, pt(line.x / 2, line.y / 2)),
                    'Move',
                    (ev) => {
                      const a = pos(ev)
                      start(ev, (p) =>
                        e.edit({ start: add(g.start, sub(p, a)), end: add(g.end, sub(p, a)) }),
                      )
                    },
                    '#bb98ff',
                  )}
                </>
              ))}
          </svg>
        </div>
      </div>
    </>
  )
}
export const Swath = memo(function Swath({ g }: { g: Definition }) {
  const sample = sampler(g)
  return (
    <div className="gd-swath">
      <div
        style={{
          background:
            'linear-gradient(90deg,' +
            Array.from({ length: 65 }, (_, i) =>
              hex(sample(g.reverse ? 1 - i / 64 : i / 64), true),
            ).join(',') +
            ')',
        }}
      />
    </div>
  )
})
export function Rail({ e, open }: { e: Edit; open: () => void }) {
  const t = useT()
  function track(items: Stop[], alpha: boolean) {
    const theme = t(alpha ? 'Opacity Stop' : 'Color Stop', alpha ? '투명도 포인트' : '색상 포인트')
    return (
      <div
        className="gd-rail"
        aria-label={theme}
        onPointerDown={(ev) => {
          if (ev.target !== ev.currentTarget) return
          const b = ev.currentTarget.getBoundingClientRect()
          e.add(clamp((ev.clientX - b.left) / b.width), alpha)
        }}
      >
        {items.map((p, i) => {
          const next = items[i + 1]
          function down(ev: PE, mid = false) {
            ev.stopPropagation()
            const button = ev.currentTarget as HTMLButtonElement,
              b = button.closest('.gd-rail')!.getBoundingClientRect()
            const ids = mid ? [p.id] : e.pick(p.id, ev.ctrlKey || ev.metaKey)
            if (p.locked) return
            e.begin()
            const id = ev.altKey && !mid ? e.duplicate(p.id) : p.id
            button.setPointerCapture(ev.pointerId)
            button.onpointermove = (k) => {
              if (!button.hasPointerCapture(k.pointerId)) return
              const x = clamp((k.clientX - b.left) / b.width)
              if (mid && next)
                e.update(
                  { midpoint: clamp((x - p.position) / (next.position - p.position), 0.99, 0.01) },
                  [id!],
                )
              else {
                const shift = x - p.position
                const nodes = items.filter((v) => (ev.altKey ? v.id === p.id : ids.includes(v.id)))
                for (const v of nodes)
                  e.update({ position: clamp(v.position + shift) }, [ev.altKey ? id! : v.id])
              }
            }
            button.onpointerup = () => {
              button.onpointermove = null
              e.end()
            }
            button.onpointercancel = () => e.end(true)
          }
          return (
            <span key={p.id} style={{ display: 'contents' }}>
              <button
                aria-label={theme + ' ' + (i + 1)}
                title={theme + ' ' + (p.position * 100).toFixed(2) + '%'}
                aria-pressed={e.selected(p)}
                style={{
                  left: p.position * 100 + '%',
                  background:
                    'color' in p
                      ? hex(p.color)
                      : 'rgb(' +
                        p.opacity * 255 +
                        ' ' +
                        p.opacity * 255 +
                        ' ' +
                        p.opacity * 255 +
                        ')',
                }}
                onKeyDown={(ev) => {
                  if (ev.key === ' ' || ev.key === 'Enter') {
                    ev.preventDefault()
                    e.pick(p.id, ev.ctrlKey)
                  }
                }}
                onPointerDown={(v) => down(v)}
                onDoubleClick={open}
              >
                {p.locked ? '◆' : ''}
              </button>
              {next && next.position > p.position && (
                <button
                  className="gd-mid"
                  title="Midpoint"
                  style={{
                    left: (p.position + (next.position - p.position) * p.midpoint) * 100 + '%',
                  }}
                  onPointerDown={(ev) => down(ev, true)}
                  onDoubleClick={() => e.update({ midpoint: 0.5 }, [p.id])}
                />
              )}
            </span>
          )
        })}
      </div>
    )
  }
  return (
    <div className="gd-ramp">
      {track(e.opacity, true)}
      <Swath g={e.g} />
      {track(e.colors, false)}
      <div className="gd-row">
        {[0, 25, 50, 75, 100].map((n) => (
          <small key={n}>{n}%</small>
        ))}
      </div>
    </div>
  )
}
