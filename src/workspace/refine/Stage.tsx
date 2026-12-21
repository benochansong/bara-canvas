import { useLayoutEffect, useRef, useState, useMemo, useCallback, type PointerEvent } from 'react'
import { get, update, type Session } from '../../stores/refine'
import { display, draw, stop } from '../../services/refine'
import { source, render, pair, divided } from '../../engines/refine/preview'
import { fit, origin, documentPoint, zoomAt, centered } from '../../engines/render/coordinates'
import { append } from '../../engines/quick/brush'
import { stroke, radius } from '../../engines/refine/brush'
import { contours } from '../../engines/selection/contours'
import { valid } from '../../engines/lasso/path'
import { mark, type Stroke } from '../../engines/refine/model'
import type { Point } from '../../core/types/geometry'
type Drag = { kind: 'pan'; x: number; y: number } | { kind: 'split' } | { kind: 'draw' }
export function zoom(n: number) {
  const v = get()!
  update({ view: n ? zoomAt(v.view, { width: 1, height: 1 }, n) : centered(1, true) })
}
export function Stage({ v }: { v: Session }) {
  const { tab, tool, brush, display: d, view, frame, preview: r, draft, output: o } = v,
    doc = tab.doc
  const el = useRef<HTMLCanvasElement>(null),
    cursor = useRef<HTMLDivElement>(null),
    overlay = useRef<HTMLCanvasElement>(null)
  const pending = useRef<Stroke | undefined>(undefined),
    drag = useRef<Drag | undefined>(undefined),
    space = useRef(false)
  const [size, resize] = useState({ width: 1, height: 1 })
  const two = pair(d),
    split = divided(d),
    vertical = d.split === 'moSplitX'
  const area = useMemo(() => ({ ...size, width: two ? size.width / 2 : size.width }), [size, two])
  const { x: left, y: top } = origin(doc, area, view),
    z = view.zoom
  // Keep the overview small. At inspection zoom request only visible full-resolution blocks.
  const scale =
    Math.max(doc.width, doc.height) > 2400 && z < 0.65
      ? Math.ceil(Math.max(doc.width, doc.height) / 2400)
      : 1
  const clip = scale === 1 && Math.max(doc.width, doc.height) > 2400
  const ox = clip ? Math.max(0, Math.min(doc.width - 1, Math.floor(-left / z / 256) * 256)) : 0
  const oy = clip ? Math.max(0, Math.min(doc.height - 1, Math.floor(-top / z / 256) * 256)) : 0
  const width = clip
    ? Math.max(1, Math.min(doc.width, Math.ceil((area.width - left) / z / 256) * 256) - ox)
    : Math.ceil(doc.width / scale)
  const height = clip
    ? Math.max(1, Math.min(doc.height, Math.ceil((area.height - top) / z / 256) * 256) - oy)
    : Math.ceil(doc.height / scale)
  const input = useMemo(() => {
    try {
      return source(tab, ox, oy, width, height, scale)
    } catch {
      return undefined
    }
  }, [tab, ox, oy, width, height, scale])
  // The split line and before/after order only affect the final canvas draw.
  const {
    mode,
    before,
    transparency,
    color,
    opacity,
    selected,
    invert,
    custom,
    protections,
    hintOpacity,
    left: leftMode,
    right: rightMode,
    diagnostic,
  } = d
  const displayPixels = useMemo(
    () => ({
      mode,
      before,
      transparency,
      color,
      opacity,
      selected,
      invert,
      custom,
      protections,
      hintOpacity,
      left: leftMode,
      right: rightMode,
      diagnostic,
    }),
    [
      mode,
      before,
      transparency,
      color,
      opacity,
      selected,
      invert,
      custom,
      protections,
      hintOpacity,
      leftMode,
      rightMode,
      diagnostic,
    ],
  )
  const pictures = useMemo(() => {
    const d = { ...get()!.display, ...displayPixels }
    if (!input) return
    const s = { ...get()!, frame, preview: r, draft, output: o, display: d }
    try {
      const after = render(input.src, input.scale, s, false, input.x, input.y)
      const before =
        d.before || d.mode === 'smSplit'
          ? render(input.src, input.scale, s, true, input.x, input.y)
          : after
      return { after, before, input }
    } catch {
      return
    }
  }, [input, frame, r, draft, o, displayPixels])
  useLayoutEffect(() => {
    const c = el.current!,
      ob = new ResizeObserver(() => resize({ width: c.clientWidth, height: c.clientHeight }))
    ob.observe(c)
    return () => ob.disconnect()
  }, [])
  useLayoutEffect(() => {
    if (area.width > 1 && get()?.view.autoFit) update({ view: fit(doc, area, 34) })
  }, [area, doc, view.autoFit])
  useLayoutEffect(() => {
    if (!pictures) {
      update({ error: 'smError' })
      return
    }
    const c = el.current!,
      g = c.getContext('2d')!,
      p = devicePixelRatio || 1
    c.width = Math.round(size.width * p)
    c.height = Math.round(size.height * p)
    g.scale(p, p)
    const w = doc.width * z,
      h = doc.height * z
    const line = vertical ? size.width * d.position : size.height * d.position
    const background =
      d.mode === 'moWhiteBg'
        ? '#fff'
        : d.mode === 'moBlackBg'
          ? '#000'
          : d.mode === 'smCustom'
            ? d.custom
            : ''
    const check = d.grid,
      pattern = document.createElement('canvas')
    pattern.width = pattern.height = 2 * check
    const pg = pattern.getContext('2d')!
    pg.fillStyle = d.light ? '#e1e3e8' : '#323740'
    pg.fillRect(0, 0, check * 2, check * 2)
    pg.fillStyle = d.light ? '#b9bfc7' : '#414754'
    pg.fillRect(0, 0, check, check)
    pg.fillRect(check, check, check, check)
    function paint(first: boolean) {
      g.save()
      const x = left + (two && !first ? area.width : 0)
      const before =
        d.before ||
        (d.mode === 'smSplit' && (d.split === 'smBefore' || ((two || split) && first !== d.swap)))
      g.beginPath()
      if (two) g.rect(first ? 0 : area.width, 0, area.width, size.height)
      else if (split && first)
        g.rect(0, 0, vertical ? line : size.width, vertical ? size.height : line)
      else if (split) g.rect(vertical ? line : 0, vertical ? 0 : line, size.width, size.height)
      else g.rect(0, 0, size.width, size.height)
      g.clip()
      g.fillStyle = background || g.createPattern(pattern, 'repeat')!
      g.fillRect(x, top, w, h)
      g.imageSmoothingEnabled = z < 1
      const { input: part } = pictures!
      g.drawImage(
        before ? pictures!.before : pictures!.after,
        x + part.x * z,
        top + part.y * z,
        part.scale === 1 ? part.src.width * z : w,
        part.scale === 1 ? part.src.height * z : h,
      )
      const m = before ? v.initial.working : (r?.mask ?? frame.working)
      if (d.mode === 'moAnts' && m) {
        g.beginPath()
        for (const [a, b, c, k] of contours(m)) {
          g.moveTo(x + a * z, top + b * z)
          g.lineTo(x + c * z, top + k * z)
        }
        g.strokeStyle = '#14171c'
        g.lineWidth = 1.5
        g.stroke()
        g.setLineDash([4, 4])
        g.lineDashOffset = phase
        g.strokeStyle = '#fff'
        g.stroke()
      }
      g.restore()
    }
    let phase = 0
    function drawFrame() {
      g.clearRect(0, 0, size.width, size.height)
      paint(true)
      if (split || two) paint(false)
      if (split || two) {
        const x = two ? area.width : vertical ? line : 0,
          y = two || vertical ? 0 : line
        g.fillStyle = '#fff'
        g.fillRect(x, y, two || vertical ? 1.5 : size.width, two || vertical ? size.height : 1.5)
        if (!two) {
          g.beginPath()
          g.arc(vertical ? x : size.width / 2, vertical ? size.height / 2 : y, 11, 0, Math.PI * 2)
          g.fill()
          g.fillStyle = '#202936'
          g.textAlign = 'center'
          g.font = 'bold 14px sans-serif'
          g.fillText(
            vertical ? '↔' : '↕',
            vertical ? x : size.width / 2,
            (vertical ? size.height / 2 : y) + 5,
          )
        }
      }
    }
    drawFrame()
    if (d.mode === 'moAnts') {
      const id = setInterval(() => {
        phase++
        drawFrame()
      }, 120)
      return () => clearInterval(id)
    }
  }, [
    pictures,
    size,
    z,
    area,
    left,
    top,
    d,
    doc,
    two,
    split,
    vertical,
    v.initial.working,
    r,
    frame,
  ])
  const clear = () => {
    const c = overlay.current!
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height)
    pending.current = undefined
    drag.current = undefined
  }
  const finish = useCallback(() => {
    const s = pending.current
    clear()
    if (
      s &&
      s.points.length &&
      (!['smFree', 'smPolygon', 'smHybrid'].includes(s.tool) || valid(s.points))
    )
      draw(s)
  }, [])
  useLayoutEffect(() => {
    clear()
    cursor.current!.hidden = true
  }, [tool, v.cancelId])
  useLayoutEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input,textarea,select') || e.isComposing) return
      if (e.code === 'Space') {
        e.preventDefault()
        space.current = e.type === 'keydown'
      }
      if (e.type !== 'keydown') return
      const v = get()
      if (e.key === 'Escape' && (pending.current || drag.current || v?.busy)) {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (pending.current || drag.current) clear()
        else {
          stop()
          update({ error: 'smStopped' })
        }
      } else if (e.key === 'Enter' && pending.current) {
        e.preventDefault()
        e.stopImmediatePropagation()
        finish()
      }
    }
    const blur = () => {
      space.current = false
      clear()
    }
    window.addEventListener('keydown', key, true)
    window.addEventListener('keyup', key, true)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('keyup', key, true)
      window.removeEventListener('blur', blur)
    }
  }, [finish])
  function point(e: { clientX: number; clientY: number }) {
    const b = el.current!.getBoundingClientRect(),
      x = e.clientX - b.left,
      y = e.clientY - b.top,
      dx = two && x >= area.width ? area.width : 0
    const p = documentPoint({ x: x - dx, y }, doc, area, view)
    return {
      x,
      y,
      dx,
      p: {
        x: Math.max(0, Math.min(doc.width - 0.0001, p.x)),
        y: Math.max(0, Math.min(doc.height - 0.0001, p.y)),
      },
      inside: p.x >= 0 && p.x < doc.width && p.y >= 0 && p.y < doc.height,
    }
  }
  function cursorAt(e: PointerEvent) {
    const { x, y } = point(e),
      c = cursor.current!,
      dia = 2 * radius(brush, e.pointerType === 'pen' ? e.pressure || 1 : 1) * z
    c.hidden =
      space.current ||
      (!tool.startsWith('mt') && !['smQuick', 'smRefine', 'smBrush'].includes(tool))
    Object.assign(c.style, { width: dia + 'px', height: dia + 'px', left: x + 'px', top: y + 'px' })
  }
  function trace(s: Stroke, p: Point, dx: number) {
    const c = overlay.current!,
      g = c.getContext('2d')!,
      lasso = ['smPolygon', 'smHybrid', 'smFree'].includes(s.tool)
    g.clearRect(0, 0, c.width, c.height)
    g.beginPath()
    for (const a of s.points) g.lineTo(dx + left + a.x * z, top + a.y * z)
    g.lineTo(dx + left + p.x * z, top + p.y * z)
    g.lineWidth = lasso ? 1.5 : s.brush.size * z
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.strokeStyle = lasso
      ? '#fff'
      : ['smBG', 'smSubtract'].includes(s.brush.mode)
        ? '#ff354d88'
        : s.tool === 'smRefine'
          ? '#806cff99'
          : '#32c5ff77'
    g.stroke()
  }
  const press = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.button !== 1) return
    const { x, y, dx, p, inside } = point(e)
    const alt = e.altKey
    if (space.current || e.button === 1 || tool === 'smHand')
      drag.current = { kind: 'pan', x: x - view.pan.x, y: y - view.pan.y }
    else if (
      split &&
      Math.abs((vertical ? x : y) - (vertical ? size.width : size.height) * d.position) < 14
    )
      drag.current = { kind: 'split' }
    else if (tool === 'smZoom') {
      update({ view: zoomAt(view, area, z * (alt ? 0.5 : 2), { x: x - dx, y }) })
      return
    } else {
      if (!inside || v.busy === 'output') return
      const mode = alt
        ? brush.mode === 'smSubtract'
          ? 'smAdd'
          : brush.mode === 'smFG' || brush.mode === 'smBG'
            ? 'smErase'
            : 'smSubtract'
        : brush.mode
      const b = { ...brush, mode, operation: alt ? ('subtract' as const) : brush.operation }
      const s: Stroke = pending.current ?? { tool, brush: b, points: [] }
      const a = mark(p, e.pointerType === 'pen' ? e.pressure : 1)
      if (
        s.points.length &&
        Math.hypot(s.points[0]!.x - p.x, s.points[0]!.y - p.y) * z <= 6 &&
        s.points.length >= 3
      ) {
        finish()
        return
      }
      s.points.push(a)
      pending.current = s
      trace(s, p, dx)
      drag.current = { kind: 'draw' }
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent) {
    cursorAt(e)
    const { x, y, p, dx } = point(e),
      a = drag.current,
      s = pending.current
    if (a?.kind === 'pan')
      update({ view: { ...view, autoFit: false, pan: { x: x - a.x, y: y - a.y } } })
    else if (a?.kind === 'split')
      display({ position: Math.min(1, Math.max(0, vertical ? x / size.width : y / size.height)) })
    else if (s) {
      if (a && s.tool !== 'smPolygon' && s.points.length < 29999)
        append(stroke(s), mark(p, e.pointerType === 'pen' ? e.pressure : 1))
      trace(s, p, dx)
    }
  }
  return (
    <div className="sm-stage">
      <canvas
        ref={el}
        aria-label="Select and Mask"
        onContextMenu={(e) => e.preventDefault()}
        style={{ cursor: tool === 'smHand' ? 'grab' : tool === 'smZoom' ? 'zoom-in' : 'crosshair' }}
        onWheel={(e) => {
          const { x, y, dx } = point(e)
          update({ view: zoomAt(view, area, z * Math.exp(-e.deltaY * 0.0015), { x: x - dx, y }) })
        }}
        onPointerDown={press}
        onPointerMove={move}
        onPointerLeave={() => (cursor.current!.hidden = true)}
        onPointerUp={(e) => {
          if (drag.current?.kind === 'draw' && pending.current && tool !== 'smPolygon') {
            const s = pending.current
            append(stroke(s), mark(point(e).p, s.points.at(-1)!.pressure), true)
            if (tool !== 'smHybrid') finish()
          }
          drag.current = undefined
        }}
        onPointerCancel={clear}
        onDoubleClick={() => {
          if (tool === 'smPolygon' || tool === 'smHybrid') finish()
        }}
      />
      <canvas ref={overlay} width={size.width} height={size.height} aria-hidden="true" />
      <div hidden ref={cursor} className="sm-cursor" />
    </div>
  )
}
