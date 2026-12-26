import { Markers } from '../chroma/Inspector'
import { ChannelOverlay } from '../channels/Panel'
import { previewDoc, useAdjust } from '../adjust/session'
import { Overlay } from '../adjust/Overlay'
import { brushOverlay } from '../../engines/brush/tools'
import { usePaintPreview } from '../../services/brush'
import { useLayoutEffect, useRef, useState } from 'react'
import type { RasterDocument } from '../../core/document/model'
import type { Layer } from '../../core/layer/model'
import type { Point } from '../../core/types/geometry'
import { Canvas2DRenderer } from '../../engines/render/canvas'
import { RenderEngine } from '../../engines/render/engine'
import { useDisplay } from '../../stores/display'
import {
  documentPoint,
  previewView,
  origin,
  screenToViewport,
  getVisibleDocumentBounds,
  type View,
} from '../../engines/render/coordinates'
import { useSize } from '../../hooks/useSize'
import { useMove } from '../../engines/transform/session'
import { useWorkspace, displayDoc, type Tab } from '../../stores/workspace'
import { useText } from '../../i18n'

interface Props {
  session: string
  live?: Tab
  doc: RasterDocument
  view?: View
  layer?: Layer
  navigatorView?: View
}
export function Canvas({ session, doc: base, view, layer, navigatorView, live }: Props) {
  const draft = useMove((s) =>
    live && s.active?.source.session === session ? s.active.draft.doc : undefined,
  )
  const frame = usePaintPreview((s) => (live && s.frame?.source === live.doc ? s.frame : undefined))
  const outside = useMove((s) => live && s.active?.source.session === session && s.active.outside)
  const edit = draft ?? frame?.doc
  const actual =
    live && edit
      ? displayDoc({
          ...live,
          doc: edit,
          clipPreview: outside ? { id: edit.activeLayerId, mode: 'cxOutside' } : live.clipPreview,
        })
      : base
  const adjustments = useAdjust((s) => (live && live.session === s.session ? s : undefined))
  const doc = previewDoc(actual, adjustments)
  const ref = useRef<HTMLCanvasElement>(null)
  const area = useSize(ref)
  const { resize, zoom, pan, temporaryHand, tool, area: viewport } = useWorkspace()
  const drag = useRef<{ pointer: number; start: Point; pan: Point } | null>(null)
  const [error, setError] = useState(false)
  const t = useText()
  const hand = temporaryHand || tool === 'hand'
  const settings = useDisplay()
  const preview = previewView(doc, area)
  const engine = useRef<RenderEngine | null>(null)
  const [epoch, retry] = useState(0)
  const navDrag = useRef<Point | null>(null)
  const isStage = !!view
  useLayoutEffect(() => {
    if (isStage && area.width && area.height) resize(area)
  }, [area, resize, isStage])
  useLayoutEffect(() => {
    const canvas = ref.current!
    const instance = new RenderEngine(new Canvas2DRenderer(), canvas)
    engine.current = instance
    function lost(e: Event) {
      e.preventDefault()
      if (isStage) usePaintPreview.getState().frame?.cancel()
      setError(true)
    }
    function restore() {
      instance.reset()
      retry((v) => v + 1)
    }
    canvas.addEventListener('contextlost', lost)
    canvas.addEventListener('contextrestored', restore)
    return () => {
      instance.dispose()
      engine.current = null
      canvas.removeEventListener('contextlost', lost)
      canvas.removeEventListener('contextrestored', restore)
    }
  }, [session, isStage])
  useLayoutEffect(() => {
    if (!area.width || !area.height) return
    engine.current?.request(
      {
        session,
        doc,
        view: view ?? previewView(doc, area),
        area,
        dpr: area.dpr,
        layer,
        settings,
        target: view ? 'stage' : layer ? 'thumbnail' : 'navigator',
      },
      (error) => {
        if (error) frame?.cancel()
        setError(!!error)
      },
    )
  }, [area, doc, view, layer, settings, frame, epoch, session])
  useLayoutEffect(() => {
    const canvas = ref.current!
    if (!isStage && !navigatorView) return
    function wheel(e: WheelEvent) {
      e.preventDefault()
      const rect = canvas.getBoundingClientRect()
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? area.height : 1)
      const current = useWorkspace.getState()
      const z = current.tabs.find((tab) => tab.doc.id === current.activeId)?.view.zoom
      if (z)
        zoom(
          z * Math.exp(-Math.max(-400, Math.min(400, delta)) * 0.002),
          !isStage || useDisplay.getState().wheel === 'center'
            ? undefined
            : screenToViewport({ x: e.clientX, y: e.clientY }, rect, area),
        )
    }
    canvas.addEventListener('wheel', wheel, { passive: false })
    return () => canvas.removeEventListener('wheel', wheel)
  }, [zoom, isStage, area, navigatorView])
  function navigate(x: number, y: number, down = false) {
    if (!navigatorView) return
    const point = documentPoint({ x, y }, doc, area, preview)
    if (down) {
      const r = getVisibleDocumentBounds(doc, viewport, navigatorView)
      const inside =
        point.x >= r.x && point.y >= r.y && point.x <= r.x + r.width && point.y <= r.y + r.height
      navDrag.current = inside
        ? {
            x: point.x - doc.width / 2 + navigatorView.pan.x / navigatorView.zoom,
            y: point.y - doc.height / 2 + navigatorView.pan.y / navigatorView.zoom,
          }
        : null
    }
    point.x -= navDrag.current?.x ?? 0
    point.y -= navDrag.current?.y ?? 0
    pan({
      x: (doc.width / 2 - point.x) * navigatorView.zoom,
      y: (doc.height / 2 - point.y) * navigatorView.zoom,
    })
  }
  const offset = origin(doc, area, preview)
  const corner = navigatorView && getVisibleDocumentBounds(doc, viewport, navigatorView)
  return (
    <>
      <canvas
        ref={ref}
        aria-label={layer?.name ?? doc.name}
        className={
          view
            ? hand
              ? 'hand'
              : brushOverlay(tool) || tool === 'patchTool'
                ? 'paint-canvas'
                : tool === 'quick' || tool === 'wand' || tool === 'lasso' || tool === 'marquee'
                  ? 'sel-cursor'
                  : 'magnify'
            : navigatorView
              ? 'nav-canvas'
              : ''
        }
        onPointerDown={(e) => {
          if (e.button !== 0) return
          if (navigatorView) {
            e.currentTarget.setPointerCapture(e.pointerId)
            navigate(e.nativeEvent.offsetX, e.nativeEvent.offsetY, true)
          }
          if (
            !view ||
            ((brushOverlay(tool) ||
              tool === 'patchTool' ||
              tool === 'quick' ||
              tool === 'wand' ||
              tool === 'lasso' ||
              tool === 'marquee' ||
              tool === 'measureTool') &&
              !temporaryHand)
          )
            return
          if (hand) {
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = {
              pointer: e.pointerId,
              start: { x: e.clientX, y: e.clientY },
              pan: view.pan,
            }
          } else
            zoom(e.altKey ? 'out' : 'in', {
              x: e.nativeEvent.offsetX,
              y: e.nativeEvent.offsetY,
            })
        }}
        onPointerMove={(e) => {
          if (navigatorView && e.currentTarget.hasPointerCapture(e.pointerId))
            navigate(e.nativeEvent.offsetX, e.nativeEvent.offsetY)
          const last = drag.current
          if (last && last.pointer === e.pointerId)
            pan({
              x: last.pan.x + e.clientX - last.start.x,
              y: last.pan.y + e.clientY - last.start.y,
            })
        }}
        onLostPointerCapture={() => {
          drag.current = null
        }}
      />
      {view && live && <Markers tab={live} view={view} area={area} />}
      {view && live && !adjustments && <ChannelOverlay tab={live} view={view} area={area} />}
      {view && live && adjustments && !temporaryHand && (
        <Overlay tab={live} area={area} view={view} />
      )}
      {corner && navigatorView && (
        <div
          className="nav-mask"
          style={{
            left: offset.x,
            top: offset.y,
            width: doc.width * preview.zoom,
            height: doc.height * preview.zoom,
          }}
        >
          <div
            style={{
              left: corner.x * preview.zoom,
              top: corner.y * preview.zoom,
              width: corner.width * preview.zoom,
              height: corner.height * preview.zoom,
            }}
          />
        </div>
      )}
      {error && (
        <div className="render-error" role="alert">
          {t.canvasError}
        </div>
      )}
    </>
  )
}
