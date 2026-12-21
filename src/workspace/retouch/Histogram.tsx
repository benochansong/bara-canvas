import { useEffect, useState } from 'react'
import { channels, scopes, useRetouch, updateRT } from '../../stores/retouch'
import { useBrush } from '../../stores/brush'
import { useText } from '../../i18n'
import { sample } from '../../engines/magnetic/source'
import { initial } from '../../engines/magnetic/settings'
import { statistics } from '../../engines/retouch/analysis'
import { bounds, intersection, nonempty } from '../../engines/render/regions'
import { at } from '../../engines/selection/mask'
import { Choice } from '../clone/Panel'
import { usePreview } from './Overlay'
export function Histogram() {
  const t = useText(),
    { channel, scope, cursor, threshold } = useRetouch(),
    doc = usePreview(),
    size = useBrush((s) => s.settings.size)
  const [result, show] = useState<{ stats: ReturnType<typeof statistics>; approx: boolean }>()
  useEffect(() => {
    if (!doc) return
    const timer = setTimeout(() => {
      const x = cursor?.x ?? doc.width / 2,
        y = cursor?.y ?? doc.height / 2
      const local = scope === 'rtLocalArea',
        mask = scope === 'rtSelection' ? doc.marquee?.active : undefined
      const b = local
        ? intersection(bounds(doc), { x: x - size / 2, y: y - size / 2, width: size, height: size })
        : (mask?.box ?? bounds(doc))
      if (!nonempty(b)) {
        show(undefined)
        return
      }
      const scale = Math.max(1, Math.ceil(Math.max(b.width, b.height) / 512))
      const box = {
        x: Math.floor(b.x / scale),
        y: Math.floor(b.y / scale),
        width: Math.ceil(b.width / scale),
        height: Math.ceil(b.height / scale),
      }
      const layer = doc.layers.find((l) => l.id === doc.activeLayerId)
      const single = scope === 'rtLayer'
      const read = sample(
        doc,
        { ...initial, source: single && !layer?.retouch ? 'mgRendered' : 'mgAll', effects: true },
        box,
        scale,
      )
      const stats = statistics(
        read,
        threshold,
        mask
          ? (u, v) =>
              at(mask, Math.floor((u + box.x + 0.5) * scale), Math.floor((v + box.y + 0.5) * scale))
          : undefined,
      )
      show({ stats, approx: scale > 1 })
    }, 130)
    return () => clearTimeout(timer)
  }, [scope, cursor, size, doc, threshold])
  const st = result?.stats
  return (
    <>
      <Choice label={t.rtScope} items={scopes} value={scope} set={(scope) => updateRT({ scope })} />
      <Choice
        label={t.rtChannel}
        items={channels}
        value={channel}
        set={(channel) => updateRT({ channel })}
      />
      {st && (
        <>
          <svg className="rt-chart" viewBox="0 0 256 84" aria-label={t.rtHistogram}>
            {(channel === 'crRGB'
              ? (['crRed', 'crGreenChannel', 'crBlueChannel'] as const)
              : [channel]
            ).map((key, i) => {
              const bin = st.bins[key],
                peak = Math.max(1, ...bin)
              return (
                <path
                  key={key}
                  fill={channel === 'crRGB' ? ['#ff6e68', '#4edc91', '#649bff'][i] : '#99cffb'}
                  opacity=".72"
                  d={
                    'M0 84 ' +
                    Array.from(
                      bin,
                      (n, u) => 'L' + u + ' ' + (83 - Math.sqrt(n / peak) * 81).toFixed(1),
                    ).join(' ') +
                    ' L255 84Z'
                  }
                />
              )
            })}
          </svg>
          <small>
            {result.approx ? t.rtApprox + ' · ' : ''}
            {t.rtHistogramHint}
          </small>
          <div className="rt-grid">
            {[
              [t.rtMean, st.mean.toFixed(2)],
              [t.rtMinMax, st.min + ' / ' + st.max],
              [t.rtDeviation, st.sd.toFixed(2)],
              [t.rtHighlight, st.high.toFixed(2) + '%'],
              [t.rtShadow, st.low.toFixed(2) + '%'],
            ].map(([label, n]) => (
              <div key={label}>
                {label}
                <b>{n}</b>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  )
}
