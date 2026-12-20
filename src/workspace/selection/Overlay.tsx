import { useLayoutEffect, useRef } from 'react'
import { useText } from '../../i18n'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { prefs, useSelection } from '../../stores/selection'
import { display } from '../../engines/selection/display'
import { interact } from '../../engines/selection/input'
import { active, cancel } from '../../services/selection'
import { screenPoint } from '../../engines/render/coordinates'
import './selection.css'
export function SelectionOverlay({ tab }: { tab: Tab }) {
  const rootRef = useRef<ShadowRoot | null>(null)
  const el = useRef<HTMLDivElement>(null),
    surfaces = useRef<CanvasRenderingContext2D[]>([]),
    t = useText()
  const state = useSelection(),
    area = useWorkspace((s) => s.area)
  const draft = state.draft?.session === tab.session ? state.draft : undefined
  const m = draft?.mask ?? tab.selectionMask?.pixels
  useLayoutEffect(() => {
    const host = el.current!
    const root = rootRef.current ?? (rootRef.current = host.attachShadow({ mode: 'closed' }))
    root.replaceChildren()
    // Keep the overlay separate from the artwork canvas.
    surfaces.current = Array.from({ length: 2 }, () => {
      const c = document.createElement('canvas')
      c.width = 0
      c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'
      root.appendChild(c)
      return c.getContext('2d')!
    })
    const cleanup = interact(host.parentElement!.querySelector('canvas')!)
    return () => {
      cleanup()
      for (const g of surfaces.current) g.canvas.width = 0
      root.replaceChildren()
    }
  }, [])
  useLayoutEffect(() => {
    if (!m && !draft && !surfaces.current[0]?.canvas.width) return
    return display(surfaces.current[0]!, surfaces.current[1]!, tab, area, state, m)
  }, [tab, area, state, m, draft])
  const p = draft?.point && screenPoint(draft.point, tab.doc, area, tab.view)
  const note = state.error
    ? t[state.error]
    : state.working
      ? t.selWork
      : m && !m.count
        ? t.selEmpty
        : m && m.peak < 128
          ? t.selLow
          : state.transform
            ? t.selDrag
            : ''
  return (
    <>
      <div
        className="sel-ink"
        ref={el}
        data-kind={m ? 'mask' : 'none'}
        data-revision={tab.doc.marquee?.revision}
      />
      {draft?.box && p && (
        <output
          className="sel-hud"
          style={{
            left: Math.max(0, Math.min(p.x + 14, area.width - 165)),
            top: Math.max(2, Math.min(p.y + 16, area.height - 35)),
          }}
        >
          {draft.label} {draft.box.width} × {draft.box.height} px{' '}
          {draft.clipped && t.selSizeWarning}
        </output>
      )}
      {note && (
        <div role="status" className="sel-note">
          {note}
          {(state.working || state.error) && <button onClick={cancel}>×</button>}
        </div>
      )}
    </>
  )
}
export function SelectionStats({ tab, small = false }: { tab: Tab; small?: boolean }) {
  const t = useText(),
    d = useSelection((s) => s.draft),
    m = active(tab),
    b = d?.box ?? m?.box
  if (!b) return null
  if (small)
    return (
      <>
        {t.selInfo} · {b.x}, {b.y} · {b.width} × {b.height} px
      </>
    )
  if (!m) return null
  const area = m.sum / 255
  return (
    <div className="sel-stats">
      <strong>
        {t.selInfo} · {b.width} × {b.height}
      </strong>
      <span>
        X {b.x} · Y {b.y} · {(b.width / (b.height || 1)).toFixed(3)}
      </span>
      <span>
        ⊕ {b.x + b.width / 2}, {b.y + b.height / 2} ·{' '}
        {((100 * area) / (m.width * m.height)).toFixed(2)}%
      </span>
      <span>
        {t.selPixels} · {m.count.toLocaleString()}
      </span>
      <span>
        {t.selArea} · {+area.toFixed(2)} px²
      </span>
      <span>
        {+(area * (25.4 / tab.doc.resolution) ** 2).toFixed(2)} mm² ·{' '}
        {+(area * (2.54 / tab.doc.resolution) ** 2).toFixed(3)} cm²
      </span>
      <span>
        {t.selFeather} {prefs().tool.feather} px · {t.selAA} {prefs().tool.aa ? '✓' : '–'}
      </span>
    </div>
  )
}
