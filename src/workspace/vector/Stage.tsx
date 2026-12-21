import { useRef, useState, type PointerEvent } from 'react'
import type { Point } from '../../core/types/geometry'
import { type Tab, useWorkspace } from '../../stores/workspace'
import {
  anchor,
  component,
  path,
  mapPath,
  copyPart,
  type Path,
  type Part,
} from '../../engines/vector/model'
import { hit, type Hit } from '../../engines/vector/hit'
import { handle, insert, auto, convert } from '../../engines/vector/bezier'
import { constrain, dist } from '../../engines/lasso/path'
import { resolve } from '../../engines/precision/snap'
import { available } from '../../engines/precision/model'
import { settings } from '../../stores/precision'
import { layerBounds } from '../../engines/render/regions'
import { documentPoint, origin } from '../../engines/render/coordinates'
import {
  pt,
  add,
  sub,
  length,
  angle,
  identity,
  translate,
  around,
  rotate,
  mul,
  handles,
  reference,
  manipulate,
  type Quad,
  type Matrix,
} from '../../engines/transform/matrix'
import {
  cancel,
  commit,
  documentPath,
  edit,
  editable,
  focus,
  active,
  setVector,
  vx,
  useVector,
  preview,
  snapshot,
  transform,
  problem,
} from '../../services/vectorEditor'
import { erase, patch, selectedBox, transformBox } from '../../services/vectorActions'
import { useText } from '../../i18n'
import type { Action } from '../../core/commands/layers'

const commandsCache = new WeakMap<Part, string>()
export function commands(s: Part) {
  const cached = commandsCache.get(s)
  if (cached !== undefined) return cached
  const result =
    s.anchors
      .map((a, i, list) => {
        const b = list[(i + 1) % list.length]!,
          c = a.out ?? a,
          d = b.in ?? b
        return (
          (i ? '' : 'M' + a.x + ' ' + a.y) +
          (i + 1 === list.length && !s.closed
            ? ''
            : a.out || b.in
              ? 'C' + c.x + ' ' + c.y + ' ' + d.x + ' ' + d.y + ' ' + b.x + ' ' + b.y
              : 'L' + b.x + ' ' + b.y)
        )
      })
      .join(' ') + (s.closed ? 'Z' : '')
  commandsCache.set(s, result)
  return result
}
type Pointer = PointerEvent<SVGSVGElement>
type Drag = {
  id: number
  prior: ReturnType<typeof snapshot>
  source: Tab['doc']
  start: Point
  path: Path
  part?: Part
  index?: number
  hit?: Hit
  action: Action
  mode: 'place' | 'line' | 'handle' | 'move' | 'box' | 'transform' | 'convert'
  q?: Quad
  pivot?: Point
  delta?: Matrix
  knob?: string
  moving?: boolean
}
function snap(t: Tab, p: Path, q: Point, skip: string[]) {
  const prefs = settings().prefs,
    z = t.view.zoom
  if (!vx().snap || !prefs.snap) return q
  const h = hit(p, q, z, [], false, new Set(skip))
  if (h) return h.point
  const r = resolve(q, t.doc, available(t.doc), z, prefs)
  if (r) return r.point
  const out = { ...q },
    best = pt(6 / z, 6 / z)
  function consider(k: 'x' | 'y', a: number) {
    const d = Math.abs(q[k] - a)
    if (d < best[k]) {
      best[k] = d
      out[k] = a
    }
  }
  for (const l of t.doc.layers)
    if (l.type !== 'group' && l.visible) {
      const b = layerBounds(l)
      for (const n of [0, 0.5, 1]) {
        consider('x', b.x + n * b.width)
        consider('y', b.y + n * b.height)
      }
    }
  const ids = new Set(skip)
  for (const s of p.parts) {
    let prev: Point | undefined
    for (const a of s.anchors)
      if (!ids.has(a.id)) {
        for (const k of ['x', 'y'] as const) {
          consider(k, a[k])
          if (prev) {
            consider(k, 2 * a[k] - prev[k])
            consider(k, (a[k] + prev[k]) / 2)
          }
        }
        prev = a
      }
  }
  return out
}
export function VectorStage({ tab }: { tab: Tab }) {
  const s = useVector(),
    area = useWorkspace((w) => w.area),
    t = useText()
  const z = tab.view.zoom,
    o = origin(tab.doc, area, tab.view)
  const drag = useRef<Drag | null>(null),
    [hover, show] = useState<{ p: Point; close: boolean; snapped: boolean; hit?: Hit }>()
  const p = documentPath(tab) ?? path(t.vxWork),
    current = p.parts.find((a) => !a.closed && s.drawing === a.id),
    last = current?.anchors.at(-1)
  const q = transformBox(tab)
  const selection =
    !q &&
    s.tool === 'vxPick' &&
    s.parts.length &&
    p.visible &&
    p.parts.some((a) => s.parts.includes(a.id))
      ? selectedBox(p)
      : undefined
  const coords = (e: Pointer) => {
    const b = e.currentTarget.getBoundingClientRect()
    return documentPoint(pt(e.clientX - b.x, e.clientY - b.y), tab.doc, area, tab.view)
  }
  const pen = s.tool === 'pen' || s.tool === 'vxCurve'
  const smart = s.tool === 'vxCurve'
  const screen = (a: Point) => pt(a.x * z + o.x, a.y * z + o.y)
  function hoverPoint(e: Pointer) {
    const pos = coords(e),
      h = hit(p, pos, z, s.points, s.tool === 'vxPick')
    const close = !!current && current.anchors.length > 2 && dist(current.anchors[0]!, pos) * z <= 6
    const to =
      e.shiftKey && last
        ? constrain(last, pos, 15)
        : e.altKey || e.ctrlKey || e.metaKey || !pen
          ? pos
          : snap(tab, p, pos, [])
    const result = close ? current!.anchors[0]! : to
    return { p: result, close, snapped: dist(result, pos) > 1e-6, hit: h }
  }
  function down(e: Pointer) {
    if (e.button || drag.current || s.busy || (s.draft && !s.transform)) return
    e.preventDefault()
    e.currentTarget.focus()
    if (!active(tab)) focus(tab, 'work', s.tool, false)
    if (!editable(tab)) return problem('vxProtected')
    const prior = snapshot()
    const start = coords(e),
      at = hoverPoint(e),
      h = at.hit
    const begin = (mode: Drag['mode'], action: Action, extra: Partial<Drag> = {}) => {
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.current = {
        id: e.pointerId,
        source: tab.doc,
        prior,
        start,
        path: p,
        mode,
        action,
        hit: h,
        ...extra,
      }
    }
    if (q && s.transform) {
      begin('transform', 'vxTransform', {
        q,
        pivot: s.transform.pivot,
        delta: s.transform.delta,
        knob: (e.target as SVGElement).dataset.knob ?? 'move',
      })
      return
    }
    const tool = e.ctrlKey || e.metaKey ? 'vxDirect' : s.tool
    const part = h && p.parts.find((a) => a.id === h.part)
    if (tool === 'pen' || tool === 'vxCurve') {
      if (at.close && current) {
        const closed = { ...current, closed: true }
        edit(tab, patch(p, smart ? auto(closed) : closed), 'vxClose', {
          drawing: undefined,
          points: [],
          parts: [closed.id],
        })
        show(undefined)
        return
      }
      if (h?.anchor && part && !part.closed && !current && h.index === part.anchors.length - 1) {
        setVector({ drawing: part.id, parts: [part.id], points: [h.anchor] })
        return
      }
      if (current && h?.anchor === last?.id && h?.part === current.id && !h.handle && !smart) return
      if (!(smart && h?.anchor) && !(h?.handle && e.altKey)) {
        const a = anchor(at.p, smart ? 'smooth' : 'corner')
        let next: Part = current
          ? { ...current, anchors: [...current.anchors, a] }
          : component([a], false, s.op)
        if (smart) next = auto(next)
        const path = current ? patch(p, next) : { ...p, visible: true, parts: [...p.parts, next] }
        setVector({ parts: [next.id], points: [a.id], drawing: next.id })
        begin('place', 'vxPoint', { start: at.p, path, part: next, index: next.anchors.length - 1 })
        preview(tab, path, 'vxPoint')
        return
      }
    }
    if (tool === 'vxPoint') {
      if (part && h?.t !== undefined) {
        const next = insert(part, h.index, h.t)
        if (next !== part)
          edit(tab, patch(p, next), 'vxPoint', {
            points: [next.anchors[h.index + 1]!.id],
            parts: [part.id],
          })
      }
      return
    }
    if (tool === 'vxDeletePoint') {
      if (h?.anchor) erase(tab, [h.anchor], s.preserve)
      return
    }
    if (!h || !part) {
      begin('box', 'vxEdit')
      if (!e.shiftKey) setVector({ parts: [], points: [], drawing: undefined })
      return
    }
    if (h.handle && tool !== 'vxPick') {
      begin('handle', 'vxHandle', { part, index: h.index })
      return
    }
    if (tool === 'vxConvert' && h.anchor) {
      setVector({ parts: [part.id], points: [h.anchor] })
      begin('convert', 'vxConvert', { part, index: h.index })
      const anchors = part.anchors.map((a) => (a.id === h.anchor ? convert(a, 'corner') : a))
      preview(tab, patch(p, { ...part, anchors }), 'vxConvert')
      return
    }
    const select = (a: string[], id: string) =>
      e.shiftKey
        ? a.includes(id)
          ? a.filter((v) => v !== id)
          : [...a, id]
        : a.includes(id)
          ? a
          : [id]
    if (tool === 'vxPick') {
      const parts = select(s.parts, part.id)
      if (e.altKey) {
        const copies = p.parts.filter((a) => parts.includes(a.id)).map(copyPart)
        const path = { ...p, parts: [...p.parts, ...copies] }
        setVector({ parts: copies.map((a) => a.id), points: [], drawing: undefined })
        begin('move', 'vxDuplicate', { path })
        preview(tab, path, 'vxDuplicate')
      } else {
        setVector({ parts, points: [], drawing: undefined })
        begin('move', 'vxTransform')
      }
    } else if (h.anchor) {
      setVector({ parts: [part.id], points: select(s.points, h.anchor) })
      begin('move', 'vxDrag', { part })
    } else {
      const a = part.anchors[h.index]!,
        b = part.anchors[(h.index + 1) % part.anchors.length]!
      setVector({ parts: [part.id], points: [a.id, b.id] })
      begin('line', 'vxHandle', { part, index: h.index })
    }
  }
  function move(e: Pointer) {
    const d = drag.current
    if (!d) {
      show(hoverPoint(e))
      return
    }
    if (d.source !== tab.doc) return abort()
    if (d.id !== e.pointerId || !editable(tab)) return
    const pos = coords(e),
      { start, mode, path, part, index } = d
    if (!d.moving && dist(start, pos) * z < 1.5) return
    d.moving = true
    let to = pos
    if (mode === 'box') {
      show({ p: pos, snapped: false, close: false })
      return
    }
    if (mode === 'transform') {
      try {
        const pivot = d.pivot!,
          knob = d.knob!,
          q = d.q!
        let delta = identity
        if (knob === 'move') delta = translate(pos.x - start.x, pos.y - start.y)
        else if (knob === 'rotate') {
          const a = angle(sub(pos, pivot)) - angle(sub(start, pivot))
          delta = around(pivot, rotate(e.shiftKey ? 15 * Math.round(a / 15) : a))
        } else if (knob !== 'pivot')
          delta = manipulate(
            q,
            +knob,
            add(reference(q, +knob), sub(pos, start)),
            e.altKey ? 'skew' : 'scale',
            e.shiftKey,
          )
        const m = mul(delta, d.delta!),
          center = knob === 'pivot' ? pos : knob === 'move' ? add(pivot, sub(pos, start)) : pivot
        transform(tab, m, center)
        setVector({ transform: { delta: m, pivot: center } })
      } catch {
        /* retain last valid transform */
      }
      return
    }
    let next = path
    if (mode === 'move') {
      const { points, parts } = vx(),
        ids = new Set(points.length ? points : parts)
      if (!ids.size) return
      const anchor = d.hit?.point ?? start,
        target = add(anchor, sub(pos, start))
      if (!e.altKey && !e.metaKey && !e.ctrlKey) {
        const skip = points.length
          ? points
          : path.parts.filter((a) => ids.has(a.id)).flatMap((a) => a.anchors.map((b) => b.id))
        to = add(start, sub(snap(tab, path, target, skip), anchor))
      }
      if (e.shiftKey) to = constrain(start, to, 45)
      const delta = translate(to.x - start.x, to.y - start.y)
      next = mapPath(path, delta, (a, b) => ids.has(points.length ? a.id : b.id))
      if (smart && part) next = patch(next, auto(next.parts.find((a) => a.id === part.id)!))
      show({ p: add(anchor, sub(to, start)), snapped: dist(to, pos) > 1e-5, close: false })
    } else if (part && index !== undefined) {
      const list = part.anchors.slice(),
        a = list[index]!
      if (mode === 'line') {
        const j = (index + 1) % list.length,
          b = list[j]!,
          t = Math.max(0.1, Math.min(0.9, d.hit?.t ?? 0.5))
        const move = sub(pos, start),
          k = 1 / (3 * t * (1 - t))
        const v = pt(move.x * k, move.y * k)
        list[index] = handle(a, 'out', add(a.out ?? a, v), e.altKey)
        list[j] = handle(b, 'in', add(b.in ?? b, v), e.altKey)
      } else {
        if (e.shiftKey) to = constrain(a, pos, 15)
        const k = mode === 'handle' ? d.hit!.handle! : 'out'
        list[index] = handle(mode === 'handle' ? a : { ...a, kind: 'symmetric' }, k, to, e.altKey)
      }
      next = patch(path, { ...part, anchors: list })
    }
    preview(tab, next, d.action)
  }
  function end(e: Pointer) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    if (d.source !== tab.doc) return abort()
    drag.current = null
    if (d.mode === 'box') {
      const a = d.start,
        b = coords(e),
        inside = (v: Point) =>
          v.x >= Math.min(a.x, b.x) &&
          v.x <= Math.max(a.x, b.x) &&
          v.y >= Math.min(a.y, b.y) &&
          v.y <= Math.max(a.y, b.y)
      const parts = d.path.parts.filter((s) => s.anchors.some(inside)),
        ids = parts.flatMap((s) => s.anchors.filter(inside).map((v) => v.id))
      setVector({
        parts: [...new Set([...(e.shiftKey ? s.parts : []), ...parts.map((p) => p.id)])],
        points: s.tool === 'vxPick' ? [] : [...new Set([...(e.shiftKey ? s.points : []), ...ids])],
      })
    } else if (d.mode !== 'transform' && vx().draft) commit({}, d.prior)
    show(undefined)
  }
  function abort() {
    if (drag.current) {
      if (drag.current.source === tab.doc) setVector(drag.current.prior)
      drag.current = null
      cancel()
      show(undefined)
    }
  }

  const selected = new Set(s.points),
    full = new Set(s.parts)
  const pts = p.parts.flatMap((a) => a.anchors)
  const color = s.color
  const marker = (a: Point) => a.x + ',' + a.y
  const boxStart = drag.current?.mode === 'box' ? drag.current.start : undefined
  const mouse = hover && screen(hover.p)
  const center = s.transform?.pivot,
    top = q && reference(q, 1)
  const cursor = hover?.close
    ? 'pointer'
    : hover?.hit?.handle
      ? 'grab'
      : hover?.hit
        ? 'move'
        : pen
          ? 'crosshair'
          : 'default'
  return (
    <svg
      className="vx-stage"
      tabIndex={-1}
      aria-label={t.vxMode}
      style={{ cursor, color }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={abort}
      onLostPointerCapture={abort}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && drag.current) {
          abort()
          e.stopPropagation()
        }
      }}
      onPointerLeave={() => {
        if (!drag.current) show(undefined)
      }}
      onDoubleClick={(e) => {
        if (!smart) return
        const b = e.currentTarget.getBoundingClientRect(),
          pos = documentPoint(pt(e.clientX - b.x, e.clientY - b.y), tab.doc, area, tab.view)
        const h = hit(p, pos, z)
        if (!h?.anchor) return
        const part = p.parts.find((v) => v.id === h.part)!
        const anchors = part.anchors.map((a) =>
          a.id === h.anchor ? convert(a, a.kind === 'corner' ? 'smooth' : 'corner') : a,
        )
        edit(tab, patch(p, auto({ ...part, anchors })), 'vxConvert')
      }}
      onWheel={(e) => {
        const b = e.currentTarget.getBoundingClientRect()
        useWorkspace
          .getState()
          .zoom(
            z * Math.exp(-Math.max(-400, Math.min(400, e.deltaY)) * 0.002),
            pt(e.clientX - b.x, e.clientY - b.y),
          )
      }}
    >
      <g
        transform={'translate(' + o.x + ' ' + o.y + ') scale(' + z + ')'}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5 / z}
      >
        {p.visible &&
          p.parts.map((a) => (
            <g key={a.id}>
              <path d={commands(a)} stroke="#080d1a" strokeWidth={3 / z} />
              <path d={commands(a)} strokeWidth={(full.has(a.id) ? 1.9 : 1.2) / z} />
            </g>
          ))}
        {p.visible &&
          !q &&
          pts.map((a) => {
            const on = selected.has(a.id)
            if (!on && pts.length > 3000 && s.tool === 'vxPick') return null
            const pos = screen(a)
            if (
              !on &&
              (pos.x < -8 || pos.y < -8 || pos.x > area.width + 8 || pos.y > area.height + 8)
            )
              return null
            return (
              <g key={a.id}>
                {on &&
                  [a.in, a.out].map(
                    (u, i) =>
                      u && (
                        <g key={i}>
                          <line x1={a.x} y1={a.y} x2={u.x} y2={u.y} strokeWidth={1 / z} />
                          <circle
                            data-handle={i ? 'out' : 'in'}
                            cx={u.x}
                            cy={u.y}
                            r={4 / z}
                            fill="#162230"
                          />
                        </g>
                      ),
                  )}
                <rect
                  data-anchor={a.id}
                  x={a.x - 3.5 / z}
                  y={a.y - 3.5 / z}
                  width={7 / z}
                  height={7 / z}
                  fill={on ? color : '#0d1b2c'}
                  stroke={on ? '#ffffff' : color}
                />
              </g>
            )
          })}
        {selection && (
          <rect
            data-path-bounds=""
            x={selection.x}
            y={selection.y}
            width={selection.width}
            height={selection.height}
            strokeDasharray={4 / z}
            strokeWidth={1 / z}
            pointerEvents="none"
          />
        )}
        {q && center && top && (
          <>
            <polygon points={q.map(marker).join(' ')} strokeDasharray={4 / z} />
            <line x1={top.x} y1={top.y} x2={top.x} y2={top.y - 25 / z} />
            {handles.map((i) => {
              const a = reference(q, i)
              return (
                <rect
                  data-knob={i}
                  key={i}
                  x={a.x - 4 / z}
                  y={a.y - 4 / z}
                  width={8 / z}
                  height={8 / z}
                  fill="#fff"
                />
              )
            })}
            <circle data-knob="rotate" cx={top.x} cy={top.y - 25 / z} r={5 / z} fill="#fff" />
            <circle data-knob="pivot" cx={center.x} cy={center.y} r={5 / z} fill={color} />
          </>
        )}
        {boxStart && hover && (
          <rect
            x={Math.min(boxStart.x, hover.p.x)}
            y={Math.min(boxStart.y, hover.p.y)}
            width={Math.abs(boxStart.x - hover.p.x)}
            height={Math.abs(boxStart.y - hover.p.y)}
            strokeDasharray={4 / z}
            fill="#319afa24"
          />
        )}
        {last && hover && pen && !drag.current && (
          <>
            <path
              data-rubber=""
              d={
                'M' +
                marker(last) +
                ' C' +
                marker(last.out ?? last) +
                ' ' +
                marker(hover.close ? (current!.anchors[0]!.in ?? hover.p) : hover.p) +
                ' ' +
                marker(hover.p)
              }
              strokeDasharray={4 / z}
            />
            <circle
              cx={hover.p.x}
              cy={hover.p.y}
              r={(hover.close ? 7 : 3) / z}
              stroke={hover.close ? '#ffde81' : color}
            />
          </>
        )}
      </g>
      {mouse && hover?.snapped && (
        <path
          d={'M0 ' + mouse.y + 'H' + area.width + ' M' + mouse.x + ' 0V' + area.height}
          stroke="#bf96ff"
          strokeDasharray="4 3"
          fill="none"
        />
      )}
      {last && mouse && hover && pen && !drag.current && (
        <text
          x={Math.max(6, Math.min(area.width - 133, mouse.x + 14))}
          y={Math.max(16, mouse.y - 12)}
          fill="#fff"
          stroke="#0a111b"
          strokeWidth="3"
          paintOrder="stroke"
        >
          {angle(sub(hover.p, last)).toFixed(1)}° · {length(sub(hover.p, last)).toFixed(1)} px
        </text>
      )}
    </svg>
  )
}
