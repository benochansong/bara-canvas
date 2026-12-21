import { useEffect, useRef, useState } from 'react'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { getTab } from '../../services/selection'
import {
  start,
  patch,
  update,
  compatible,
  closePatch,
  history,
  apply,
  change,
  edit,
  error,
  usePatch,
} from '../../stores/patch'
import { operation, shape } from '../../engines/selection/shapes'
import { at, combine, type Mode } from '../../engines/selection/mask'
import { raster } from '../../engines/lasso/raster'
import { contours } from '../../engines/selection/contours'
import { bounds } from '../../engines/transform/matrix'
import { transform as reset } from '../../engines/clone/mapping'
import { movedMask, transform } from '../../engines/patch/geometry'
import { screenToDocument, origin } from '../../engines/render/coordinates'
import type { Point } from '../../core/types/geometry'
import { showPanel } from '../layout/store'
import { Feedback } from './Panel'
import { useText } from '../../i18n'
import { ghost } from './preview'
import { intersection, bounds as frame } from '../../engines/render/regions'
export function PatchGuard() {
  useEffect(
    () =>
      useWorkspace.subscribe(() => {
        const s = patch().session
        if (s && !compatible(s)) closePatch(true, false)
      }),
    [],
  )
  return null
}
type Drag = {
  kind: 'select' | 'move' | 'patch'
  mode: Mode
  path: Point[]
  dx: number
  dy: number
  point: Point
}
export function PatchOverlay({ tab }: { tab: Tab }) {
  const t = useText(),
    ref = useRef<HTMLCanvasElement>(null),
    { session, draft, results, choice, armed } = usePatch()
  const area = useWorkspace((s) => s.area),
    [motion, setMotion] = useState<Drag>(),
    [before, toggle] = useState(false)
  useEffect(() => {
    const canvas = ref.current!.parentElement!.querySelector('canvas')!
    let drag: Drag | undefined,
      polygon: Drag | undefined,
      frame = 0
    function point(e: PointerEvent) {
      const t = getTab()!
      return screenToDocument(
        { x: e.clientX, y: e.clientY },
        canvas.getBoundingClientRect(),
        t.doc,
        useWorkspace.getState().area,
        t.view,
      )
    }
    function finish(g: Drag) {
      const {
        draft: { o, selection },
        session: s,
      } = patch()
      if (!s) return
      try {
        if (g.kind === 'select') {
          const rect = o.tool === 'selRect' || o.tool === 'selEllipse'
          const b = bounds(g.path)
          if ((rect && (!b.width || !b.height)) || (!rect && g.path.length < 3)) return
          const mask = rect
            ? shape(s.tab.doc, b, o.tool === 'selEllipse', o.aa)
            : raster(
                s.tab.doc,
                g.path.map((p) => ({ ...p, k: 'line' })),
                { aa: o.aa, radius: 0, rule: 'evenodd' },
              )
          edit({ selection: combine(selection, mask, g.mode), o: { ...o, ...reset() } }, false)
          if (o.aware && patch().draft.selection?.count) start(s.tab, true)
        } else if (g.kind === 'move' && selection)
          edit({ selection: movedMask(selection, { ...o, ...reset(), dx: g.dx, dy: g.dy }) }, false)
        else if (g.dx || g.dy) change({ dx: o.dx + g.dx, dy: o.dy + g.dy }, true)
      } catch (e) {
        error(e)
      }
    }
    function down(e: PointerEvent) {
      if (e.button !== 0 || useWorkspace.getState().temporaryHand) return
      if (!start()) return
      const p = point(e),
        {
          draft: { selection: m, o },
        } = patch()
      const inside = !!m && at(m, Math.floor(p.x), Math.floor(p.y)) > 0
      const mode = operation(o.operation, e.shiftKey, e.altKey)
      const kind =
        inside && !e.altKey && !polygon && o.operation === 'replace'
          ? o.tool === 'ptMoveMask'
            ? 'move'
            : 'patch'
          : 'select'
      const g: Drag = { kind, path: [p], point: p, mode, dx: 0, dy: 0 }
      e.preventDefault()
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      if (kind === 'select' && o.tool === 'ptPolygon') {
        if (polygon) {
          const a = polygon.path[0]!
          if (
            e.detail >= 2 ||
            (polygon.path.length > 2 && Math.hypot(p.x - a.x, p.y - a.y) * getTab()!.view.zoom < 7)
          ) {
            finish(polygon)
            polygon = undefined
          } else polygon.path.push(p)
        } else polygon = g
        setMotion(polygon ? { ...polygon } : undefined)
        return
      }
      drag = g
      canvas.setPointerCapture(e.pointerId)
      setMotion({ ...g })
    }
    function move(e: PointerEvent) {
      const g = drag ?? polygon
      if (!g) return
      const t = getTab()!,
        p = point(e),
        a = g.path[0]!,
        { tool } = patch().draft.o
      g.point = p
      if (drag) {
        const r = canvas.getBoundingClientRect(),
          dx = e.clientX - r.left,
          dy = e.clientY - r.top
        const scroll = (v: number, size: number) => (v < 12 ? 8 : v > size - 12 ? -8 : 0)
        const x = scroll(dx, r.width),
          y = scroll(dy, r.height)
        if (e.type === 'pointermove' && (x || y))
          useWorkspace.getState().pan({ x: t.view.pan.x + x, y: t.view.pan.y + y })
        if (g.kind === 'select') {
          if (tool === 'ptFree') g.path.push(p)
          else g.path = [a, p]
        } else {
          g.dx = Math.round(p.x - a.x)
          g.dy = Math.round(p.y - a.y)
          if (e.shiftKey) {
            if (Math.abs(g.dx) > Math.abs(g.dy)) g.dy = 0
            else g.dx = 0
          }
        }
      }
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0
          if (drag || polygon) setMotion({ ...g })
        })
    }
    function up(e: PointerEvent) {
      if (!drag) return
      move(e)
      finish(drag)
      drag = undefined
      setMotion(undefined)
    }
    function cancel() {
      drag = polygon = undefined
      setMotion(undefined)
    }
    function dbl() {
      if (polygon) {
        finish(polygon)
        cancel()
      }
    }
    function keys(e: KeyboardEvent) {
      if (
        (e.target as Element)?.closest?.('input,select,textarea,[contenteditable]') ||
        e.isComposing ||
        document.querySelector('dialog[open]')
      )
        return
      const v = e.key.toLowerCase(),
        ctrl = e.ctrlKey || e.metaKey
      if (v === 'escape') {
        if (drag || polygon) cancel()
        else closePatch()
      } else if (v === 'backspace' && polygon) {
        polygon.path.pop()
        if (!polygon.path.length) cancel()
        else setMotion({ ...polygon })
      } else if (v === 'enter') {
        if (polygon) dbl()
        else if (patch().armed) apply()
        else return
      } else if (ctrl && v === 't') {
        showPanel('ptPanel')
        requestAnimationFrame(() =>
          document.querySelector<HTMLInputElement>('.pt-panel input[min="-8192"]')?.focus(),
        )
      } else if (ctrl && v === 'z') {
        if (!history(e.shiftKey)) return
      } else if (v.startsWith('arrow') && start() && patch().draft.selection?.count) {
        const { o } = patch().draft,
          n = e.shiftKey ? 10 : 1
        change(
          {
            dx: o.dx + (v === 'arrowleft' ? -n : v === 'arrowright' ? n : 0),
            dy: o.dy + (v === 'arrowup' ? -n : v === 'arrowdown' ? n : 0),
          },
          true,
        )
      } else return
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    if (getTab()?.doc.marquee?.active) start()
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('pointercancel', cancel)
    canvas.addEventListener('dblclick', dbl)
    window.addEventListener('keydown', keys, true)
    return () => {
      cancelAnimationFrame(frame)
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', cancel)
      canvas.removeEventListener('dblclick', dbl)
      window.removeEventListener('keydown', keys, true)
    }
  }, [tab.session])
  useEffect(() => {
    const c = ref.current!,
      g = c.getContext('2d')!,
      m = draft.selection,
      z = tab.view.zoom,
      p = origin(tab.doc, area, tab.view)
    g.clearRect(0, 0, c.width, c.height)
    const o =
      motion && motion.kind !== 'select'
        ? { ...draft.o, dx: draft.o.dx + motion.dx, dy: draft.o.dy + motion.dy }
        : draft.o
    g.save()
    try {
      g.translate(p.x, p.y)
      g.scale(z, z)
      g.lineWidth = 1.5 / z
      if (m?.count && session) {
        const tr = transform(m.box, o),
          r = motion ? undefined : results[choice]
        if (!before && (armed || motion?.kind === 'patch')) {
          const b = intersection(frame(m), r?.box ?? tr.target)
          if (b.width && b.height) {
            const a = document.createElement('canvas'),
              scale = Math.min(1, (r ? 1600 : 440) / Math.max(b.width, b.height))
            a.width = Math.ceil(b.width * scale)
            a.height = Math.ceil(b.height * scale)
            ghost(a, session.snapshot, b, { ...draft, o }, r)
            g.drawImage(a, b.x, b.y, b.width, b.height)
          }
        }
        const lines = contours(m)
        for (const moved of [false, true]) {
          if (moved && !motion && !armed) continue
          g.strokeStyle = (o.mode === 'ptSource') === moved ? '#39d98a' : '#ffb84d'
          g.setLineDash(moved ? [5 / z, 3 / z] : [])
          g.beginPath()
          for (const [x, y, u, v] of lines) {
            const a = moved ? tr.forward(x, y) : { x, y },
              b = moved ? tr.forward(u, v) : { x: u, y: v }
            g.moveTo(a.x, a.y)
            g.lineTo(b.x, b.y)
          }
          g.stroke()
        }
        if (motion?.kind === 'patch') {
          const x = m.box.x + m.box.width / 2,
            y = m.box.y + m.box.height / 2
          g.beginPath()
          g.moveTo(x, y)
          g.lineTo(x + o.dx, y + o.dy)
          g.stroke()
        }
      }
      if (motion?.kind === 'select') {
        const b = bounds(motion.path)
        g.setLineDash([])
        g.strokeStyle = '#ffb84d'
        g.beginPath()
        if (o.tool === 'selRect') g.rect(b.x, b.y, b.width, b.height)
        else if (o.tool === 'selEllipse')
          g.ellipse(
            b.x + b.width / 2,
            b.y + b.height / 2,
            b.width / 2,
            b.height / 2,
            0,
            0,
            Math.PI * 2,
          )
        else {
          for (const a of motion.path) g.lineTo(a.x, a.y)
          g.lineTo(motion.point.x, motion.point.y)
          g.closePath()
        }
        g.stroke()
      }
    } catch {
      update({ message: 'hlFailed' })
    } finally {
      g.restore()
    }
  }, [area, tab, draft, results, choice, session, motion, armed, before])
  return (
    <>
      <canvas ref={ref} width={area.width} height={area.height} className="pt-overlay" />
      <div className="cl-info pt-feedback">
        {motion ? (
          <>
            {t[motion.kind === 'select' ? 'ptSelection' : 'ptDragging']} ·{' '}
            {Math.round(motion.point.x)}, {Math.round(motion.point.y)} · Δ {motion.dx}, {motion.dy}
          </>
        ) : (
          <Feedback />
        )}
        {armed && (
          <button
            onPointerDown={() => toggle(true)}
            onPointerLeave={() => toggle(false)}
            onPointerUp={() => toggle(false)}
          >
            {t.ptHold}
          </button>
        )}
      </div>
    </>
  )
}
