import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { pixels, combine, type Mask } from '../../engines/selection/mask'
import { raster } from '../../engines/lasso/raster'
import { bounds } from '../../engines/transform/matrix'
import { expand } from '../../engines/render/regions'
import { patch, edit, error, usePatch } from '../../stores/patch'
import type { Point, Size } from '../../core/types/geometry'
import { paint, type Display } from './preview'
import { useText } from '../../i18n'
export type View = Display & {
  tool:
    | 'ptBrush'
    | 'ptErase'
    | 'ptLasso'
    | 'ptPolygonLasso'
    | 'ptProtect'
    | 'ptUnprotect'
    | 'hand'
    | 'zoom'
  size: number
  zoom: number
  pan: Point
  hold: boolean
}
export const view: View = {
  view: 'ptPair',
  tool: 'ptBrush',
  size: 30,
  zoom: 0,
  pan: { x: 0, y: 0 },
  overlay: true,
  opacity: 45,
  protect: true,
  highlight: false,
  low: false,
  split: 0.5,
  swap: false,
  hold: false,
}
export type SetView = (p: Partial<View>) => void
function stroke(size: Size, path: Point[], diameter: number) {
  const r = diameter / 2,
    b = expand(bounds(path), r + 1)
  const tiles = new Map<number, Uint8Array>()
  function dab(p: Point) {
    for (let y = Math.max(0, Math.floor(p.y - r)); y < Math.min(size.height, p.y + r + 1); y++)
      for (let x = Math.max(0, Math.floor(p.x - r)); x < Math.min(size.width, p.x + r + 1); x++) {
        if ((x + 0.5 - p.x) ** 2 + (y + 0.5 - p.y) ** 2 > r * r) continue
        const k = (y >>> 8) * 32 + (x >>> 8)
        let t = tiles.get(k)
        if (!t) {
          t = new Uint8Array(65536)
          tiles.set(k, t)
        }
        t[(y & 255) * 256 + (x & 255)] = 255
      }
  }
  dab(path[0]!)
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!,
      b = path[i]!,
      n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / Math.max(0.5, r * 0.35))
    for (let j = 1; j <= n; j++)
      dab({ x: a.x + ((b.x - a.x) * j) / n, y: a.y + ((b.y - a.y) * j) / n })
  }
  return pixels(
    size,
    b,
    (x, y) => tiles.get((y >>> 8) * 32 + (x >>> 8))?.[(y & 255) * 256 + (x & 255)] ?? 0,
  )
}
export function mark(m: Mask, tool: View['tool'], alt: boolean) {
  const { draft: d } = patch()
  if (tool === 'ptProtect' || tool === 'ptUnprotect')
    edit({
      protection: combine(d.protection, m, alt !== (tool === 'ptUnprotect') ? 'subtract' : 'add'),
    })
  else {
    const remove = (alt !== (tool === 'ptErase')) !== !!d.invert
    edit({
      include: combine(d.include, m, remove ? 'subtract' : 'add'),
      exclude: combine(d.exclude, m, remove ? 'add' : 'subtract'),
    })
  }
}
export function Stage({
  v,
  set,
  side,
  scale,
}: {
  v: View
  set: SetView
  side: 'left' | 'right' | 'single'
  scale: (n: number) => void
}) {
  const t = useText(),
    host = useRef<HTMLDivElement>(null),
    ref = useRef<HTMLCanvasElement>(null)
  const { session: s, draft: d, results, choice, weak } = usePatch()
  const [size, resize] = useState({ width: 1, height: 1 }),
    [path, setPath] = useState<Point[]>([]),
    [cursor, move] = useState<Point>()
  const action = useRef<
    | {
        type: 'split' | 'pan' | 'paint'
        pan: Point
        x: number
        y: number
        alt: boolean
        points: Point[]
      }
    | undefined
  >(undefined)
  const doc = s?.tab.doc ?? size,
    z =
      v.zoom ||
      Math.max(0.01, Math.min((size.width - 20) / doc.width, (size.height - 20) / doc.height))
  const x = (size.width - doc.width * z) / 2 + v.pan.x,
    y = (size.height - doc.height * z) / 2 + v.pan.y
  const mode = v.hold
    ? 'ptOriginal'
    : side === 'single'
      ? v.view
      : (side === 'left') !== v.swap
        ? 'ptOriginal'
        : 'ptResult'
  useLayoutEffect(() => {
    const el = host.current!,
      observer = new ResizeObserver(() =>
        resize({ width: el.clientWidth, height: el.clientHeight }),
      )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    scale(z)
  }, [z, scale])
  useEffect(() => {
    const a = ref.current
    if (!a || !s) return
    const factor = Math.min(1, Math.sqrt(1600000 / (size.width * size.height)))
    a.width = Math.max(1, Math.round(size.width * factor))
    a.height = Math.max(1, Math.round(size.height * factor))
    const frame = requestAnimationFrame(() => {
      try {
        paint(
          a,
          s.snapshot,
          { x: -x / z, y: -y / z, width: size.width / z, height: size.height / z },
          results[choice],
          d,
          { ...v, view: mode, weak },
        )
      } catch (e) {
        error(e)
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [s, d, results, choice, v, weak, mode, x, y, z, size])
  function position(e: PointerEvent) {
    const r = host.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left - x) / z, y: (e.clientY - r.top - y) / z }
  }
  function finish(points: Point[], alt: boolean) {
    try {
      if (v.tool === 'ptLasso' || v.tool === 'ptPolygonLasso') {
        if (points.length > 2)
          mark(
            raster(
              doc,
              points.map((p) => ({ ...p, k: 'line' })),
              { aa: false, rule: 'evenodd', radius: 0 },
            ),
            v.tool,
            alt,
          )
      } else if (points.length) mark(stroke(doc, points, v.size), v.tool, alt)
    } catch (e) {
      error(e)
    }
    setPath([])
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    e.currentTarget.focus()
    const p = position(e),
      r = e.currentTarget.getBoundingClientRect(),
      ratio =
        v.view === 'ptVertical' ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height
    const split =
      (v.view === 'ptVertical' || v.view === 'ptHorizontal') && Math.abs(ratio - v.split) < 0.015
    if (!split && v.tool === 'zoom') {
      set({ zoom: Math.max(0.01, Math.min(32, z * (e.altKey ? 0.67 : 1.5))) })
      return
    }
    if (!split && v.tool === 'ptPolygonLasso') {
      if (path.length > 2 && Math.hypot(p.x - path[0]!.x, p.y - path[0]!.y) * z < 8)
        finish(path, e.altKey)
      else setPath([...path, p])
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    action.current = {
      type: split ? 'split' : v.tool === 'hand' ? 'pan' : 'paint',
      x: e.clientX,
      y: e.clientY,
      pan: v.pan,
      alt: e.altKey,
      points: [p],
    }
  }
  function drag(e: PointerEvent) {
    const a = action.current,
      p = position(e)
    move(p)
    if (!a) return
    if (a.type === 'split') {
      const r = host.current!.getBoundingClientRect()
      set({
        split: Math.max(
          0.01,
          Math.min(
            0.99,
            v.view === 'ptVertical'
              ? (e.clientX - r.left) / r.width
              : (e.clientY - r.top) / r.height,
          ),
        ),
      })
    } else if (a.type === 'pan')
      set({ pan: { x: a.pan.x + e.clientX - a.x, y: a.pan.y + e.clientY - a.y } })
    else {
      a.points.push(p)
      setPath(a.points.slice())
    }
  }
  const lasso = v.tool === 'ptLasso' || v.tool === 'ptPolygonLasso'
  return (
    <div
      className="pt-stage"
      tabIndex={0}
      aria-label={t[mode]}
      ref={host}
      onPointerDown={down}
      onPointerMove={drag}
      onPointerLeave={() => move(undefined)}
      onPointerUp={(e) => {
        const a = action.current
        if (a?.type === 'paint') finish([...a.points, position(e)], a.alt)
        action.current = undefined
      }}
      onPointerCancel={() => {
        action.current = undefined
        setPath([])
      }}
      onDoubleClick={(e) => {
        if (v.tool === 'ptPolygonLasso') finish(path, e.altKey)
      }}
      onKeyDown={(e) => {
        if (!path.length) return
        if (e.key === 'Backspace') setPath(path.slice(0, -1))
        else if (e.key === 'Enter') finish(path, e.altKey)
        else if (e.key === 'Escape') {
          setPath([])
          action.current = undefined
        } else return
        e.preventDefault()
        e.stopPropagation()
      }}
      onWheel={(e) => set({ zoom: Math.max(0.01, Math.min(32, z * Math.exp(-e.deltaY * 0.001))) })}
    >
      <canvas ref={ref} />
      <svg width="100%" height="100%">
        {mode === 'ptVertical' && (
          <line
            x1={size.width * v.split}
            x2={size.width * v.split}
            y1={0}
            y2={size.height}
            stroke="white"
            strokeWidth={2}
          />
        )}
        {mode === 'ptHorizontal' && (
          <line
            x1={0}
            x2={size.width}
            y1={size.height * v.split}
            y2={size.height * v.split}
            stroke="white"
            strokeWidth={2}
          />
        )}
        <g
          transform={'translate(' + x + ',' + y + ') scale(' + z + ')'}
          fill="none"
          stroke={v.tool === 'ptProtect' || v.tool === 'ptUnprotect' ? '#ff5252' : '#39d98a'}
        >
          {path.length > 0 && (
            <polyline
              points={[...path, ...(lasso && cursor ? [cursor] : [])]
                .map((q) => q.x + ',' + q.y)
                .join(' ')}
              strokeWidth={lasso ? 1.5 / z : v.size}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity=".7"
            />
          )}
          {cursor && !lasso && v.tool !== 'hand' && v.tool !== 'zoom' && (
            <circle cx={cursor.x} cy={cursor.y} r={v.size / 2} strokeWidth={1.5 / z} />
          )}
        </g>
      </svg>
      <span>
        {t[mode]}
        {mode === 'ptResult' && results[choice] ? ' · ' + t[results[choice]!.quality] : ''}
      </span>
    </div>
  )
}
