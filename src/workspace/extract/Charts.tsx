import { useState, useRef, useEffect } from 'react'
import { hex } from '../../core/chroma/text'
import { coords } from '../../core/chroma/math'
import type { Extracted } from '../../core/chroma/extract/cluster'
import type { Result } from '../../core/chroma/extract/runner'
import { locate, views, type Mapping, type Target } from '../../core/chroma/extract/map'
import { useT, Options } from '../chroma/controls'
export const pc = (v: number) => (100 * v).toFixed(2) + '%'
export const title = (g: Extracted) => g.name + ' · ' + g.percentage.toFixed(3) + '%'
export type PickColor = (g: Extracted, more?: boolean) => void
export function Strip({ list, pick }: { list: Extracted[]; pick: PickColor }) {
  return (
    <div className="ea-strip">
      {list.map((g) => (
        <button
          key={g.id}
          aria-label={title(g)}
          title={title(g)}
          style={{ flex: g.percentage, background: hex(g.color) }}
          onClick={(e) => pick(g, e.ctrlKey || e.metaKey)}
        />
      ))}
    </div>
  )
}
export function Histogram({
  data,
  label,
  color = '#52cde8',
}: {
  data: number[]
  label: string
  color?: string
}) {
  const scale = Math.max(1e-8, ...data)
  return (
    <div className="ea-hist" role="img" aria-label={label}>
      {data.map((x, i) => (
        <span
          key={i}
          title={label + ' · ' + i + ' · ' + pc(x)}
          style={{
            height: (x / scale) * 100 + '%',
            background: color === 'hue' ? 'hsl(' + (i / data.length) * 360 + ' 65% 58%)' : color,
          }}
        />
      ))}
    </div>
  )
}
const charts = [
  'Stacked bar',
  'Horizontal strip',
  'Vertical strip',
  'Donut',
  'Pie',
  'Histogram',
  'Treemap',
  'Wheel',
  'Scatter',
  'Grid',
] as const
export function Chart({ list, pick }: { list: Extracted[]; pick: PickColor }) {
  const t = useT(),
    [chart, show] = useState<(typeof charts)[number]>('Stacked bar'),
    [tip, set] = useState('')
  const cols = Math.ceil(Math.sqrt(list.length * 3)),
    rows = Math.ceil(list.length / cols)
  let sum = 0,
    x = 0,
    y = 0,
    w = 600,
    h = 140
  const max = Math.max(...list.map((p) => p.percentage))
  return (
    <div className="ea-chart">
      <div className="ea-row">
        <strong>{t('Color Distribution', '색상 분포')}</strong>
        <span>{tip}</span>
        <Options label={t('Chart', '차트')} value={chart} on={show} items={charts} />
      </div>
      <svg viewBox="0 0 600 140" aria-label={chart}>
        {chart === 'Wheel' &&
          [30, 52, 68].map((r) => (
            <circle key={r} cx="300" cy="70" r={r} stroke="#46505b" fill="none" />
          ))}
        {list.map((g, i) => {
          const p = g.percentage / 100,
            f = sum
          sum += p
          const a = f * 2 * Math.PI,
            b = sum * 2 * Math.PI,
            [l, c, ang] = coords(g.color, 'oklch')
          let node
          if (chart === 'Donut' || chart === 'Pie') {
            const d =
              'M300,70 L' +
              (300 + 68 * Math.sin(a)) +
              ',' +
              (70 - 68 * Math.cos(a)) +
              ' A68 68 0 ' +
              (p > 0.5 ? 1 : 0) +
              ' 1 ' +
              (300 + 68 * Math.sin(b)) +
              ',' +
              (70 - 68 * Math.cos(b)) +
              ' Z'
            node = p > 0.999999 ? <circle cx="300" cy="70" r="68" /> : <path d={d} />
          } else if (chart === 'Treemap') {
            const portion = Math.min(1, p / Math.max(0.00000001, 1 - f))
            const width = w >= h ? w * portion : w,
              height = w >= h ? h : h * portion
            node = <rect x={x} y={y} width={width} height={height} />
            if (w >= h) {
              w -= width
              x += width
            } else {
              h -= height
              y += height
            }
          } else if (chart === 'Grid')
            node = (
              <rect
                x={((i % cols) * 600) / cols}
                y={(Math.floor(i / cols) * 140) / rows}
                width={600 / cols}
                height={140 / rows}
              />
            )
          else if (chart === 'Wheel' || chart === 'Scatter') {
            const d = Math.min(53, c * 180),
              r = (ang * Math.PI) / 180
            node = (
              <circle
                cx={chart === 'Wheel' ? 300 + Math.sin(r) * d : 16 + (ang * 568) / 360}
                cy={chart === 'Wheel' ? 70 - Math.cos(r) * d : 125 - 110 * l}
                r={4 + 11 * Math.sqrt(p)}
              />
            )
          } else if (chart === 'Histogram')
            node = (
              <rect
                x={(i * 600) / list.length}
                y={140 * (1 - g.percentage / max)}
                width={600 / list.length}
                height={(140 * g.percentage) / max}
              />
            )
          else if (chart === 'Vertical strip')
            node = <rect x={210} y={140 * f} width={180} height={140 * p} />
          else
            node = (
              <rect
                x={600 * f}
                y={chart === 'Horizontal strip' ? 0 : 38}
                width={600 * p}
                height={chart === 'Horizontal strip' ? 140 : 64}
              />
            )
          return (
            <g
              key={g.id}
              role="button"
              fill={hex(g.color)}
              aria-label={title(g)}
              tabIndex={0}
              stroke="#282d32"
              strokeWidth=".8"
              onFocus={() => set(title(g))}
              onMouseEnter={() => set(title(g))}
              onMouseLeave={() => set('')}
              onClick={(e) => pick(g, e.ctrlKey || e.metaKey)}
              onKeyDown={(e) => {
                if (['Enter', ' '].includes(e.key)) pick(g, e.ctrlKey)
              }}
            >
              <title>{title(g)}</title>
              {node}
            </g>
          )
        })}
        {chart === 'Donut' && (
          <circle cx="300" cy="70" r="42" fill="#20242a" pointerEvents="none" />
        )}
      </svg>
    </div>
  )
}
export function Preview({
  a,
  b,
  target,
  update,
}: {
  a: Result
  b?: Result
  target: Target
  update: (o: Partial<Mapping>) => void
}) {
  const t = useT(),
    el = useRef<HTMLCanvasElement>(null),
    drag = useRef<number[]>([]),
    m = target.map
  const [zoom, scale] = useState(1),
    [pos, pan] = useState([0, 0]),
    [side, mode] = useState<'A' | 'A | B' | 'Split'>('A')
  const p = a.preview,
    style = { transform: 'translate(' + pos[0] + 'px,' + pos[1] + 'px) scale(' + zoom + ')' }
  useEffect(() => {
    const canvas = el.current
    if (!canvas || !p) return
    const id = requestAnimationFrame(() => {
      const block = { ...p, y: 0, data: p.data.slice() }
      locate(block, p.width, a.r.settings, target, true)
      canvas.getContext('2d')?.putImageData(new ImageData(block.data, p.width, p.height), 0, 0)
    })
    return () => cancelAnimationFrame(id)
  }, [p, a, target])
  if (!p)
    return (
      <div className="ea-view">
        {t(
          'Summary only · reopen the source for a map',
          '요약 기록 · 지도를 보려면 원본을 다시 여세요',
        )}
      </div>
    )
  const ref = b?.thumbnail && side !== 'A'
  return (
    <>
      <div className="ea-row">
        <Options
          label={t('Color Map', '색상 위치 지도')}
          items={views}
          display={(v) =>
            t(
              v,
              [
                '원본',
                '강조',
                '색상 분리',
                '나머지 어둡게',
                '배경 흑백',
                '선택 강도',
                '색상 거리',
                '클러스터',
                '암부',
                '중간톤',
                '명부',
                '저채도',
                '고채도',
                '온감',
                '선택 영역',
              ][views.indexOf(v)]!,
            )
          }
          value={m.view}
          on={(view) => update({ view })}
        />
        {b?.thumbnail && (
          <Options label="A/B" items={['A', 'A | B', 'Split'] as const} value={side} on={mode} />
        )}
        <button onClick={() => scale(Math.max(0.25, zoom / 1.25))}>−</button>
        <button
          onClick={() => {
            scale(1)
            pan([0, 0])
          }}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button onClick={() => scale(Math.min(16, zoom * 1.25))}>+</button>
      </div>
      <div
        className="ea-view"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = [e.clientX - pos[0]!, e.clientY - pos[1]!]
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            pan([e.clientX - drag.current[0]!, e.clientY - drag.current[1]!])
        }}
      >
        <div style={style}>
          <canvas
            aria-label={t('Analysis preview', '분석 미리보기')}
            width={p.width}
            height={p.height}
            ref={el}
          />
        </div>
        {ref && (
          <div
            className={side === 'Split' ? 'ea-split' : ''}
            style={{
              ...style,
              clipPath:
                side === 'Split' ? 'inset(0 0 0 ' + (m.split || 0.5) * 100 + '%)' : undefined,
            }}
          >
            <img src={b?.thumbnail} alt="B" />
          </div>
        )}
        <small>
          {t('Preview', '미리보기')} {p.width} × {p.height} · {m.view}
          {ref ? ' / B' : ''}
        </small>
      </div>
      <div className="ea-row">
        <span>{t('Split', '분할')}</span>
        <input
          type="range"
          aria-label="Split"
          min={0}
          max={100}
          value={m.split * 100}
          onChange={(e) => update({ split: +e.target.value / 100 })}
        />
        <span>{t('Opacity', '불투명도')}</span>
        <input
          aria-label="Overlay"
          type="range"
          value={m.opacity * 100}
          onChange={(e) => update({ opacity: +e.target.value / 100 })}
        />
        <input
          type="color"
          aria-label="Tint"
          value={m.tint}
          onChange={(e) => update({ tint: e.target.value })}
        />
      </div>
    </>
  )
}
