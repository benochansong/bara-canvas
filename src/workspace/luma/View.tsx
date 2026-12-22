import { useState, useRef } from 'react'
import { Picture, useLang } from '../channels/ui'
import type { Image } from '../../engines/channels/png'
import type { Point } from '../../engines/channels/edit'
import type { Size } from '../../core/types/geometry'
export function View({
  image,
  size,
  onMove,
  onPick,
  pan = false,
  draw,
  brush = 0,
  marks = [],
  overlay,
}: {
  image?: Image
  size: Size
  onMove?: (p: Point) => void
  onPick?: (p: Point) => void
  pan?: boolean
  draw?: (points: Point[]) => void
  brush?: number
  marks?: Point[][]
  overlay?: React.ReactNode
}) {
  const [zoom, set] = useState(0),
    l = useLang()
  const origin = useRef<number[]>([]),
    [cursor, move] = useState<Point>(),
    [path, trace] = useState<Point[]>([])
  const point = (e: React.PointerEvent) => {
    const b = e.currentTarget.getBoundingClientRect()
    return {
      x: ((e.clientX - b.left) * size.width) / b.width,
      y: ((e.clientY - b.top) * size.height) / b.height,
      pressure: e.pointerType === 'pen' ? e.pressure : 1,
    }
  }
  const [aspect, ratio] = useState(1)
  const box = useRef<HTMLDivElement>(null)
  const resize = (el: HTMLDivElement | null) => {
    if (!el) return
    const r = new ResizeObserver(([e]) => {
      if (e) ratio(e.contentRect.width / Math.max(1, e.contentRect.height))
    })
    r.observe(el)
    return () => r.disconnect()
  }
  return (
    <>
      <div className="lu-frame" ref={resize}>
        <div ref={box} className="ch-scroll">
          {image && (
            <div
              className="ch-paper lu-paper"
              style={{
                cursor: pan ? 'grab' : 'crosshair',
                width: zoom
                  ? size.width * zoom
                  : size.width / size.height >= aspect
                    ? '100%'
                    : 'auto',
                height: zoom
                  ? size.height * zoom
                  : size.width / size.height >= aspect
                    ? 'auto'
                    : '100%',
                aspectRatio: size.width / size.height,
              }}
              onPointerDown={(e) => {
                const b = box.current!
                e.currentTarget.setPointerCapture(e.pointerId)
                const p = point(e)
                if (pan || e.button === 1 || e.altKey) {
                  origin.current = [e.clientX, e.clientY, b.scrollLeft, b.scrollTop]
                  return
                }
                if (e.button !== 0) return
                if (draw) trace([p])
                else onPick?.(p)
              }}
              onPointerMove={(e) => {
                const p = point(e)
                move(p)
                onMove?.(p)
                if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
                if (origin.current.length) {
                  const [x, y, u, v] = origin.current
                  box.current!.scrollTo(u! + x! - e.clientX, v! + y! - e.clientY)
                } else if (draw && path.length) trace((old) => [...old, p])
              }}
              onPointerUp={() => {
                if (draw && path.length) draw(path)
                trace([])
                origin.current = []
              }}
              onPointerLeave={() => move(undefined)}
              onPointerCancel={() => {
                trace([])
                origin.current = []
              }}
            >
              <Picture image={image} />
              <svg viewBox={'0 0 ' + size.width + ' ' + size.height}>
                {overlay}
                {draw &&
                  [...marks, path].map((a, i) =>
                    a.length ? (
                      <polyline
                        key={i}
                        points={[a[0]!, ...a].map((p) => p.x + ',' + p.y).join(' ')}
                        stroke="#62e2ff"
                        strokeWidth={brush}
                        fill="none"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity=".48"
                      />
                    ) : null,
                  )}
                {cursor && draw && (
                  <circle
                    cx={cursor.x}
                    cy={cursor.y}
                    r={brush / 2}
                    fill="none"
                    stroke="white"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </svg>
            </div>
          )}
        </div>
      </div>
      <div className="ch-row lu-zoom">
        {[0, 0.125, 0.25, 0.5, 1, 2, 4, 8, 16].map((n) => (
          <button key={n} aria-pressed={zoom === n} onClick={() => set(n)}>
            {n ? n * 100 + '%' : l('Fit', '맞춤')}
          </button>
        ))}
        <small>{l('Alt + drag to pan', 'Alt + 끌어 이동')}</small>
      </div>
    </>
  )
}
