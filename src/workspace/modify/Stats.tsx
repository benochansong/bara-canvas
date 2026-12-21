import { useState } from 'react'
import { useText } from '../../i18n'
import { useModify } from '../../stores/modify'
import { available } from '../../engines/precision/model'
import { factor, measurementFactor } from '../../engines/precision/math'
const units = ['px', 'mm', 'cm', 'm', 'in'] as const
const n = (v: number) => v.toLocaleString(undefined, { maximumFractionDigits: 6 })
export function Stats() {
  const t = useText(),
    { result, tab, plan } = useModify(),
    r = result?.selection
  const [u, set] = useState<(typeof units)[number]>('px')
  if (!r) return null
  const d = tab!.doc,
    p = available(d),
    a = d.marquee!.active!,
    b = r.mask,
    k = (p.mode === 'pixel' ? factor(u, d.resolution) : measurementFactor(p, d.resolution, u)) ** 2
  return (
    <>
      <label>
        {t.moUnit}
        <select value={u} onChange={(e) => set(e.target.value as typeof u)}>
          {units.map((k) => (
            <option key={k} value={k}>
              {k}²
            </option>
          ))}
        </select>
      </label>
      <small>
        {t.moThreshold} ≥ {plan.cut} · {t.moRegions} {plan.eight ? 8 : 4} · {t.moHoleCount}{' '}
        {plan.eight ? 4 : 8}
      </small>
      <table>
        <thead>
          <tr>
            <th />
            <th>{t.moOriginal}</th>
            <th>{t.moResult}</th>
          </tr>
        </thead>
        <tbody>
          {[
            [t.moBounds, ...[a, b].map((m) => m.box.x + ', ' + m.box.y)],
            ['W × H', ...[a, b].map((m) => m.box.width + ' × ' + m.box.height)],
            [t.moPixels, n(a.count), n(b.count)],
            [t.moArea, ...[a, b].map((m) => n((k * m.sum) / 255))],
            [
              t.moRatio,
              ...[a, b].map((m) => ((100 * m.sum) / (255 * m.width * m.height)).toFixed(3) + '%'),
            ],
            [t.moRegions, r.before.regions, r.after.regions],
            [t.moHoleCount, r.before.holes, r.after.holes],
            [t.moPartial, r.before.partial, r.after.partial],
            [t.moBoundaryPx, r.before.boundary, r.after.boundary],
            [t.moPerimeter, r.before.perimeter, r.after.perimeter],
          ].map(([k, x, y]) => (
            <tr key={k}>
              <td>{k}</td>
              <td>{x}</td>
              <td>{y}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <strong>
        {t.moChange} · {n((k * (b.sum - a.sum)) / 255)} {u}² (
        {a.sum ? (((b.sum - a.sum) / a.sum) * 100).toFixed(2) + '%' : '—'})
      </strong>
      <small>
        + {n(r.added)} {t.moAdded} · − {n(r.removed)} {t.moRemoved}
      </small>
    </>
  )
}
