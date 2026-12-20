import { useState, useEffect } from 'react'
import { useAlign } from '../../stores/alignment'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { hits, targets } from '../../engines/transform/selection'
import { useMove, move } from '../../engines/transform/session'
import { pt, sub } from '../../engines/transform/matrix'
import { screenPoint, screenToDocument } from '../../engines/render/coordinates'
import { available, indexed } from '../../engines/precision/model'
import { measurementFactor, dist } from '../../engines/precision/math'
import { distances, type Feedback } from '../../engines/alignment/snap'
import { branchBox, middle } from '../../engines/alignment/bounds'
import type { Bounds, Point } from '../../core/types/geometry'
import { usePrecision } from '../../stores/precision'
export function SmartInk({ tab }: { tab: Tab }) {
  const { preview, feedback, config: c } = useAlign(),
    tool = useWorkspace((s) => s.tool),
    view = tab.view,
    area = useWorkspace((s) => s.area)
  const smart = useMove((s) => s.settings.smartGuides),
    extras = usePrecision((s) => s.prefs.extras)
  const [hover, set] = useState<Feedback>()
  useEffect(() => {
    if (tool !== 'move' || !tab.selected.length || !c.labels) return
    const stage = document.querySelector<HTMLElement>('.stage')!
    let frame = 0
    const { tree, leaves, ids, area: box } = targets(tab)
    if (!leaves.length) return
    function clear() {
      cancelAnimationFrame(frame)
      set(undefined)
    }
    function inspect(e: PointerEvent) {
      if (!e.altKey || e.buttons || move().dragging || move().active) {
        clear()
        return
      }
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const q = screenToDocument(
          pt(e.clientX, e.clientY),
          stage.getBoundingClientRect(),
          tab.doc,
          area,
          tab.view,
        )
        const l = hits(tab.doc.layers, q, c.threshold).find((v) => !ids.has(v.id))
        const other = l && branchBox(tree, l, { ...c, single: true })
        set({
          box,
          winners: [],
          hints: distances(
            box,
            [],
            tab.doc,
            other,
            indexed(available(tab.doc)).filter((g) => g.visible),
          ),
        })
      })
    }
    stage.addEventListener('pointermove', inspect)
    stage.addEventListener('pointerleave', clear)
    stage.addEventListener('pointerdown', clear, true)
    window.addEventListener('keyup', clear)
    window.addEventListener('blur', clear)
    return () => {
      clear()
      stage.removeEventListener('pointermove', inspect)
      stage.removeEventListener('pointerleave', clear)
      stage.removeEventListener('pointerdown', clear, true)
      window.removeEventListener('keyup', clear)
      window.removeEventListener('blur', clear)
    }
  }, [tab, area, tool, c])
  const key =
    tab.keyObject && tab.selected.includes(tab.keyObject)
      ? tab.doc.layers.find((l) => l.id === tab.keyObject)
      : undefined
  const active = feedback ?? hover
  if (!preview && (!extras || (!key && !active))) return null
  const map = (p: Point) => screenPoint(p, tab.doc, area, view),
    s = available(tab.doc),
    z = view.zoom
  const outline = (box: Bounds, color: string, id: string, width = 1.6) => {
    const a = map(box)
    return (
      <rect
        key={id}
        x={a.x}
        y={a.y}
        width={box.width * z}
        height={box.height * z}
        fill="none"
        stroke={color}
        strokeWidth={width}
      />
    )
  }
  const boxes: Bounds[] = []
  const bad = new Set(preview?.hits.ids)
  const fixed = key ? targets({ doc: tab.doc, selected: [key.id] }) : undefined
  const keyBox = fixed?.leaves.length ? fixed.area : undefined
  const path = preview?.path
  return (
    <svg className="al-ink" aria-hidden width="100%" height="100%" opacity={c.opacity}>
      <defs>
        <marker
          id="al-arrow"
          orient="auto-start-reverse"
          markerWidth="6"
          markerHeight="6"
          refX="5"
          refY="3"
        >
          <path d="M0 0L5 3L0 6" fill="none" stroke={c.spacingColor} />
        </marker>
      </defs>
      {keyBox && (
        <>
          {outline(keyBox, c.keyColor, 'key', 3)}
          <text x={map(keyBox).x + 3} y={map(keyBox).y - 5} fontSize="17" fill={c.keyColor}>
            ◆
          </text>
        </>
      )}
      {path && (
        <polyline
          points={path
            .map((p) => {
              const q = map(p)
              return q.x + ',' + q.y
            })
            .join(' ')}
          fill="none"
          stroke={c.spacingColor}
          strokeDasharray="4 4"
        />
      )}
      {preview?.content && outline(preview.content, c.spacingColor, 'content')}
      {preview?.items.map((v) =>
        outline(v.box, v.roots.some((l) => bad.has(l.id)) ? c.collisionColor : c.keyColor, v.id),
      )}
      {active &&
        smart &&
        extras &&
        active.winners.map((w, i) => {
          const q = map(w.target),
            color =
              w.kind === 'center' ? c.centerColor : w.kind === 'gap' ? c.spacingColor : c.lineColor
          return (
            <g key={i}>
              {w.box && outline(w.box, color, 'target')}
              <circle cx={q.x} cy={q.y} r="4" fill={c.snapColor} stroke="#20252e" />
            </g>
          )
        })}
      {active &&
        (smart || hover) &&
        extras &&
        active.hints.map(({ from, to, kind }, i) => {
          const a = map(from),
            b = map(to),
            v = sub(to, from),
            u = s.mode === 'pixel' ? 'px' : s.unit
          const len = dist(
            pt(0, 0),
            pt(
              v.x * measurementFactor(s, tab.doc.resolution, u, tab.doc.width),
              v.y * measurementFactor(s, tab.doc.resolution, u, tab.doc.height),
            ),
          )
          if (!len || dist(a, b) < 1) return null
          const text = +len.toFixed(3) + ' ' + u
          const center = middle({ x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y })
          const width = text.length * c.font * 0.7 + 12,
            height = c.font + 8
          const r = {
            x: Math.min(area.width - width - 4, Math.max(4, center.x - width / 2)),
            y: Math.min(area.height - height - 2, Math.max(3, center.y - height - 5)),
            width,
            height,
          }
          const taken = () =>
            boxes.some(
              (q) =>
                q.x < r.x + r.width &&
                q.x + q.width > r.x &&
                q.y < r.y + r.height &&
                q.y + q.height > r.y,
            )
          if (taken()) r.y += height + 10
          if (taken() || r.y + r.height > area.height) return null
          boxes.push(r)
          return (
            <g key={i}>
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                markerStart="url(#al-arrow)"
                markerEnd="url(#al-arrow)"
                stroke={kind === 'gap' ? c.spacingColor : c.lineColor}
              />
              <rect {...r} rx={3} fill={c.labelColor} />
              <text
                x={r.x + width / 2}
                y={r.y + height / 2}
                dominantBaseline="central"
                textAnchor="middle"
                fontSize={c.font}
                fill={c.textColor}
              >
                {text}
              </text>
            </g>
          )
        })}
    </svg>
  )
}
