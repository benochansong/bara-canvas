import { useState } from 'react'
import { Maximize2, X, GripVertical } from 'lucide-react'
import { Chart } from './Plot'
import { Select } from './ui'
import { useT } from '../chroma/controls'
import { plots, type Look, type Range, type Plot } from '../../core/chroma/scopes/model'
import { type Cursor, fmt } from './chart'
import type { Result } from '../../core/chroma/scopes/engine'
export function Panels({
  v,
  r,
  on,
  cursor,
  range,
  layout,
  reference,
}: {
  v: Look
  r: Result
  on: (r: Range) => void
  cursor?: Cursor
  range?: Range
  layout: (v: Partial<Look['layout']>) => void
  reference?: Result
}) {
  const [full, focus] = useState(-1),
    t = useT()
  const a = v.layout.plots,
    count = a.length,
    half = v.layout.split + 'fr ' + (100 - v.layout.split) + 'fr',
    rows = v.layout.rows + 'fr ' + (100 - v.layout.rows) + 'fr'
  const single = full >= 0 && full < count,
    wide = v.layout.dock !== 'Right'
  const cols = single ? 1 : wide ? (count === 4 ? 2 : Math.min(count, 3)) : Math.ceil(count / 3)
  const swap = (i: number, j: number) => {
    if (i === j || i < 0 || i >= count || !Number.isInteger(i)) return
    const b = [...a]
    b.splice(j, 1, b.splice(i, 1, a[j]!)[0]!)
    layout({ plots: b })
  }
  return (
    <div
      className={'ss-panels' + (single ? ' ss-focus' : '')}
      style={{
        gridTemplateColumns: cols === 2 ? half : 'repeat(' + cols + ',minmax(0,1fr))',
        gridTemplateRows: !single && Math.ceil(count / cols) === 2 ? rows : undefined,
      }}
    >
      {a.map((p, i) => {
        if (single && i !== full) return null
        const f = r.flags,
          s = r.statistics,
          n = r.validSampleCount || 1
        const info = (
          {
            Exposure:
              'μ ' +
              fmt(s.Signal.mean) +
              ' · P50 ' +
              fmt(s.Signal.median) +
              ' · ↑ ' +
              fmt(r.headroom),
            Gamut: '− ' + (f.Negative || 0) + ' · + ' + (f.Above || 0) + ' · xy ∅ ' + r.undefinedXY,
            Clipping:
              '⚠ ' +
              fmt(((f.Clipping || 0) / n) * 100, 2) +
              '% · R ' +
              (s.R.low + s.R.high) +
              ' G ' +
              (s.G.low + s.G.high) +
              ' B ' +
              (s.B.low + s.B.high),
            Balance: 'μ RGB ' + [s.R, s.G, s.B].map((s) => fmt(s.mean)).join(' · '),
            Saturation: 'HSV μ ' + fmt(s.HSV.mean) + ' · max ' + fmt(s.HSV.max),
          } as Partial<Record<Plot, string>>
        )[p]
        return (
          <article
            key={i}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              swap(parseInt(e.dataTransfer.getData('application/x-bara-panel')), i)
            }}
          >
            <div className="ss-title">
              <button
                aria-label={t('Move panel', '패널 이동')}
                draggable
                onDragStart={(e) => e.dataTransfer.setData('application/x-bara-panel', String(i))}
                onClick={() => swap(i, (i + 1) % count)}
              >
                <GripVertical size={13} />
              </button>
              <Select
                hide
                label={t('Scope ', '스코프 ') + (i + 1)}
                v={p}
                list={plots}
                on={(q) => layout({ plots: a.map((v, j) => (j === i ? q : v)) })}
              />
              <span>{p === 'Waveform' ? r.options.basis : ''}</span>
              <button
                aria-label={t('Focus panel', '패널 확대')}
                onClick={() => focus(single ? -1 : i)}
              >
                <Maximize2 size={12} />
              </button>
              {count > 1 && (
                <button
                  aria-label={t('Close panel', '패널 닫기')}
                  onClick={() => {
                    focus(-1)
                    layout({ plots: a.filter((_, k) => i !== k) })
                  }}
                >
                  <X size={13} />
                </button>
              )}
            </div>
            <Chart p={p} v={v} r={r} cursor={cursor} range={range} on={on} compare={reference} />
            {info && <small>{info}</small>}
          </article>
        )
      })}
    </div>
  )
}
