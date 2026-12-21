import { useLayoutEffect, useMemo, useState, useRef, type PointerEvent } from 'react'
import { ZoomIn, ZoomOut } from 'lucide-react'
import { useText } from '../../i18n'
import { useModify, update } from '../../stores/modify'
import { schedule } from '../../services/modify'
import { views, compare } from '../../engines/modify/settings'
import { pixel } from '../../engines/modify/preview'
import { sample } from '../../engines/magnetic/source'
import { initial } from '../../engines/magnetic/settings'
import { contours } from '../../engines/selection/contours'
import { Choice } from '../color/Controls'
import { Slider } from '../color/Slider'
export function Preview() {
  const t = useText(),
    v = useModify(),
    doc = v.tab!.doc,
    old = v.matte ? undefined : doc.marquee?.active
  const ref = useRef<HTMLCanvasElement>(null),
    drag = useRef<'split' | { x: number; y: number } | null>(null)
  const [size, resize] = useState<[number, number]>([1, 1]),
    [pan, move] = useState({ x: 0, y: 0 }),
    [zoom, set] = useState(0),
    [split, divide] = useState(0.5)
  const raw = useMemo(() => {
    const scale = Math.max(1, Math.ceil(Math.max(doc.width, doc.height) / 2048))
    return {
      scale,
      src: sample(
        doc,
        { ...initial, source: v.matte ? 'mgRendered' : 'mgAll', effects: true },
        { x: 0, y: 0, width: Math.ceil(doc.width / scale), height: Math.ceil(doc.height / scale) },
        scale,
      ),
    }
  }, [doc, v.matte])
  const { view, plan: p, compare: c, result, preview, original, seeds } = v
  const pair = c === 'moPair',
    vertical = c === 'moSplitX',
    horizontal = c === 'moSplitY'
  const w = size[0]!,
    h = size[1]!,
    pw = pair ? w / 2 : w
  const z = zoom || Math.max(0.001, Math.min((pw - 20) / doc.width, (h - 20) / doc.height)),
    left = (pw - doc.width * z) / 2 + pan.x,
    top = (h - doc.height * z) / 2 + pan.y
  const before = original || !preview || view === 'moOriginal'
  useLayoutEffect(() => {
    const el = ref.current!,
      ob = new ResizeObserver(() => resize([el.clientWidth, el.clientHeight]))
    ob.observe(el)
    return () => ob.disconnect()
  }, [])
  useLayoutEffect(() => {
    if (w < 2 || h < 2) return
    const canvas = ref.current!,
      g = canvas.getContext('2d')!,
      s = result?.selection,
      layer = result?.layer
    canvas.width = w
    canvas.height = h
    const image = g.createImageData(w, h),
      a = image.data
    for (let j = 0; j < h; j++) {
      const y = Math.floor((j + 0.5 - top) / z)
      if (y < 0 || y >= doc.height) continue
      for (let i = 0; i < w; i++) {
        const x = Math.floor((i + 0.5 - (i >= pw ? pw : 0) - left) / z)
        if (x < 0 || x >= doc.width) continue
        const orig =
          before || (pair && i < pw) || (vertical && i < w * split) || (horizontal && j < h * split)
        const useLayer = !orig && layer
        pixel(
          a,
          (j * w + i) * 4,
          useLayer || raw.src,
          useLayer ? 1 : raw.scale,
          x,
          y,
          orig && (view === 'moDifference' || view === 'moTrimap') ? 'moBW' : view,
          p.cut,
          old,
          orig ? old : (s?.mask ?? old),
          orig ? undefined : s?.guide,
        )
      }
    }
    const draw = (phase: number) => {
      g.putImageData(image, 0, 0)
      for (const second of [false, true]) {
        if (!second && !pair && !vertical && !horizontal) continue
        const dx = pair && second ? pw : 0
        g.save()
        g.beginPath()
        const sx = pair ? pw : vertical ? w * split : 0,
          sy = horizontal ? h * split : 0
        if (second) g.rect(sx, sy, w - sx, h - sy)
        else g.rect(0, 0, sx || w, sy || h)
        g.clip()
        const m = before || !second ? old : (s?.mask ?? old)
        if (m && view === 'moAnts') {
          g.beginPath()
          for (const [x, y, u, r] of contours(m)) {
            g.moveTo(dx + left + x * z, top + y * z)
            g.lineTo(dx + left + u * z, top + r * z)
          }
          g.lineWidth = 1.4
          g.strokeStyle = '#10131a'
          g.stroke()
          g.strokeStyle = 'white'
          g.setLineDash([4, 4])
          g.lineDashOffset = phase
          g.stroke()
          g.setLineDash([])
        }
        for (const seed of seeds.slice(-500)) {
          if (!(seed.back ? p.background : p.seeds)) continue
          g.beginPath()
          g.arc(dx + left + seed.x * z, top + seed.y * z, 3, 0, Math.PI * 2)
          g.fillStyle = seed.back ? '#ff637a' : '#42e6a4'
          g.strokeStyle = '#10131a'
          g.fill()
          g.stroke()
        }
        g.restore()
      }
      if (pair || vertical || horizontal) {
        g.fillStyle = 'white'
        g.fillRect(
          pair ? pw : vertical ? w * split : 0,
          horizontal ? h * split : 0,
          horizontal ? w : 1.5,
          horizontal ? 1.5 : h,
        )
      }
    }
    draw(0)
    if (view === 'moAnts') {
      let phase = 0
      const id = setInterval(() => draw(++phase), 120)
      return () => clearInterval(id)
    }
  }, [
    w,
    h,
    pw,
    z,
    left,
    top,
    raw,
    old,
    view,
    split,
    vertical,
    horizontal,
    pair,
    result,
    before,
    doc,
    seeds,
    p,
  ])
  function point(e: PointerEvent) {
    const b = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - b.x, y: e.clientY - b.y }
  }
  const scale = (n: number) => {
    set(n)
    if (!n) move({ x: 0, y: 0 })
  }
  return (
    <>
      <div className="mo-tools">
        <Choice
          label="moView"
          keys={v.matte ? ['moTransparent', 'moBlackBg', 'moWhiteBg', 'moImage'] : views}
          value={view}
          on={(view) => (view === 'moTrimap' ? schedule({ view }) : update({ view }))}
        />
        <Choice label="moCompare" keys={compare} value={c} on={(compare) => update({ compare })} />
      </div>
      <div className="mo-stage">
        <canvas
          ref={ref}
          aria-label={t.moPreview}
          onWheel={(e) => scale(Math.min(16, Math.max(0.01, z * (e.deltaY < 0 ? 1.25 : 0.8))))}
          onPointerDown={(e) => {
            const pt = point(e)
            if (!v.matte && (e.altKey || e.shiftKey)) {
              const x = ((pt.x % pw) - left) / z,
                y = (pt.y - top) / z
              if (x >= 0 && y >= 0 && x < doc.width && y < doc.height)
                schedule({
                  seeds: [...seeds, { x, y, back: e.altKey }],
                  plan: { ...p, [e.altKey ? 'background' : 'seeds']: true },
                })
              return
            }
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current =
              (vertical && Math.abs(pt.x - w * split) < 14) ||
              (horizontal && Math.abs(pt.y - h * split) < 14)
                ? 'split'
                : { x: pt.x - pan.x, y: pt.y - pan.y }
          }}
          onPointerMove={(e) => {
            const pt = point(e),
              d = drag.current
            if (d === 'split')
              divide(Math.min(0.98, Math.max(0.02, vertical ? pt.x / w : pt.y / h)))
            else if (d) move({ x: pt.x - d.x, y: pt.y - d.y })
            e.currentTarget.style.cursor =
              vertical && Math.abs(pt.x - w * split) < 14
                ? 'ew-resize'
                : horizontal && Math.abs(pt.y - h * split) < 14
                  ? 'ns-resize'
                  : d
                    ? 'grabbing'
                    : 'grab'
          }}
          onLostPointerCapture={() => {
            drag.current = null
          }}
        />
      </div>
      <div className="mo-line">
        <button title="−" onClick={() => scale(Math.max(0.01, z / 2))}>
          <ZoomOut />
        </button>
        <select aria-label={t.moZoom} value={zoom} onChange={(e) => scale(+e.target.value)}>
          <option value={0}>
            {t.moFit} · {Math.round(z * 100)}%
          </option>
          {[...new Set([0.25, 0.5, 1, 2, 4, 8, 16, ...(zoom ? [zoom] : [])])]
            .sort((a, b) => a - b)
            .map((n) => (
              <option value={n} key={n}>
                {Math.round(100 * n)}%
              </option>
            ))}
        </select>
        <button title="+" onClick={() => scale(Math.min(16, z * 2))}>
          <ZoomIn />
        </button>
        <div className="spacer" />
        {view === 'moDifference' ? (
          <small>
            <b style={{ color: '#42e6a4' }}>+ {t.moAdded}</b> ·{' '}
            <b style={{ color: '#ff637a' }}>− {t.moRemoved}</b>
          </small>
        ) : (
          <small>
            {doc.width} × {doc.height} px
          </small>
        )}
      </div>
      {view === 'moTrimap' && (
        <Slider
          name={t.moRadius}
          value={v.map}
          min={1}
          on={(map) => schedule({ map: Math.round(map) })}
        />
      )}
    </>
  )
}
