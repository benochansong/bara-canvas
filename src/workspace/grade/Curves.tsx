import { useRef, useState, type PointerEvent } from 'react'
import { line, methods, channels, type Curve, bandAt } from '../../core/chroma/grade/model'
import { clamp, coords } from '../../core/chroma/math'
import { equation, putPoint } from '../../core/chroma/grade/curves'
import { type State, Num, Select, Flag } from './ui'
import { useT } from '../chroma/controls'
const colors = ['#edf1ff', '#ff7868', '#6ede8c', '#5289ff', '#ccc']
export function CurvePanel({ x, secondary = false }: { x: State; secondary?: boolean }) {
  const t = useT(),
    { u, s, edit, ui } = x,
    i = secondary ? 0 : u.channel,
    hsl = i >= 5
  const curve = secondary ? s.secondary[u.sec]!.curve : s.curves[i]!
  const change = (fn: (v: Curve) => void) =>
    edit((s) => fn(secondary ? s.secondary[u.sec]!.curve : s.curves[i]!))
  const [selected, select] = useState([0]),
    [grid, setGrid] = useState(4),
    [snap, setSnap] = useState(false),
    [bytes, units] = useState(false),
    [multi, overlay] = useState(false),
    [zoom, magnify] = useState(1),
    [pan, move] = useState([0, 0])
  const index = selected[0] ?? 0,
    pt = curve.points[index] ?? curve.points[0]!,
    last = curve.points.length - 1,
    scale = bytes ? 255 : 1
  const drag = useRef(false)
  function update(x: number, y: number) {
    change((c) => {
      const dx = x - pt.x,
        dy = y - pt.y
      for (const j of selected) {
        const p = c.points[j]
        if (!p || p.locked) continue
        if (j > 0 && j < last)
          p.x = clamp(p.x + dx, c.points[j + 1]!.x - 0.00001, c.points[j - 1]!.x + 0.00001)
        p.y = clamp(p.y + dy)
        if (i >= 5 && i <= 7 && (j === 0 || j === last)) c.points[last - j]!.y = p.y
      }
    })
  }
  function position(e: PointerEvent<SVGSVGElement>) {
    const b = e.currentTarget.getBoundingClientRect(),
      fix = (n: number) => (snap ? Math.round(n * grid) / grid : clamp(n))
    return [
      fix(pan[0]! + (e.clientX - b.left) / b.width / zoom),
      fix(1 - pan[1]! - (e.clientY - b.top) / b.height / zoom),
    ] as const
  }
  function remove() {
    change(
      (c) =>
        (c.points = c.points.filter(
          (p, j) => p.locked || !j || j === last || !selected.includes(j),
        )),
    )
    select([0])
  }
  const hist = x.stats.hist,
    max = Math.max(...hist, 0.00001)
  return (
    <>
      {!secondary && (
        <Select
          name="Channel"
          v={channels[i]!}
          list={hsl ? channels.slice(5) : channels.slice(0, 5)}
          on={(k) => {
            ui({ channel: channels.indexOf(k) })
            select([0])
          }}
        />
      )}
      <div className="cg-row">
        <Flag name="Enabled" v={curve.enabled} on={(b) => change((c) => (c.enabled = b))} />
        <Select
          name="Method"
          v={curve.method}
          list={methods}
          on={(m) => change((c) => (c.method = m))}
        />
        <button
          onClick={() => {
            change((c) => Object.assign(c, line(hsl)))
            select([0])
          }}
        >
          {t('Reset', '초기화')}
        </button>
      </div>
      {curve.method === 'Custom' && (
        <Num
          name={t('Tension', '장력')}
          v={curve.tension}
          min={0}
          on={(n) => change((c) => (c.tension = n))}
        />
      )}
      <svg
        className="cg-curve"
        tabIndex={0}
        role="application"
        aria-label={t('Curve editor', '곡선 편집기')}
        viewBox={[pan[0]! * 256, pan[1]! * 256, 256 / zoom, 256 / zoom].join(' ')}
        onPointerDown={(e) => {
          const [a, b] = position(e)
          const j = curve.points.findIndex((p) => Math.hypot(p.x - a, p.y - b) < 0.04 / zoom)
          if (j < 0) {
            change((c) => putPoint(c, a, b, hsl && i < 8))
            select([curve.points.filter((p) => p.x < a).length])
          } else select(e.shiftKey ? [j, ...selected.filter((v) => v !== j)] : [j])
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = true
        }}
        onPointerMove={(e) => {
          if (drag.current && e.currentTarget.hasPointerCapture(e.pointerId)) update(...position(e))
        }}
        onPointerUp={() => (drag.current = false)}
        onKeyDown={(e) => {
          const k = e.shiftKey ? 0.01 : 0.001
          if (e.key === 'Delete') remove()
          if (e.key.startsWith('Arrow')) {
            e.preventDefault()
            update(
              pt.x + k * (e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0),
              pt.y + k * (e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0),
            )
          }
        }}
      >
        {hsl && i < 8 ? (
          <rect width="256" height="256" fill="url(#cg-hues)" />
        ) : (
          hist.map((v, k) => (
            <rect
              key={k}
              x={k}
              y={256 - 230 * Math.sqrt(v / max)}
              width="1"
              height={230 * Math.sqrt(v / max)}
              fill="#3c4859"
            />
          ))
        )}
        <defs>
          <linearGradient id="cg-hues">
            {Array.from({ length: 13 }, (_, k) => (
              <stop key={k} offset={k / 12} stopColor={'hsl(' + k * 30 + ' 72% 24%)'} />
            ))}
          </linearGradient>
        </defs>
        {Array.from({ length: grid + 1 }, (_, k) => (
          <path
            key={k}
            d={'M' + (k * 256) / grid + ' 0v256 M0 ' + (k * 256) / grid + 'h256'}
            stroke="#ffffff27"
          />
        ))}
        <path d={hsl ? 'M0 128H256' : 'M0 256L256 0'} stroke="#99a2ba" strokeDasharray="3 3" />
        {(multi && !hsl && !secondary ? s.curves.slice(0, 5) : [curve]).map((v, j) => {
          const f = equation(v, hsl)
          return (
            <polyline
              key={j}
              points={Array.from({ length: 257 }, (_, n) => n + ',' + 256 * (1 - f(n / 256))).join(
                ' ',
              )}
              fill="none"
              stroke={colors[multi ? j : i] ?? '#fff'}
              strokeWidth="1.8"
            />
          )
        })}
        {curve.points.map((p, k) => (
          <circle
            key={k}
            cx={p.x * 256}
            cy={256 - p.y * 256}
            r={5 / zoom}
            stroke="white"
            fill={p.locked ? '#ffa343' : selected.includes(k) ? '#00aafa' : '#293546'}
          />
        ))}
      </svg>
      <div className="cg-row">
        <Flag name="0–255" v={bytes} on={units} />
        <Flag name={t('Snap', '스냅')} v={snap} on={setSnap} />
        <Flag
          name={t('Lock', '잠금')}
          v={pt.locked}
          on={(b) => change((c) => (c.points[index]!.locked = b))}
        />
        <button onClick={remove}>−</button>
        <button onClick={() => setGrid(grid === 4 ? 8 : 4)}># {grid}</button>
      </div>
      <Num
        name="Input"
        v={pt.x * scale}
        min={0}
        max={scale}
        step={bytes ? 1 : 0.001}
        on={(n) => update(n / scale, pt.y)}
      />
      <Num
        name="Output"
        v={pt.y * scale}
        min={0}
        max={scale}
        step={bytes ? 1 : 0.001}
        on={(n) => update(pt.x, n / scale)}
      />
      <div className="cg-row">
        <button onClick={() => x.copy(structuredClone(curve))}>{t('Copy', '복사')}</button>
        <button
          disabled={!x.buffer}
          onClick={() => {
            change((c) => Object.assign(c, structuredClone(x.buffer)))
            select([0])
          }}
        >
          {t('Paste', '붙여넣기')}
        </button>
        {!secondary && (
          <button onClick={() => ui({ tool: 'Curve' })}>
            {t('Drag on image', '이미지에서 조정')}
          </button>
        )}
        {!hsl && <Flag name="Overlay" v={multi} on={overlay} />}
      </div>
      <Num
        name="Range"
        v={u.radius}
        min={0.01}
        max={0.5}
        reset={0.1}
        on={(radius) => ui({ radius })}
      />
      <Num
        name="Zoom"
        v={zoom}
        min={1}
        max={4}
        reset={1}
        on={(n) => {
          magnify(n)
          move([0, 0])
        }}
      />
      {zoom > 1 &&
        pan.map((p, i) => (
          <Num
            key={i}
            name={i ? 'Y' : 'X'}
            v={p}
            min={0}
            max={1 - 1 / zoom}
            on={(n) => move(pan.map((a, k) => (k === i ? n : a)))}
          />
        ))}
      <small>
        {hsl ? 'OKLCH · C / max(0.04, L × 0.5)' : 'sRGB · Y′'} · Shift +{' '}
        {t('click for multiple points', '클릭으로 다중 선택')}
      </small>
    </>
  )
}
export function Mixer({ x }: { x: State }) {
  const t = useT(),
    [index, select] = useState(0),
    { s, edit } = x,
    i = Math.min(index, s.mixer.length - 1),
    p = s.mixer[i]
  return (
    <>
      <button
        disabled={s.mixer.length >= 32}
        onClick={() => {
          edit((s) => s.mixer.push(bandAt(coords({ v: x.sample, a: 1 }, 'oklch')[2])))
          select(s.mixer.length)
        }}
      >
        ＋ {t('Sampled color', '표본 색상')}
      </button>
      {p && (
        <>
          <Select
            name="Group"
            list={s.mixer.map((_, i) => String(i))}
            v={String(i)}
            labels={s.mixer.map((v) => v.name)}
            on={(k) => select(+k)}
          />
          <Flag name="Enabled" v={p.enabled} on={(b) => edit((s) => (s.mixer[i]!.enabled = b))} />
          {(['center', 'range', 'feather', 'hue', 'sat', 'light'] as const).map((k, j) => (
            <Num
              key={k}
              name={['Center', 'Range', 'Feather', 'Hue', 'Saturation', 'Luminance'][j]!}
              v={p[k]}
              min={[0, 1, 0, -180, -1, -1][j]}
              max={[360, 180, 1, 180, 1, 1][j]}
              on={(n) => edit((s) => (s.mixer[i]![k] = n))}
            />
          ))}
          <div className="cg-row">
            <button onClick={() => edit((s) => (s.mixer[i] = bandAt(p.center, p.name)))}>
              {t('Reset', '초기화')}
            </button>
            <button onClick={() => edit((s) => s.mixer.splice(i, 1))}>{t('Delete', '삭제')}</button>
          </div>
        </>
      )}
    </>
  )
}
