import { useState, useLayoutEffect, useRef, useMemo, type PointerEvent } from 'react'
import { ZoomIn, ZoomOut, Eye } from 'lucide-react'
import { type Tab, useWorkspace } from '../../stores/workspace'
import { useRange, range } from '../../stores/range'
import { useText } from '../../i18n'
import { tool, samplePoint } from '../../services/range'
import { compare, render, type Target } from '../../engines/range/preview'
import { included, requires } from '../../engines/range/settings'
import { radius } from '../../engines/range/membership'
import { origin, screenToDocument } from '../../engines/render/coordinates'
import type { Point } from '../../core/types/geometry'
import { pick } from '../../engines/color/sample'
import { reader } from '../../engines/color/source'
import type { RGBA } from '../../engines/color/space'
import { Inspect } from './Library'
import { Choice } from '../color/Controls'
export function stagePoint(e: { clientX: number; clientY: number }, tab: Tab) {
  const c = document.querySelector('.stage canvas')
  if (!c) return
  const b = c.getBoundingClientRect()
  if (e.clientX < b.left || e.clientX >= b.right || e.clientY < b.top || e.clientY >= b.bottom)
    return
  const p = screenToDocument(
    { x: e.clientX, y: e.clientY },
    b,
    tab.doc,
    useWorkspace.getState().area,
    tab.view,
  )
  if (p.x >= 0 && p.y >= 0 && p.x < tab.doc.width && p.y < tab.doc.height) return p
}
export function Preview({ tab, overlay }: { tab: Tab; overlay: HTMLCanvasElement | null }) {
  const t = useText(),
    v = useRange(),
    doc = tab.doc,
    { options: o, result, samples } = v
  const el = useRef<HTMLCanvasElement>(null),
    drag = useRef<Point | 'split' | null>(null),
    space = useRef(false),
    timer = useRef(0)
  const [area, resize] = useState({ width: 1, height: 1 }),
    [zoom, scale] = useState(1),
    [pan, move] = useState({ x: 0, y: 0 })
  const [target, setTarget] = useState<Target>('crTarget'),
    [split, divide] = useState(0.5),
    [before, hold] = useState(false)
  const [cursor, setCursor] = useState<RGBA>(),
    [detail, setDetail] = useState('')
  const mode = before || (requires(o.mode) && !included(samples)) ? 'crImage' : v.view
  const side = mode === 'crSide',
    w = side ? area.width / 2 : area.width,
    h = area.height
  const z = zoom * Math.min((w - 16) / doc.width, (h - 16) / doc.height)
  const width = doc.width * z,
    height = doc.height * z,
    left = (w - width) / 2 + pan.x,
    top = (h - height) / 2 + pan.y
  const raw = useMemo(
    () => (result?.preview ? render(result, 'crImage', 'crSelection') : undefined),
    [result],
  )
  const image = useMemo(
    () => (result?.preview ? render(result, mode, target) : undefined),
    [mode, result, target],
  )
  useLayoutEffect(() => {
    const c = el.current!
    const ob = new ResizeObserver(() => resize({ width: c.clientWidth, height: c.clientHeight }))
    ob.observe(c)
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target as HTMLElement)?.closest('input,select,button')) {
        e.preventDefault()
        space.current = e.type === 'keydown'
      }
      if (e.key === 'Alt' || e.key === 'Shift') setDetail(e.altKey ? '−' : e.shiftKey ? '+' : '')
    }
    const reset = () => {
      hold(false)
      space.current = false
      drag.current = null
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('blur', reset)
    return () => {
      clearTimeout(timer.current)
      ob.disconnect()
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('blur', reset)
    }
  }, [])
  useLayoutEffect(() => {
    if (!raw || !image || w < 16 || h < 16) return
    const c = el.current!,
      dpr = devicePixelRatio || 1,
      g = c.getContext('2d')!
    c.width = Math.round(area.width * dpr)
    c.height = Math.round(h * dpr)
    g.scale(dpr, dpr)
    function paint(
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      width: number,
      height: number,
      bw: number,
      bh: number,
      modeSide: boolean,
    ) {
      ctx.imageSmoothingEnabled = image!.width > width
      function layer(
        pic: HTMLCanvasElement,
        l: number,
        t: number,
        a: number,
        b: number,
        offset = 0,
      ) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(l, t, a, b)
        ctx.clip()
        ctx.drawImage(pic, x + offset, y, width, height)
        ctx.restore()
      }
      if (modeSide) {
        layer(raw!, 0, 0, bw, bh)
        layer(image!, bw, 0, bw, bh, bw)
      } else if (mode === 'crHorizontal' || mode === 'crSplit') {
        const vert = mode === 'crSplit',
          u = vert ? bw * split : 0,
          r = vert ? 0 : bh * split
        layer(raw!, 0, 0, vert ? u : bw, vert ? bh : r)
        layer(image!, u, r, bw - u, bh - r)
        ctx.fillStyle = '#fff'
        ctx.fillRect(u, r, vert ? 1.5 : bw, vert ? bh : 1.5)
      } else layer(image!, 0, 0, bw, bh)
    }
    paint(g, left, top, width, height, w, h, side)
    if (v.marks && !before && o.mode !== 'crAlpha' && o.restrict) {
      g.font = 'bold 10px sans-serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      samples.forEach((s, i) => {
        if (!s.enabled) return
        const x = left + (s.x + 0.5) * z,
          y = top + (s.y + 0.5) * z
        const tint = s.exclude ? '#ff8866' : '#54c8ff'
        if (o.localized && v.radius) {
          g.strokeStyle = tint
          g.beginPath()
          g.arc(x, y, radius(o, doc) * z, 0, Math.PI * 2)
          g.stroke()
        }
        g.fillStyle = tint
        g.strokeStyle = v.index === i ? 'white' : '#171921'
        g.lineWidth = 1.6
        g.beginPath()
        g.arc(x, y, 10, 0, Math.PI * 2)
        g.fill()
        g.stroke()
        g.fillStyle = '#10151c'
        g.fillText((s.exclude ? '−' : '+') + (i + 1), x, y)
      })
    }
    if (overlay) {
      const main = document.querySelector('.stage canvas')?.getBoundingClientRect()
      if (!main) return
      const b = useWorkspace.getState().area,
        p = origin(doc, b, tab.view)
      overlay.width = main.width * dpr
      overlay.height = main.height * dpr
      Object.assign(overlay.style, {
        left: main.x + 'px',
        top: main.y + 'px',
        width: main.width + 'px',
        height: main.height + 'px',
      })
      const ctx = overlay.getContext('2d')!
      ctx.scale(overlay.width / b.width, overlay.height / b.height)
      if (v.main && mode !== 'crImage')
        paint(
          ctx,
          p.x,
          p.y,
          doc.width * tab.view.zoom,
          doc.height * tab.view.zoom,
          b.width,
          b.height,
          false,
        )
    }
  }, [
    area,
    doc,
    h,
    height,
    image,
    left,
    mode,
    o,
    overlay,
    raw,
    samples,
    side,
    split,
    tab,
    top,
    v,
    w,
    width,
    z,
    before,
  ])
  function local(e: PointerEvent) {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  function point(p: Point) {
    const x = ((side && p.x >= w ? p.x - w : p.x) - left) / z,
      y = (p.y - top) / z
    if (x >= 0 && x < doc.width && y >= 0 && y < doc.height) return { x, y }
  }
  const zoomBy = (v: number) => scale((prev) => Math.max(0.25, Math.min(32, prev * v)))
  const inspect = cursor ?? samples[v.index]?.rgba
  return (
    <>
      <div className="cr-viewport">
        <canvas
          ref={el}
          aria-label={t.crPreview + ' · ' + t.crImage}
          onWheel={(e) => zoomBy(e.deltaY < 0 ? 1.25 : 0.8)}
          onPointerDown={(e) => {
            const p = local(e)
            if (space.current || e.button === 1) drag.current = p
            else if (
              (mode === 'crSplit' && Math.abs(p.x - w * split) < 8) ||
              (mode === 'crHorizontal' && Math.abs(p.y - h * split) < 8)
            )
              drag.current = 'split'
            else {
              const q = point(p)
              if (q && e.button === 0) void samplePoint(q, tool(e))
              return
            }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            const p = local(e),
              d = drag.current
            if (d === 'split') {
              divide(Math.min(0.98, Math.max(0.02, mode === 'crHorizontal' ? p.y / h : p.x / w)))
              return
            }
            if (d) {
              move((v) => ({ x: v.x + p.x - d.x, y: v.y + p.y - d.y }))
              drag.current = p
              return
            }
            const q = point(p)
            clearTimeout(timer.current)
            if (q)
              timer.current = window.setTimeout(() => {
                const o = range().options
                void pick(reader(doc, o), doc, q, o.size, o.average)
                  .then((v) => setCursor(v.rgba))
                  .catch(() => setCursor(undefined))
              }, 32)
            else setCursor(undefined)
          }}
          onLostPointerCapture={() => (drag.current = null)}
          onPointerLeave={() => {
            clearTimeout(timer.current)
            setCursor(undefined)
          }}
        />
        {v.progress !== undefined && <progress max="1" value={v.progress} />}
        <span className="cr-badge">
          {detail || (v.tool === 'crPlus' ? '+' : v.tool === 'crMinus' ? '−' : '')} {t[v.tool]}
        </span>
      </div>
      <div className="cr-row cr-zoom">
        <button title="−" onClick={() => zoomBy(0.8)}>
          <ZoomOut />
        </button>
        <b>{Math.round(z * 100)}%</b>
        <button title="+" onClick={() => zoomBy(1.25)}>
          <ZoomIn />
        </button>
        <button
          onClick={() => {
            scale(1)
            move({ x: 0, y: 0 })
          }}
        >
          {t.crFit}
        </button>
        <button
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            hold(true)
          }}
          onLostPointerCapture={() => hold(false)}
          onPointerUp={() => hold(false)}
        >
          <Eye />
          {t.crBefore}
        </button>
        {compare(v.view) && (
          <Choice
            label="crFrom"
            value={target}
            keys={['crSelection', 'crTarget', 'crOutside', 'crNegative']}
            on={setTarget}
          />
        )}
      </div>
      <div className="cr-line">
        {inspect ? <Inspect rgba={inspect} /> : <small>{t.crHint}</small>}
      </div>
    </>
  )
}
