import { useState, useMemo } from 'react'
import { hex } from '../../core/chroma/text'
import { coords } from '../../core/chroma/math'
import { ratio, passes } from '../../core/chroma/harmony/analysis'
import { angular } from '../../core/chroma/harmony/model'
import { collections } from '../../core/chroma/palette/collections'
import { type Analysis } from '../../core/chroma/extract/engine'
import { distance, harmonyFit, transport, masses } from '../../core/chroma/extract/interpret'
import { type Extracted } from '../../core/chroma/extract/cluster'
import { useT } from '../chroma/controls'
import { Histogram, pc, type PickColor } from './Charts'
const n = (x: number) => x.toFixed(3)
export function Pair({ list }: { list: Extracted[] }) {
  const t = useT(),
    a = list[0]?.color,
    b = list[1]?.color
  if (!a || !b) return null
  const value = ratio(a, b),
    [, ca, ha] = coords(a, 'oklch'),
    [, cb, hb] = coords(b, 'oklch')
  return (
    <div>
      <strong>
        {t('Text / background', '문자 / 배경')} {value.toFixed(2)} ∶ 1
      </strong>
      <p>
        AA {passes(value)[0] ? '✓' : '×'} · AAA {passes(value)[2] ? '✓' : '×'} · ΔOK{' '}
        {n(distance(a, b))}
        {ca > 0.023 && cb > 0.023 ? ' · Δh ' + Math.abs(angular(ha, hb)).toFixed(1) + '°' : ''}
      </p>
    </div>
  )
}
export function Insights({ r, pick }: { r: Analysis; pick: PickColor }) {
  const t = useT(),
    d = r.colorDistribution,
    f = r.fingerprint,
    items = r.extractedColors
  const [custom, set] = useState('0,45,135')
  const fit = useMemo(
    () =>
      harmonyFit(
        items,
        custom
          .split(',')
          .map((v) => Number(v) || 0)
          .slice(0, 16),
      ),
    [items, custom],
  )
  return (
    <>
      <div className="ea-cap">
        {t('Color Fingerprint', '색상 특성 정보')} · v{f.version}
      </div>
      <div
        className="ea-grid"
        style={{ gridTemplateColumns: 'repeat(' + r.settings.grid + ',1fr)' }}
      >
        {f.spatial.map((v, i) => (
          <span
            key={i}
            style={{ background: v.color ? hex(v.color) : 'transparent' }}
            title={(v.color ? hex(v.color) : '—') + ' · ' + pc(v.mass)}
          />
        ))}
      </div>
      <div className="ea-row">
        <span>
          {t('Warm', '난색')} {pc(f.warm)}
        </span>
        <span>
          {t('Cool', '한색')} {pc(f.cool)}
        </span>
        <span>
          {t('Neutral', '무채색')} {pc(f.neutral)}
        </span>
      </div>
      <small>
        {t('Relative warmth', '상대 온감')} {n(d.temperature)} · {t('Diversity', '다양성')}{' '}
        {n(f.diversity)}
      </small>
      <Histogram label="Hue" data={f.hue} color="hue" />
      <p>
        {t('Hue · peak / mean / range', '색상각 · 최빈 / 평균 / 범위')}{' '}
        {d.dominant?.toFixed(1) ?? '—'}° / {d.mean?.toFixed(1) ?? '—'}° / {d.range.toFixed(1)}°
      </p>
      <details>
        <summary>{t('Hue families & RGB', '색상군 및 RGB')}</summary>
        {d.families.map((v, i) => (
          <div key={i} className="ea-row">
            {
              ['Red', 'Orange', 'Yellow', 'Green', 'Cyan', 'Blue', 'Purple', 'Magenta', 'Neutral'][
                i
              ]
            }
            <span>{pc(v)}</span>
          </div>
        ))}
        {d.rgb.map((v, i) => (
          <Histogram
            key={i}
            label={'RGB'[i]!}
            data={v}
            color={['#fa7777', '#54d8ac', '#71a3ff'][i]}
          />
        ))}
      </details>
      <div className="ea-cap">{t('Color Statistics', '색상 통계')}</div>
      {[r.lightnessStatistics, r.luminance, r.saturationStatistics, r.chroma, r.alpha].map(
        (s, i) => {
          const label = [
            t('Lightness · OKLab L', '명도 · OKLab L'),
            'Linear Y',
            t('Saturation · HSV S', '채도 · HSV S'),
            'OKLCH C',
            'Alpha',
          ][i]!
          return (
            <div key={label}>
              <div className="ea-row">
                {label}
                <b>
                  μ {n(s.mean)} · σ {n(s.sd)}
                </b>
              </div>
              <Histogram data={s.histogram} label={label} />
              <small>
                {t('Min / median / max', '최소 / 중앙 / 최대')} {n(s.min)} / {n(s.median)} /{' '}
                {n(s.max)} · P05–95 {n(s.p05)}–{n(s.p95)}
              </small>
            </div>
          )
        },
      )}
      <p>
        {t('Shadow / mid / light', '암부 / 중간 / 명부')} · {d.tones.map(pc).join(' / ')}
        <br />
        {r.settings.measure} · {d.levels.map(pc).join(' / ')}
      </p>
      <div className="ea-cap">{t('Contrast', '대비')}</div>
      {Object.entries(f.contrast).map(([key, value]) => (
        <div className="ea-row" key={key}>
          {key}
          <b>{n(value)}</b>
        </div>
      ))}
      <Pair list={items} />
      <div className="ea-cap">{t('Harmony · angular fit', '조화 규칙 · 각도 유사도')}</div>
      <input aria-label="Custom harmony" value={custom} onChange={(e) => set(e.target.value)} />
      {fit.map((v) => (
        <div key={v.rule} className="ea-row">
          {v.rule}
          <meter min={0} max={100} value={v.score} />
          {v.score.toFixed(1)}
        </div>
      ))}
      <div className="ea-cap">
        {t('Cinematic · palette similarity', '시네마틱 · 팔레트 유사도')}
      </div>
      {collections
        .filter((p) => p.category === 'Cinematic')
        .map((p) => ({ p, s: 1 - transport(f.palette, masses(p)) }))
        .sort((a, b) => b.s - a.s)
        .map(({ p, s }) => (
          <div className="ea-row" key={p.id}>
            {p.name}
            <span>{pc(s)}</span>
          </div>
        ))}
      <div className="ea-cap">{t('Dominant Color', '대표 색상')}</div>
      {(
        [
          'dominantColor',
          'frequent',
          'average',
          'median',
          'brightest',
          'darkest',
          'saturated',
          'accent',
        ] as const
      ).map((k) => {
        const color = r[k]
        return (
          <button
            key={k}
            disabled={!color || !items.length}
            className="ea-row"
            onClick={() => {
              if (color)
                pick(
                  items.reduce((a, b) =>
                    distance(a.color, color) < distance(b.color, color) ? a : b,
                  ),
                )
            }}
          >
            {k}
            <span>{color && hex(color)}</span>
            <i style={{ background: color ? hex(color) : 'transparent' }} />
          </button>
        )
      })}
      <small>
        {r.unique ?? '>262144'} RGB · {r.quantized ? '5 bit bins' : 'RGB8'} · {r.iterations}{' '}
        iterations {r.converged ? '✓' : '…'}
      </small>
    </>
  )
}
