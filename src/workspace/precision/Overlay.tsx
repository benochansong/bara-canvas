import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useText } from '../../i18n'
import { type Tab, useWorkspace } from '../../stores/workspace'
import { useSize } from '../../hooks/useSize'
import { interact, type Context } from './interaction'
import { available, units, type Precision } from '../../engines/precision/model'
import { paint, type Feedback } from '../../engines/precision/draw'
import { composite } from '../../engines/render/compositor'
import { origin, previewView, getVisibleDocumentBounds } from '../../engines/render/coordinates'
import { usePrecision, settings, ui, configure, open } from '../../stores/precision'
import {
  commit,
  ranges,
  activeMark,
  copyMark,
  removeMarks,
  removeGuides,
} from '../../services/precision'
import './precision.css'
function Popup({ v, close, tab }: { v: Context; close: () => void; tab: Tab }) {
  const t = useText(),
    s = available(tab.doc),
    m = activeMark(s)
  useEffect(() => {
    function click(e: PointerEvent) {
      if (!(e.target as Element).closest('.prec-context')) close()
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('pointerdown', click, true)
    window.addEventListener('keydown', escape, true)
    return () => {
      window.removeEventListener('pointerdown', click, true)
      window.removeEventListener('keydown', escape, true)
    }
  }, [close])
  const item = (text: string, fn: () => void) => (
    <button
      key={text}
      onClick={() => {
        close()
        fn()
      }}
    >
      {text}
    </button>
  )
  return createPortal(
    <div
      className="prec-context"
      style={{
        left: Math.min(v.x, window.innerWidth - 230),
        top: Math.min(v.y, Math.max(8, window.innerHeight - 420)),
      }}
    >
      {v.kind === 'ruler' ? (
        <>
          <div>
            {units.map((unit) => item(unit, () => commit(tab, 'rulerSettings', { ...s, unit })))}
          </div>
          {item(t.rulerOrigin, () => open('rulerSettings'))}
          {item(t.precOriginReset, () =>
            commit(tab, 'rulerOrigin', { ...s, origin: { x: 0, y: 0 } }),
          )}
          {item(t.precNew, () => open('precNew'))}
          {item(t.precLayoutNew, () => open('precLayoutNew'))}
          {item(t.rulerSettings, () => open('rulerSettings'))}
          {item(t.scaleSettings, () => open('scaleSettings'))}
          {item('✓ ' + t.precRulers, () => configure({ rulers: false }))}
        </>
      ) : v.kind === 'guide' ? (
        <>
          {item(t.guideEdit, () => open('guideEdit'))}
          {item(t.guideDelete, () => removeGuides(tab, settings().selected))}
        </>
      ) : (
        m && (
          <>
            {item(t.precCopy, () => void copyMark(tab, m))}
            {item(t.precUnit, () => open('rulerSettings'))}
            {item(t.measureEdit, () => open('measureEdit'))}
            {m.kind !== 'area' && item(t.dimensionCreate, () => open('dimensionCreate'))}
            {item(t.measureDelete, () => removeMarks(tab, m.id))}
            {item(t.precDelete, () => removeMarks(tab))}
          </>
        )
      )}
    </div>,
    document.body,
  )
}
export function Overlay({ tab, preview = false }: { tab: Tab; preview?: boolean }) {
  const rootRef = useRef<ShadowRoot | null>(null)
  const ref = useRef<HTMLDivElement>(null),
    area = useSize(ref)
  const [context, show] = useState<Context>()
  const tool = useWorkspace((s) => (preview ? undefined : s.tool)),
    mode = usePrecision((s) => (preview ? undefined : s.mode))
  const t = useText()
  useLayoutEffect(() => {
    if (!area.width || !area.height) return
    const host = ref.current!,
      root = rootRef.current ?? (rootRef.current = host.attachShadow({ mode: 'closed' }))
    const canvas = (root.firstChild ??
      root.appendChild(document.createElement('canvas'))) as HTMLCanvasElement
    const { doc } = tab,
      view = preview ? previewView(doc, area) : tab.view,
      s = available(doc)
    const { layer, mask } = ranges(tab)
    const feedback: Feedback = {
      ranges: [...(layer ? [layer] : []), ...(mask ? [mask] : [])],
      controls: !preview && tool !== 'measureTool',
    }
    let frame = 0,
      local: Precision | undefined,
      alpha: HTMLCanvasElement | undefined
    function draw() {
      frame = 0
      const { prefs: base, mark, selected, draft, sheet, draftPpi, draftPrefs } = settings()
      const prefs = draft && draftPrefs ? draftPrefs : base
      const p = local ?? draft ?? s
      const f = preview
        ? {
            ...prefs,
            rulers: false,
            auto: false,
            pixels: false,
            marks: false,
            extras: true,
            grid: prefs.navGrid,
            guides: prefs.navGuides,
          }
        : draft || local
          ? {
              ...prefs,
              extras: true,
              guides: true,
              grid: sheet === 'gridSettings' || prefs.grid,
              marks: true,
              rulers: sheet === 'rulerSettings' || prefs.rulers,
            }
          : prefs
      if (
        !f.rulers &&
        !(
          f.extras &&
          (f.grid ||
            f.pixels ||
            (f.auto && view.zoom * 100 >= f.pixelZoom) ||
            (f.guides && (p.guides.length || p.print.enabled)) ||
            (f.marks && p.marks.length))
        )
      ) {
        if (canvas.width) canvas.width = canvas.height = 0
        return
      }
      const w = Math.round(area.width * area.dpr),
        h = Math.round(area.height * area.dpr)
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        canvas.style.cssText = 'width:100%;height:100%;display:block'
      }
      const c = canvas.getContext('2d')!
      c.setTransform(w / area.width, 0, 0, h / area.height, 0, 0)
      if (f.grid && p.grid.back && !alpha) {
        alpha = document.createElement('canvas')
        alpha.width = area.width
        alpha.height = area.height
        const ctx = alpha.getContext('2d')!,
          o = origin(doc, area, view)
        ctx.translate(o.x, o.y)
        ctx.scale(view.zoom, view.zoom)
        composite(ctx, doc, undefined, getVisibleDocumentBounds(doc, area, view))
      }
      paint(
        c,
        draft && draftPpi ? { ...doc, resolution: draftPpi } : doc,
        area,
        view,
        p,
        f,
        { ...feedback, mark, selected },
        alpha,
      )
    }
    function queue() {
      if (!frame) frame = requestAnimationFrame(draw)
    }
    const detach = preview
      ? undefined
      : interact(
          host.parentElement!,
          tab,
          area,
          feedback,
          (v) => {
            local = v
            queue()
          },
          show,
        )
    const off = usePrecision.subscribe(queue)
    draw()
    return () => {
      off()
      detach?.()
      cancelAnimationFrame(frame)
      if (alpha) alpha.width = alpha.height = 0
    }
  }, [area, tab, preview, tool, mode, t])
  useLayoutEffect(
    () => () => {
      if (!preview) ui({ draft: undefined, selected: [], mark: undefined, sheet: undefined })
    },
    [preview],
  )
  return (
    <>
      <div ref={ref} className="precision-ink" aria-hidden />
      {context && <Popup v={context} close={() => show(undefined)} tab={tab} />}
    </>
  )
}
