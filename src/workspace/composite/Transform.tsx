import { Num, useLang, Toggle } from '../channels/ui'
import type { Point } from '../../core/types/geometry'
import {
  around,
  decompose,
  identity,
  mapQuad,
  rect,
  mul,
  rotate,
  scale,
  shear,
  translate,
  project,
  pt,
  type Matrix,
  type Quad,
} from '../../engines/transform/matrix'
import type { Source } from '../../engines/composite/model'
import type { Pair } from '../../engines/composite/alignment'
export function Transform({
  s,
  on,
  pin,
  smart,
  grid,
  toggle,
  snap,
  enable,
}: {
  s: Source
  on: (m: Matrix) => void
  pin: (i: number) => void
  smart?: () => void
  grid: boolean
  toggle: (x: boolean) => void
  snap: boolean
  enable: (x: boolean) => void
}) {
  const l = useLang(),
    m = s.matrix,
    q = mapQuad(m, rect(s)),
    r = decompose(q),
    pivot = project(m, pt(s.width * 0.5, s.height * 0.5))
  const modify = (a: Matrix) => on(mul(around(pivot, a), m))
  const a = r.width / s.width,
    b = r.height / s.height
  const local = (x: Matrix) => modify(mul(rotate(r.rotation), mul(x, rotate(-r.rotation))))
  return (
    <details>
      <summary>{l('Transform & perspective', '변형 및 원근감')}</summary>
      <div className="ch-grid">
        {(['x', 'y'] as const).map((k) => (
          <Num
            key={k}
            label={k.toUpperCase()}
            n={+q[0][k].toFixed(3)}
            step={0.1}
            min={-32768}
            max={32768}
            on={(v) =>
              on(mul(translate(k === 'x' ? v - q[0].x : 0, k === 'y' ? v - q[0].y : 0), m))
            }
          />
        ))}
        <Num
          label={l('Rotation °', '회전 °')}
          n={+r.rotation.toFixed(3)}
          step={0.1}
          min={-180}
          max={180}
          on={(x) => modify(rotate(x - r.rotation))}
        />
        <Num
          label={l('Uniform scale', '균일 배율')}
          n={+a.toFixed(4)}
          step={0.01}
          min={0.01}
          max={50}
          on={(x) => modify(scale(x / a))}
        />
        <Num
          label={l('Scale X', '가로 배율')}
          n={+a.toFixed(4)}
          step={0.01}
          min={0.01}
          max={50}
          on={(x) => local(scale(x / a, 1))}
        />
        <Num
          label={l('Scale Y', '세로 배율')}
          n={+b.toFixed(4)}
          step={0.01}
          min={0.01}
          max={50}
          on={(x) => local(scale(1, x / b))}
        />
        <Num
          label={l('Shear °', '기울기 °')}
          n={+r.skew.toFixed(3)}
          step={0.1}
          min={-75}
          max={75}
          on={(x) =>
            local(shear(Math.tan((x * Math.PI) / 180) - Math.tan((r.skew * Math.PI) / 180), 0))
          }
        />
        <button onClick={() => on(identity)}>{l('Reset transform', '변형 초기화')}</button>
      </div>
      <Toggle title={l('Perspective grid', '원근 격자')} value={grid} on={toggle} />
      <Toggle title={l('Snap to grid · 10 px', '격자 맞춤 · 10 px')} value={snap} on={enable} />
      <div className="ch-grid">
        {q.map((p, i) => (
          <button key={i} onClick={() => pin(i)}>
            {i + 1} · {Math.round(p.x)}, {Math.round(p.y)}
          </button>
        ))}
      </div>
      <small>
        {l(
          'Choose a corner, then click its destination. Arrow keys nudge by 1 pixel when the preview has focus. A single plane cannot correct parallax.',
          '모서리를 고른 뒤 목적지를 클릭하세요. 미리보기에 초점을 두고 방향키로 1픽셀 이동합니다. 단일 평면은 시차를 보정할 수 없습니다.',
        )}
      </small>
      <button disabled={!smart} onClick={smart}>
        {l('Place Smart Object', '스마트 오브젝트 배치')}
      </button>
      <small>{l('Places the planar transform only.', '평면 변환만 적용해 배치합니다.')}</small>
      <code>{m.map((x) => +x.toFixed(5)).join(' · ')}</code>
    </details>
  )
}
function intersection(a: Point, b: Point, c: Point, d: Point) {
  const x = b.x - a.x,
    y = b.y - a.y,
    u = d.x - c.x,
    v = d.y - c.y,
    det = x * v - y * u
  if (Math.abs(det) < 1e-5) return
  const t = ((c.x - a.x) * v - (c.y - a.y) * u) / det
  return pt(a.x + t * x, a.y + t * y)
}
export function Grid({
  s,
  point,
  pairs,
}: {
  s: Source
  point: (p: Point) => Point
  pairs?: { pair: Pair; good: boolean }[]
}) {
  const m = s.matrix,
    q = mapQuad(m, rect(s)),
    centers = [intersection(q[0], q[1], q[3], q[2]), intersection(q[0], q[3], q[1], q[2])]
  const corners = q.map(point) as Quad
  return (
    <g fill="none" stroke="#4de4ff">
      {centers.every(Boolean) && (
        <line
          x1={point(centers[0]!).x}
          x2={point(centers[1]!).x}
          y1={point(centers[0]!).y}
          y2={point(centers[1]!).y}
          stroke="#ffbb61"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {Array.from({ length: 14 }, (_, k) => (
        <polyline
          key={k}
          vectorEffect="non-scaling-stroke"
          opacity={k % 7 === 0 || k % 7 === 6 ? 1 : 0.55}
          points={Array.from({ length: 25 }, (_, j) => {
            const u = (k % 7) / 6,
              v = j / 24,
              p = point(project(m, pt(s.width * (k < 7 ? u : v), s.height * (k < 7 ? v : u))))
            return p.x + ',' + p.y
          }).join(' ')}
        />
      ))}
      {corners.map((a, i) => (
        <g key={i}>
          <circle cx={a.x} cy={a.y} r={5} fill="#1b2b36" />
          <text x={a.x + 6} y={a.y + 15} fill="white" fontSize={12}>
            {i + 1}
          </text>
        </g>
      ))}
      {pairs?.map(({ pair, good }, i) => {
        const a = point(pair.a),
          b = point(pair.b)
        return (
          <g key={i} stroke={good ? '#87ff86' : '#ff7661'}>
            <line x1={a.x} x2={b.x} y1={a.y} y2={b.y} vectorEffect="non-scaling-stroke" />
            <circle cx={a.x} cy={a.y} r="2" />
          </g>
        )
      })}
    </g>
  )
}
