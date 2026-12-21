import { useState } from 'react'
import { Dialog } from '../../components/Dialog'
import { useText, type TextKey } from '../../i18n'
import { configure, useLasso } from '../../stores/lasso'
import { useMagnetic, configureMagnet as set, show } from '../../stores/magnetic'
import {
  sources,
  methods,
  qualities,
  cursors,
  views,
  initial,
  presets,
  type Tracking,
} from '../../engines/magnetic/settings'
import { Num } from '../selection/Options'
const dismiss = () => show({ panel: undefined })
function Settings() {
  const t = useText(),
    o = useMagnetic((m) => m.options),
    s = useMagnetic((m) => m.style),
    v = useLasso((l) => l.options)
  const number = (k: keyof Tracking, key: TextKey, max = 100, min = 0) => (
    <Num label={t[key]} value={Number(o[k])} min={min} max={max} set={(n) => set({ [k]: n })} />
  )
  const flag = (k: keyof Tracking, key: TextKey) => (
    <label>
      <input type="checkbox" checked={!!o[k]} onChange={() => set({ [k]: !o[k] })} />
      {t[key]}
    </label>
  )
  const choice = (
    label: TextKey,
    values: readonly TextKey[],
    value: string,
    on: (k: string) => void,
  ) => (
    <label>
      {t[label]}
      <select value={value} onChange={(e) => on(e.target.value)}>
        {values.map((k) => (
          <option key={k} value={k}>
            {t[k]}
          </option>
        ))}
      </select>
    </label>
  )
  return (
    <>
      <h3>{t.mgDetection}</h3>
      <div className="lp-grid">
        {choice('mgDetection', methods, o.method, (k) => set({ method: k as Tracking['method'] }))}
        {choice('mgLayer', sources, o.source, (k) => set({ source: k as Tracking['source'] }))}
        {flag('effects', 'mgEffects')}
        {flag('premultiply', 'mgPremultiply')}
        {number('light', 'mgWeight')}
        {number('color', 'mgColorWeight')}
        {number('alpha', 'mgAlphaWeight')}
        {number('cutoff', 'mgCutoff', 1)}
      </div>
      <h3>{t.mgNoise}</h3>
      <div className="lp-grid">
        {number('sigma', 'mgSigma', 3)}
        {flag('adaptive', 'mgAdaptive')}
        {number('low', 'mgLow', o.high)}
        {number('high', 'mgHigh', 1, o.low)}
      </div>
      <h3>{t.mgTracking}</h3>
      <div className="lp-grid">
        {flag('auto', 'mgAuto')}
        {flag('screen', 'mgScreen')}
        {number('direction', 'mgDirection')}
        {number('stability', 'mgStability')}
        {number('gap', 'mgGap', 200)}
        {number('penalty', 'mgPenalty')}
        {number('weak', 'mgWeak', 1)}
        <Num
          label={t.lpSmoothing}
          value={v.smooth}
          min={0}
          max={100}
          set={(smooth) => configure({ smooth })}
        />
        {choice('mgPerformance', qualities, o.quality, (k) =>
          set({ quality: k as Tracking['quality'] }),
        )}
        {choice('mgCursor', cursors, s.cursor, (k) => set({}, { cursor: k as typeof s.cursor }))}
      </div>
      <h3>{t.mgPreview}</h3>
      <div className="lp-grid">
        {choice('mgPreview', views, s.view, (k) => {
          set({}, { view: k as typeof s.view })
          show({ show: true })
        })}
        <Num
          label={t.lpOpacity}
          value={s.opacity}
          min={0}
          max={100}
          set={(opacity) => set({}, { opacity })}
        />
        <label>
          {t.mgOverlay}
          <input
            type="color"
            value={s.color}
            onChange={(e) => set({}, { color: e.target.value })}
          />
        </label>
        <label>
          {t.lpColor}
          <input
            type="color"
            value={v.color}
            onChange={(e) => configure({ color: e.target.value })}
          />
        </label>
        {(
          [
            ['region', 'mgRegion'],
            ['target', 'mgTarget'],
            ['diagnostics', 'mgDiagnostics'],
          ] as const
        ).map(([k, l]) => (
          <label key={k}>
            <input type="checkbox" checked={s[k]} onChange={() => set({}, { [k]: !s[k] })} />
            {t[l]}
          </label>
        ))}
        {(
          [
            ['showPoints', 'lpNodes'],
            ['closing', 'lpClosing'],
            ['fill', 'lpFill'],
          ] as const
        ).map(([k, l]) => (
          <label key={k}>
            <input type="checkbox" checked={v[k]} onChange={() => configure({ [k]: !v[k] })} />
            {t[l]}
          </label>
        ))}
      </div>
      <footer>
        <button onClick={() => set(initial)}>{t.lpReset}</button>
      </footer>
    </>
  )
}
function Presets() {
  const t = useText(),
    c = useMagnetic((m) => m.custom),
    o = useMagnetic((m) => m.options)
  const [index, pick] = useState(0),
    [name, edit] = useState('')
  const j = index - presets.length,
    custom = c[j],
    value = custom?.value ?? { ...initial, ...presets[index] },
    valid = name.trim() && !c.some((p) => p.name === name.trim())
  const save = (value: Tracking) => {
    set({}, {}, [...c, { name: name.trim(), value }])
    pick(c.length + presets.length)
    edit('')
  }
  return (
    <>
      <select size={9} value={index} onChange={(e) => pick(+e.target.value)}>
        {presets.map((_, i) => (
          <option key={i} value={i}>
            {t[('mg' + i) as TextKey]}
          </option>
        ))}
        {c.map((p, i) => (
          <option key={p.name} value={i + presets.length}>
            {p.name}
          </option>
        ))}
      </select>
      <p>
        {t[value.method]} · {t.mgWidth} {value.width} px · {t.mgContrast} {value.contrast} ·{' '}
        {t.mgFrequency} {value.frequency}
      </p>
      <label>
        {t.lpName}
        <input maxLength={80} value={name} onChange={(e) => edit(e.target.value)} />
      </label>
      <div className="sel-row">
        <button disabled={!valid || c.length >= 64} onClick={() => save(o)}>
          {t.lpStore}
        </button>
        <button disabled={!valid || c.length >= 64} onClick={() => save(value)}>
          {t.lpCopy}
        </button>
        <button
          disabled={!custom || !valid}
          onClick={() => {
            set(
              {},
              {},
              c.map((p, i) => (i === j ? { ...p, name: name.trim() } : p)),
            )
            edit('')
          }}
        >
          {t.lpChange}
        </button>
        <button
          disabled={!custom}
          onClick={() => {
            set(
              {},
              {},
              c.filter((_, i) => i !== j),
            )
            pick(0)
          }}
        >
          {t.lpRemove}
        </button>
      </div>
      <footer>
        <button onClick={() => set(initial)}>{t.lpReset}</button>
        <button
          className="primary"
          onClick={() => {
            set(value)
            dismiss()
          }}
        >
          {t.lpUse}
        </button>
      </footer>
    </>
  )
}
export function Advanced({ panel }: { panel: 'mgSettings' | 'mgPresets' }) {
  const t = useText()
  return (
    <Dialog title={t[panel]} className="sel-dialog lp-panel mg-panel" dismiss={dismiss}>
      {panel === 'mgSettings' ? <Settings /> : <Presets />}
    </Dialog>
  )
}
