import { useState, useRef } from 'react'
import { Num, useLang } from '../channels/ui'
import { clamp, removePoint, setPoint } from '../../engines/adjust/curves'
import { curveNames, points, type Settings } from '../../engines/luma/model'
import { lut } from '../../engines/luma/math'
export type Edit = { v: Settings; set: (p: Partial<Settings>) => void }
export function Graph({ v, set, bins }: { bins?: Float64Array } & Edit) {
  const [index, pick] = useState(0),
    [hover, read] = useState(0),
    l = useLang()
  const drag = useRef<number>(-1)
  const curve = v.type === 'curve',
    range = v.type === 'range'
  const list = v.points,
    i = Math.min(index, list.length - 1),
    p = list[i]!
  const hist = bins ?? new Float64Array(256),
    top = Math.max(...hist, 1)
  const data = lut(v)
  const low = Math.min(v.low, v.high),
    high = Math.max(v.low, v.high),
    width = high - low
  const handles = [
    Math.max(0, low - v.lower),
    low,
    (low + high) / 2,
    high,
    Math.min(255, high + v.upper),
  ]
  const titles = [
    l('Low Feather', '하단 경계 부드럽게'),
    l('Low Limit', '하한'),
    l('Center', '중심'),
    l('High Limit', '상한'),
    l('High Feather', '상단 경계 부드럽게'),
  ]
  function change(k: number, x: number, y?: number) {
    x = clamp(Math.round(x))
    if (curve) {
      set({ points: setPoint(list, k, x, y ?? list[k]!.y) })
      return
    }
    if (!range) return
    if (k === 0) set({ lower: Math.max(0, low - x) })
    if (k === 1) set({ low: Math.min(high, x) })
    if (k === 2) {
      const start = clamp(Math.round(x - width / 2), 0, 255 - width)
      set({ low: start, high: start + width })
    }
    if (k === 3) set({ high: Math.max(x, low) })
    if (k === 4) set({ upper: Math.max(0, x - high) })
  }
  function coord(e: React.PointerEvent<SVGSVGElement>) {
    const b = e.currentTarget.getBoundingClientRect()
    return {
      x: clamp(Math.round(((e.clientX - b.left) * 255) / b.width)),
      y: clamp(Math.round(255 - ((e.clientY - b.top) * 255) / b.height)),
    }
  }
  return (
    <>
      <div className="lu-graph">
        <svg
          viewBox="0 0 255 255"
          preserveAspectRatio="none"
          onPointerDown={(e) => {
            const { x, y } = coord(e)
            if (!curve && !range) return
            e.currentTarget.setPointerCapture(e.pointerId)
            if (curve) {
              const near = list.findIndex((p) => Math.abs(p.x - x) <= 4 && Math.abs(p.y - y) < 20)
              if (near >= 0) {
                pick(near)
                drag.current = near
              } else {
                const next = setPoint(list, -1, x, y),
                  k = next.findIndex((p) => p.x === x)
                set({ points: next })
                if (k >= 0) {
                  pick(k)
                  drag.current = k
                }
              }
            } else {
              const k = handles.reduce(
                (best, a, j) => (Math.abs(a - x) < Math.abs(handles[best]! - x) ? j : best),
                1,
              )
              drag.current = k
              change(k, x)
            }
          }}
          onPointerMove={(e) => {
            const { x, y } = coord(e)
            read(x)
            if (e.currentTarget.hasPointerCapture(e.pointerId) && drag.current >= 0)
              change(drag.current, x, y)
          }}
          onPointerUp={() => (drag.current = -1)}
          onPointerCancel={() => (drag.current = -1)}
        >
          <path
            fill="#7894b6"
            opacity=".66"
            d={
              'M0 255 ' +
              Array.from(hist, (a, k) => 'L' + k + ' ' + (254 - 245 * Math.sqrt(a / top))).join(
                ' ',
              ) +
              'L255 255Z'
            }
          />
          <polyline
            points={Array.from(data, (a, k) => k + ',' + (254 - 252 * a)).join(' ')}
            fill="none"
            stroke="#78edfc"
            strokeWidth="1.7"
            vectorEffect="non-scaling-stroke"
          />
          {range &&
            handles.map((x, k) => (
              <path
                key={k}
                d={'M' + x + ' 0v255'}
                stroke={k % 2 ? '#f7e6b7' : '#91cfdb'}
                strokeDasharray={k % 2 ? '' : '5 4'}
                vectorEffect="non-scaling-stroke"
              />
            ))}
        </svg>
        {(curve ? list.map((a) => a.x) : range ? handles : []).map((x, k) => (
          <button
            key={k}
            type="button"
            className="lu-pin"
            title={curve ? String(k + 1) : titles[k]}
            aria-pressed={curve ? i === k : k % 2 === 1}
            style={{
              left: (x / 255) * 100 + '%',
              top:
                (curve ? 100 - (list[k]!.y / 255) * 100 : k === 2 ? 50 : k % 2 === 0 ? 97 : 83) +
                '%',
            }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              if (curve) pick(k)
            }}
            onPointerMove={(e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
              const b = e.currentTarget.parentElement!.getBoundingClientRect()
              change(
                k,
                (255 * (e.clientX - b.left)) / b.width,
                clamp(Math.round(255 * (1 - (e.clientY - b.top) / b.height))),
              )
            }}
            onKeyDown={(e) => {
              if (curve && e.key === 'Delete') {
                set({ points: removePoint(list, k) })
                return
              }
              if (!e.key.startsWith('Arrow')) return
              e.preventDefault()
              const d = (e.shiftKey ? 10 : 1) * (['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : -1)
              if (curve && ['ArrowUp', 'ArrowDown'].includes(e.key)) change(k, x, list[k]!.y + d)
              else change(k, x + d)
            }}
          />
        ))}
      </div>
      <div className="lu-ramp" />
      <small>
        {hover} · {+hist[hover]!.toFixed(2)} px · {+(data[hover]! * 100).toFixed(1)}%
      </small>
      {range && (
        <>
          <div className="ch-grid">
            {(['low', 'high', 'lower', 'upper'] as const).map((key, j) => (
              <Num
                key={key}
                label={titles[[1, 3, 0, 4][j]!]!}
                n={v[key]}
                on={(x) => change([1, 3, 0, 4][j]!, j === 2 ? low - x : j === 3 ? high + x : x)}
              />
            ))}
            <Num label={titles[2]!} n={(low + high) / 2} step={0.5} on={(x) => change(2, x)} />
            <Num
              label={l('Range Width', '범위 너비')}
              n={width}
              on={(x) => {
                const start = clamp(Math.round((low + high - x) / 2), 0, 255 - x)
                set({ low: start, high: start + x })
              }}
            />
          </div>
          <button onClick={() => set({ low: 0, high: 255, lower: 0, upper: 0, samples: [] })}>
            {l('Reset range', '범위 초기화')}
          </button>
        </>
      )}
      {curve && (
        <>
          <select
            aria-label={l('Curve presets', '커브 프리셋')}
            value=""
            onChange={(e) => {
              set({ points: points(+e.target.value) })
              pick(0)
            }}
          >
            <option value="" disabled>
              {l('Curve presets', '커브 프리셋')}
            </option>
            {curveNames.map((x, j) => (
              <option key={x} value={j}>
                {l(x)}
              </option>
            ))}
          </select>
          <div className="ch-grid">
            <Num label={l('Input', '입력')} n={p.x} on={(x) => change(i, x)} />
            <Num label={l('Output', '출력')} n={p.y} on={(y) => change(i, p.x, y)} />
          </div>
          <div className="ch-row">
            <button
              disabled={!i || i === list.length - 1}
              onClick={() => set({ points: removePoint(list, i) })}
            >
              {l('Delete point', '제어점 삭제')}
            </button>
            <button onClick={() => set({ points: list.map((p) => ({ ...p, y: 255 - p.y })) })}>
              {l('Invert curve', '커브 반전')}
            </button>
            <button onClick={() => set({ points: points(0) })}>{l('Reset', '초기화')}</button>
          </div>
        </>
      )}
    </>
  )
}
