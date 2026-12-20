import { useLayoutEffect, useRef, useState } from 'react'
import type { RasterDocument } from '../../core/document/model'
import type { Layer } from '../../core/layer/model'
import type { Point } from '../../core/types/geometry'
import { canvasRenderer } from '../../engines/render/canvas'
import { documentPoint, fit, origin, type View } from '../../engines/render/coordinates'
import { useSize } from '../../hooks/useSize'
import { useWorkspace } from '../../stores/workspace'
import { useText } from '../../i18n'

interface Props {
  doc: RasterDocument
  view?: View
  layer?: Layer
  navigatorView?: View
}
export function Canvas({ doc, view, layer, navigatorView }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const area = useSize(ref)
  const { resize, zoom, pan, temporaryHand, tool, area: viewport } = useWorkspace()
  const drag = useRef<{ pointer: number; start: Point; pan: Point } | null>(null)
  const [error, setError] = useState(false)
  const t = useText()
  const hand = temporaryHand || tool === 'hand'
  const preview = fit(doc, area, 0)
  const isStage = !!view
  useLayoutEffect(() => {
    if (isStage && area.width && area.height) resize(area)
  }, [area, resize, isStage])
  useLayoutEffect(() => {
    const canvas = ref.current!
    const draw = () => {
      try {
        canvasRenderer.draw(canvas, doc, view ?? fit(doc, area, 0), area, area.dpr, layer)
        setError(false)
      } catch {
        setError(true)
      }
    }
    const frame = requestAnimationFrame(draw)
    const lost = (event: Event) => {
      event.preventDefault()
      setError(true)
    }
    canvas.addEventListener('contextlost', lost)
    canvas.addEventListener('contextrestored', draw)
    return () => {
      cancelAnimationFrame(frame)
      canvas.removeEventListener('contextlost', lost)
      canvas.removeEventListener('contextrestored', draw)
    }
  }, [area, doc, view, layer])
  useLayoutEffect(() => {
    const canvas = ref.current!
    if (!isStage) return
    function wheel(e: WheelEvent) {
      e.preventDefault()
      const rect = canvas.getBoundingClientRect()
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? area.height : 1)
      const current = useWorkspace.getState()
      const z = current.tabs.find((tab) => tab.doc.id === current.activeId)?.view.zoom
      if (z)
        zoom(z * Math.exp(-Math.max(-400, Math.min(400, delta)) * 0.002), {
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        })
    }
    canvas.addEventListener('wheel', wheel, { passive: false })
    return () => canvas.removeEventListener('wheel', wheel)
  }, [zoom, isStage, area])
  function navigate(x: number, y: number) {
    if (!navigatorView) return
    const point = documentPoint({ x, y }, doc, area, preview)
    pan({
      x: (doc.width / 2 - point.x) * navigatorView.zoom,
      y: (doc.height / 2 - point.y) * navigatorView.zoom,
    })
  }
  const offset = origin(doc, area, preview)
  const corner = navigatorView && documentPoint({ x: 0, y: 0 }, doc, viewport, navigatorView)
  return (
    <>
      <canvas
        ref={ref}
        aria-label={layer?.name ?? doc.name}
        className={view ? (hand ? 'hand' : 'magnify') : navigatorView ? 'nav-canvas' : ''}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          if (navigatorView) {
            e.currentTarget.setPointerCapture(e.pointerId)
            navigate(e.nativeEvent.offsetX, e.nativeEvent.offsetY)
          }
          if (!view) return
          if (hand) {
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = {
              pointer: e.pointerId,
              start: { x: e.clientX, y: e.clientY },
              pan: view.pan,
            }
          } else
            zoom(view.zoom * (e.altKey ? 0.8 : 1.25), {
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
              width: (viewport.width * preview.zoom) / navigatorView.zoom,
              height: (viewport.height * preview.zoom) / navigatorView.zoom,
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
