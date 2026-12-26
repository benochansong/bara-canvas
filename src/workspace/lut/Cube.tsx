import { useState, useRef, useEffect } from 'react'
import { type V, unit } from '../../core/chroma/math'
import { pixels, point, index } from '../../core/chroma/lut/model'
import { type X, Select, rgb } from './ui'
import { Num, Flag } from '../grade/ui'
import { useT } from '../chroma/controls'
import { hex } from '../../core/chroma/text'
export function Cube({ x }: { x: X }) {
  const { t } = x,
    n = t.size,
    tr = useT()
  const [mode, show] = useState('Points'),
    [axis, fix] = useState('Blue'),
    [slice, setSlice] = useState(0.5),
    [which, image] = useState('Output'),
    [zoom, scale] = useState(1),
    [axes, axisOn] = useState(true),
    [grid, lines] = useState(true),
    [density, size] = useState(9),
    [rot, rotate] = useState([-0.6, 0.39, 0, 0] as [number, number, number, number])
  const canvas = useRef<HTMLCanvasElement>(null),
    dots = useRef<[number, number, number][]>([]),
    drag = useRef(false)
  const isSlice = mode === 'Slice',
    cut = Math.round(slice * (n - 1))
  useEffect(() => {
    if (t.type !== '3D') return
    const a = pixels(t),
      el = canvas.current!,
      ctx = el.getContext('2d')!,
      d = Math.min(n, density)
    const [h, v, px, py] = rot
    const project = ([r, g, b]: V): [number, number] => {
      const x = r - 0.5,
        y = g - 0.5,
        z = b - 0.5,
        z1 = z * Math.cos(h) - x * Math.sin(h)
      return [
        440 + px + zoom * 294 * (x * Math.cos(h) + z * Math.sin(h)),
        286 + py - zoom * 294 * (y * Math.cos(v) - z1 * Math.sin(v)),
      ]
    }
    ctx.fillStyle = '#282828'
    ctx.fillRect(0, 0, 880, 580)
    dots.current = []
    const line = (p: number[], q: number[], color: string) => {
      ctx.strokeStyle = color
      ctx.beginPath()
      ctx.moveTo(p[0]!, p[1]!)
      ctx.lineTo(q[0]!, q[1]!)
      ctx.stroke()
    }
    function get(i: number): V {
      return [a[3 * i]!, a[3 * i + 1]!, a[3 * i + 2]!]
    }
    const display = (u: V, w: V) =>
      which === 'Input'
        ? u
        : which === 'Difference'
          ? (u.map((j, k) => Math.min(1, 4 * Math.abs(j - w[k]!))) as V)
          : which === 'Clipping' && w.some((f) => f > 1 || f < 0)
            ? ([1, 0, 1] as V)
            : w
    const ink = (v: V) => hex({ v: v.map(unit) as V, a: 1 })
    if (isSlice) {
      const edge = (500 * zoom) / n
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const k =
            (axis === 'Red'
              ? index(cut, i, j, n)
              : axis === 'Green'
                ? index(i, cut, j, n)
                : index(i, j, cut, n)) / 3
          const l = 440 + px + (i - n / 2) * edge,
            b = 290 + py + (n / 2 - j - 1) * edge
          ctx.fillStyle = ink(display(point(k, n, t.type), get(k)))
          ctx.fillRect(l, b, Math.ceil(edge), Math.ceil(edge))
          if (grid && edge > 9) {
            ctx.strokeStyle = '#0003'
            ctx.strokeRect(l, b, edge, edge)
          }
          dots.current.push([l + edge / 2, b + edge / 2, k])
        }
    } else {
      const samples = Array.from({ length: d }, (_, i) => Math.round((i * (n - 1)) / (d - 1)))
      const ps = new Map<number, [number, number]>()
      for (const b of samples)
        for (const g of samples)
          for (const r of samples) {
            const k = index(r, g, b, n) / 3,
              u = point(k, n, '3D'),
              w = get(k)
            if (mode === 'Surface' && ![r, g, b].some((z) => z === 0 || z === n - 1)) continue
            const p = project(which === 'Input' ? u : w)
            ps.set(k, p)
            if (mode === 'Displacement') line(project(u), p, '#bde5ff85')
            if (grid || mode === 'Wireframe')
              for (const [j, stride] of [
                [r, 1],
                [g, n],
                [b, n * n],
              ] as [number, number][]) {
                const last = samples[samples.indexOf(j) - 1]
                if (last === undefined) continue
                const prev = ps.get(k - (j - last) * stride)
                if (prev) line(p, prev, '#8aa4ae55')
              }
            ctx.fillStyle = ink(display(u, w))
            ctx.beginPath()
            ctx.arc(...p, mode === 'Surface' ? 7 : mode === 'Wireframe' ? 2 : 4, 0, Math.PI * 2)
            ctx.fill()
            dots.current.push([...p, k])
          }
      if (axes)
        for (const [j, c] of ['#ff6e65', '#75df92', '#61aeff'].entries()) {
          const end: V = [0, 0, 0]
          end[j] = 1.13
          const p = project(end)
          line(project([0, 0, 0]), p, c)
          ctx.fillStyle = c
          ctx.font = 'bold 17px sans-serif'
          ctx.fillText('RGB'[j]!, ...p)
        }
    }
    const p = dots.current.find((a) => a[2] === x.point)
    if (p) {
      ctx.strokeStyle = 'white'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(p[0], p[1], 9, 0, Math.PI * 2)
      ctx.stroke()
    }
  }, [t, n, mode, which, isSlice, cut, axis, density, zoom, axes, grid, rot, x.point])
  if (t.type === '1D') return <strong>{tr('Select a 3D LUT', '3D LUT를 선택하세요')}</strong>
  return (
    <>
      <div className="cg-row">
        <Select
          label={tr('Color Cube', '색상 큐브')}
          v={mode}
          on={show}
          list={['Points', 'Wireframe', 'Surface', 'Displacement', 'Slice']}
        />
        <Select
          label={tr('Display', '표시')}
          v={which}
          on={image}
          list={['Input', 'Output', 'Difference', 'Clipping']}
        />
        <Flag name={tr('Axes', '축')} v={axes} on={axisOn} />
        <Flag name={tr('Grid', '격자')} v={grid} on={lines} />
        <button
          onClick={() => {
            rotate([-0.6, 0.39, 0, 0])
            scale(1)
          }}
        >
          ↺
        </button>
      </div>
      <canvas
        className="lt-cube"
        ref={canvas}
        width={880}
        height={580}
        onPointerDown={(e) => {
          drag.current = false
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId) || !e.buttons) return
          drag.current = true
          const dx = e.movementX,
            dy = e.movementY,
            pan = e.shiftKey || isSlice
          rotate(([a, b, x, y]) =>
            pan ? [a, b, x + dx, y + dy] : [a + dx * 0.01, b + dy * 0.01, x, y],
          )
        }}
        onPointerUp={(e) => {
          if (drag.current) return
          const b = e.currentTarget.getBoundingClientRect(),
            cx = ((e.clientX - b.x) * 880) / b.width,
            cy = ((e.clientY - b.y) * 580) / b.height
          let best = Infinity
          for (const [a, b, i] of dots.current) {
            const d = (a - cx) ** 2 + (b - cy) ** 2
            if (d < best) {
              best = d
              x.select(i)
            }
          }
        }}
      />
      <small>
        {tr(
          'Drag to rotate · Shift to pan · click a point to edit',
          '드래그로 회전 · Shift로 이동 · 클릭으로 점 선택',
        )}
      </small>
      <div className="cg-row">
        <Num name={tr('Zoom', '확대')} v={zoom} min={0.3} max={3} reset={1} on={scale} />
        {!isSlice ? (
          <Num
            name={tr('Density', '밀도')}
            v={density}
            min={2}
            max={20}
            step={1}
            reset={9}
            on={size}
          />
        ) : (
          <>
            <Select label={tr('Axis', '축')} v={axis} on={fix} list={['Red', 'Green', 'Blue']} />
            <Num
              name={tr('Slice', '단면')}
              v={cut}
              min={0}
              max={n - 1}
              step={1}
              on={(i) => setSlice(i / (n - 1))}
            />
            <button
              onClick={() => {
                const el = document.createElement('a')
                el.href = canvas.current!.toDataURL()
                el.download = 'Slice-' + axis + '-' + cut + '.png'
                el.click()
              }}
            >
              PNG ↓
            </button>
          </>
        )}
      </div>
      <small>
        #{x.point} · {rgb(point(x.point, n, t.type, t.min, t.max))} →{' '}
        {rgb([...pixels(t).subarray(x.point * 3, x.point * 3 + 3)] as V)}
      </small>
    </>
  )
}
