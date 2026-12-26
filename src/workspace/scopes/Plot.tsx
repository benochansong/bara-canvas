import { useRef, useEffect } from 'react'
import type { Result } from '../../core/chroma/scopes/engine'
import type { Look, Plot, Range, Point } from '../../core/chroma/scopes/model'
import { draw, extent, type Cursor } from './chart'
import { useLabel } from './ui'
export function Chart({
  p,
  r,
  v,
  cursor,
  range,
  on,
  compare,
}: {
  p: Plot
  r: Result
  v: Look
  cursor?: Cursor
  range?: Range
  on?: (s: Range) => void
  compare?: Result
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    start = useRef<Point | undefined>(undefined),
    tr = useLabel()
  useEffect(() => {
    const c = canvas.current!,
      g = c.getContext('2d')!
    const paint = () => {
      const w = c.clientWidth,
        h = c.clientHeight,
        k = window.devicePixelRatio
      if (w < 4 || h < 4) return
      if (c.width !== Math.round(w * k) || c.height !== Math.round(h * k)) {
        c.width = Math.round(w * k)
        c.height = Math.round(h * k)
      }
      g.setTransform(k, 0, 0, k, 0, 0)
      draw(g, w, h, p, v, r, cursor, range, compare)
    }
    const obs = new ResizeObserver(paint)
    obs.observe(c)
    let scale: MediaQueryList
    function listen() {
      scale?.removeEventListener('change', listen)
      scale = matchMedia('(resolution: ' + window.devicePixelRatio + 'dppx)')
      scale.addEventListener('change', listen)
      paint()
    }
    listen()
    window.addEventListener('resize', paint)
    return () => {
      obs.disconnect()
      scale.removeEventListener('change', listen)
      window.removeEventListener('resize', paint)
    }
  }, [p, r, v, cursor, range, compare])
  return (
    <canvas
      ref={canvas}
      className="ss-chart"
      data-plot={p}
      aria-label={tr(p)}
      tabIndex={0}
      style={{
        position: 'static',
        width: '100%',
        height: '100%',
        minHeight: 0,
        display: 'block',
        touchAction: 'none',
      }}
      onPointerDown={(e) => {
        start.current = [e.nativeEvent.offsetX, e.nativeEvent.offsetY]
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerUp={(e) => {
        const c = e.currentTarget
        if (start.current)
          on?.(
            extent(c.clientWidth, c.clientHeight, p, v, r, start.current, [
              e.nativeEvent.offsetX,
              e.nativeEvent.offsetY,
            ]),
          )
        start.current = undefined
      }}
    />
  )
}
