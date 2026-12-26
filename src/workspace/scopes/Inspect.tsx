import { sample } from '../grade/Monitor'
import { type Summary } from '../../core/chroma/scopes/job'
import { angleDiff, direction, display, signal } from '../../core/chroma/scopes/signal'
import { coords, bytes, type V } from '../../core/chroma/math'
import { hex } from '../../core/chroma/text'
import { distance } from '../../core/chroma/mix'
import type { Point } from '../../core/chroma/scopes/model'
import { grade } from '../../core/chroma/grade/model'
import { balance } from '../../core/chroma/grade/primary'
import { openGrade } from '../../services/grading'
import { closeScope } from '../../services/scopes'
import { fmt } from './chart'
import { Flag, Num, useLabel } from './ui'
import { useT } from '../chroma/controls'
import { delta } from './report'
import { useMemo } from 'react'
const vec = (v: number[]) => v.map((n) => fmt(n)).join('  ')
export function inspect(a: Summary, p: Point, size: number) {
  const f = a.preview,
    x = Math.min(f.width - 1, Math.floor(p[0] * f.width)),
    y = Math.min(f.height - 1, Math.floor(p[1] * f.height)),
    radius = Math.floor(size / 2)
  const v = sample(f as unknown as ImageData, ...p, size)
  let n = 0,
    sum = 0
  for (let i = Math.max(0, x - radius); i <= Math.min(x + radius, f.width - 1); i++)
    for (let j = Math.max(0, y - radius); j <= Math.min(y + radius, f.height - 1); j++) {
      sum += f.data[4 * (j * f.width + i) + 3]!
      n++
    }
  const c = { v, a: sum / n / 255 },
    s = signal(v, c.a, a.result.options)
  return { c, s, x: p[0] }
}
export type Pin = { points: Point[]; index: number; size: number; move: boolean }
export function Inspector({
  a,
  refA,
  p,
  pin,
  change,
  allow,
}: {
  a: Summary
  refA?: Summary
  p: Point
  pin: Pin
  change: (p: Partial<Pin>) => void
  allow: boolean
}) {
  const t = useT(),
    { c, s } = inspect(a, p, pin.size),
    o = a.result.options
  const { width, height } = a.result.source
  const before = refA && inspect(refA, p, pin.size)
  const values = {
    XY: [
      Math.min(width - 1, Math.floor(p[0] * width)),
      Math.min(height - 1, Math.floor(p[1] * height)),
    ],
    RGBA: bytes(c),
    Linear: s.lin,
    HSL: coords(c, 'hsl'),
    HSV: coords(c, 'hsv'),
    Lab: coords(c, 'lab'),
    OKLab: coords(c, 'oklab'),
    OKLCH: coords(c, 'oklch'),
    Y: [s.channels.Y],
    'Y′ Cb Cr': [s.channels['Y′'], s.channels.Cb - 0.5, s.channels.Cr - 0.5],
    IRE: [s.channels['Y′'] * 100],
    [o.unit + ' · Y′']: [display(s.channels['Y′'], o)],
    CIE: s.xy ?? [],
    '∠ °': [s.angle, angleDiff(s.angle, o.skin)],
  }
  return (
    <>
      <b>
        {t('Sample Inspector', '샘플 검사기')} · {hex(c, true)}
      </b>
      <small>{t('Preview pixels · click to pin', '미리보기 픽셀 · 클릭해 고정')}</small>
      <Num
        label={t('Sample size', '표본 크기')}
        min={1}
        max={101}
        step={1}
        v={pin.size}
        on={(n) => change({ size: n | 1 })}
      />
      {pin.points.map((q, i) => (
        <button key={i} aria-pressed={pin.index === i} onClick={() => change({ index: i })}>
          {i + 1} · {hex(inspect(a, q, pin.size).c)}
        </button>
      ))}
      <div>
        <button onClick={() => change({ index: -1, move: false })}>
          {t('Follow', '따라가기')}
        </button>{' '}
        <button onClick={() => change({ points: [], index: -1, move: false })}>
          {t('Clear pins', '고정 해제')}
        </button>
      </div>
      <Flag
        label={t('Move selected pin', '선택한 표본 이동')}
        v={pin.move}
        on={(move) => change({ move })}
      />
      {before && (
        <p>
          A {hex(before.c)} → B {hex(c)} · ΔE00 {fmt(distance(before.c, c))}
        </p>
      )}
      {Object.entries(values).map(([k, v]) => (
        <div className="ss-data" key={k}>
          {k}
          <span>{vec(v) || '—'}</span>
        </div>
      ))}
      <button
        onClick={() =>
          void navigator.clipboard
            ?.writeText(JSON.stringify({ hex: hex(c), ...values }))
            .catch(() => undefined)
        }
      >
        {t('Copy sample', '표본 복사')}
      </button>
      <button
        disabled={!allow || !c.a}
        onClick={() => {
          const g = grade()
          g.stack[0]!.balance = balance(c.v)
          closeScope()
          openGrade('', 0, g)
        }}
      >
        {t('Preview white balance →', '화이트 밸런스 미리보기 →')}
      </button>
    </>
  )
}
export function Stats({ a, refA }: { a: Summary; refA?: Summary }) {
  const t = useT(),
    tr = useLabel(),
    r = a.result,
    s = r.statistics,
    n = r.validSampleCount || 1
  const d = useMemo(() => refA && delta(refA, a), [refA, a])
  const angle = direction(s.Cb.mean, s.Cr.mean)
  const rgb: V = [s.R.mean, s.G.mean, s.B.mean]
  return (
    <>
      {refA && (
        <details open>
          <summary>Δ A → B</summary>
          {d ? (
            Object.entries(d).map(([k, x]) => (
              <div key={k} className="ss-data">
                {k}
                <span>{x === null ? '—' : fmt(x, 5)}</span>
              </div>
            ))
          ) : (
            <p>{t('Match analysis settings to compare', '분석 설정을 일치시켜 주세요')}</p>
          )}
        </details>
      )}
      <b>{t('Exposure monitor', '노출 모니터')}</b>
      <div>
        μ {fmt(s.Signal.mean)} · P50 {fmt(s.Signal.median)} ·{' '}
        {r.stops == null ? '—' : fmt(r.stops, 1)} EV
      </div>
      <div>
        ↓ {fmt(r.footroom)} · ↑ {fmt(r.headroom)}
      </div>
      <b>{t('Color balance', '색상 균형')}</b>
      <div>
        RGB {vec(rgb)} · R−B {fmt(rgb[0] - rgb[2])}
      </div>
      {Object.entries(r.balance).map(([k, z]) => (
        <div key={k} className="ss-data">
          {tr(k)}
          <span>{z.w ? vec(z.v) : '—'}</span>
        </div>
      ))}
      <div>
        CbCr ∠ {fmt(angle, 1)}° · Δ {fmt(angleDiff(angle, r.options.skin), 1)}°
      </div>
      <small>
        {t(
          'Reference only · signal boundaries cannot prove earlier clipping.',
          '참고값입니다. 경계값으로 이전 단계의 손실을 판정할 수 없습니다.',
        )}
      </small>
      <b>{t('Candidates · pixels', '경고 후보 · 픽셀')}</b>
      {Object.entries(r.flags).map(([k, x]) => (
        <div key={k} className="ss-data">
          {tr(k)}
          <span>
            {x} · {fmt((100 * x) / n, 2)}%
          </span>
        </div>
      ))}
      <div>CIE ∅ {r.undefinedXY}</div>
      {Object.entries(s).map(([k, x]) => (
        <details key={k}>
          <summary>
            {tr(k)} · μ {fmt(x.mean)}
          </summary>
          <div>
            ↓ {fmt(x.min)} ↑ {fmt(x.max)} · σ {fmt(x.sd)} · σ² {fmt(x.variance)}
          </div>
          <div>
            {t('Mode', '최빈값')} {fmt(x.mode)} · ⚠ {x.low} / {x.high} ·{' '}
            {fmt(((x.high + x.low) / n) * 100, 2)}%
          </div>
          <div>
            {Object.entries(x.pct)
              .map(([q, v]) => 'P' + q + ' ' + fmt(v))
              .join(' · ')}
          </div>
        </details>
      ))}
    </>
  )
}
