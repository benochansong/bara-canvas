import { Options, useT } from '../chroma/controls'
import { fields, type Preferences } from '../../core/chroma/palette/storage'
import { basic, families, metrics, thresholds, type Metric } from '../../core/chroma/palette/search'
import type { Palette } from '../../core/chroma/palette/model'
import type { Color } from '../../core/chroma/math'
import { Check, code, useLabel } from './common'
export const comparison = {
  ref: undefined as Color | undefined,
  metric: '00' as Metric,
  max: 5,
  ground: '',
  nearest: false,
}
export function Filters({
  f,
  filter,
  prefs,
  configure,
  sim,
  compare,
  all,
}: {
  f: typeof basic
  filter: (f: typeof basic) => void
  prefs: Preferences
  configure: (v: Partial<Preferences>) => void
  sim: typeof comparison
  compare: (s: typeof comparison) => void
  all: Palette[]
}) {
  const t = useT(),
    label = useLabel()
  return (
    <div className="pl-filters">
      <div className="pl-row">
        {(['role', 'tag'] as const).map((k) => (
          <input
            key={k}
            value={f[k]}
            aria-label={k === 'role' ? label('Role') : t('Tag', '태그')}
            placeholder={k === 'role' ? label('Role') : t('Tag', '태그')}
            onChange={(e) => filter({ ...f, [k]: e.target.value })}
          />
        ))}
        <Options
          label={t('Family', '색상 분류')}
          items={['', ...families]}
          value={f.family}
          display={(v) => (v ? label(v) : t('Family', '색상 분류'))}
          on={(family) => filter({ ...f, family })}
        />
        <Options
          label={t('Category', '분류')}
          value={f.category}
          items={['', ...new Set(all.map((p) => p.category))]}
          display={(v) => v || t('Category', '분류')}
          on={(category) => filter({ ...f, category })}
        />
        <Options
          label={t('Scope', '저장 범위')}
          items={['', 'builtin', 'user', 'project']}
          display={(x) => label(x || 'All')}
          value={f.scope}
          on={(scope) => filter({ ...f, scope })}
        />
      </div>
      <div className="pl-row">
        {(['minL', 'maxL', 'minC', 'maxC', 'minA', 'maxA'] as const).map((k) => (
          <label key={k}>
            {k}
            <input
              type="number"
              value={f[k]}
              min="0"
              max="1"
              step=".05"
              onChange={(e) => filter({ ...f, [k]: +e.target.value })}
            />
          </label>
        ))}
        <Check on={(fav) => filter({ ...f, fav })} value={f.fav}>
          ★
        </Check>
        <Check value={f.locked} on={(locked) => filter({ ...f, locked })}>
          ▣
        </Check>
      </div>
      <div className="pl-wrap">
        {fields.map((k) => (
          <button
            key={k}
            aria-pressed={prefs.fields.includes(k)}
            onClick={() =>
              configure({
                fields: prefs.fields.includes(k)
                  ? prefs.fields.filter((x) => x !== k)
                  : [...prefs.fields, k],
              })
            }
          >
            {label(k)}
          </button>
        ))}
      </div>
      {sim.ref && (
        <>
          <div className="pl-row">
            <b>{code(sim.ref)}</b>
            <Options
              label={t('Metric', '비교 방식')}
              items={metrics}
              value={sim.metric}
              display={(x) =>
                x === '00'
                  ? 'ΔE 2000'
                  : x === '76'
                    ? 'ΔE 76'
                    : x === 'ok'
                      ? 'OKLab'
                      : x.toUpperCase()
              }
              on={(metric) => compare({ ...sim, metric, max: thresholds[metric] })}
            />
            <input
              type="number"
              min="0"
              step=".01"
              aria-label={t('Threshold', '범위')}
              value={sim.max}
              onChange={(e) => compare({ ...sim, max: +e.target.value })}
            />
            <Check value={sim.nearest} on={(nearest) => compare({ ...sim, nearest })}>
              {t('Nearest', '가까운 순')}
            </Check>
            <Check value={!!sim.ground} on={(b) => compare({ ...sim, ground: b ? '#ffffff' : '' })}>
              α
            </Check>
            {sim.ground && (
              <input
                type="color"
                aria-label={t('Backdrop', '배경색')}
                value={sim.ground}
                onChange={(e) => compare({ ...sim, ground: e.target.value })}
              />
            )}
          </div>
          <small>
            {t(
              'Alpha uses source-over on the chosen sRGB backdrop.',
              '알파를 켜면 지정한 sRGB 바탕 위에 합성해 비교합니다.',
            )}
          </small>
        </>
      )}
      <button
        onClick={() => {
          filter(basic)
          compare(comparison)
        }}
      >
        {t('Reset filters', '필터 초기화')}
      </button>
    </div>
  )
}
