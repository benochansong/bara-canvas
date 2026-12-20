import { useState, useMemo } from 'react'
import { Dialog } from '../../components/Dialog'
import { useText, type TextKey } from '../../i18n'
import { useLasso, update, configure } from '../../stores/lasso'
import { ui, useSelection, views } from '../../stores/selection'
import type { Tab } from '../../stores/workspace'
import { defaults, builtins, type Options } from '../../engines/lasso/settings'
import { box, type SavedPath } from '../../engines/lasso/path'
import { compute, loadPath, manage } from '../../services/lasso'
import { Num } from '../selection/Options'
const dismiss = () => update({ panel: undefined })
function Settings() {
  const o = useLasso((s) => s.options),
    t = useText(),
    s = useSelection()
  function number(k: keyof Options, label: TextKey, min: number, max: number, unit = '') {
    return (
      <Num
        label={t[label] + unit}
        min={min}
        max={max}
        value={Number(o[k])}
        set={(v) => configure({ [k]: v })}
      />
    )
  }
  function flag(k: keyof Options, label: TextKey) {
    return (
      <label>
        <input type="checkbox" checked={!!o[k]} onChange={() => configure({ [k]: !o[k] })} />
        {t[label]}
      </label>
    )
  }
  return (
    <>
      <h3>{t.lpFree}</h3>
      <div className="lp-grid">
        <label>
          {t.lpStable}
          <select
            value={[0, 10, 20, 65].includes(o.amount) ? o.amount : -1}
            onChange={(e) => configure({ amount: Number(e.target.value) })}
          >
            {(['lpOff', 'lpLight', 'lpBalanced', 'lpStrong', 'lpCustom'] as const).map((k, i) => (
              <option value={[0, 10, 20, 65, -1][i]} disabled={i === 4} key={k}>
                {t[k]}
              </option>
            ))}
          </select>
        </label>
        {number('amount', 'selPower', 0, 100, ' %')}
        {number('sample', 'lpSample', 0, 20, ' px')}
        {number('delay', 'lpDelay', 0, 200, ' ms')}
        {number('smooth', 'lpSmoothing', 0, 100, ' %')}
        {number('corner', 'lpCorner', 0, 180, ' °')}
        {number('deviation', 'lpDeviation', 0, 100, ' px')}
        {number('simplify', 'lpSimplify', 0, 20, ' px')}
      </div>
      <h3>{t.lpPoly}</h3>
      <div className="lp-grid">
        <label>
          {t.lpRule}
          <select
            value={o.rule}
            onChange={(e) => configure({ rule: e.target.value as Options['rule'] })}
          >
            <option value="evenodd">{t.lpEven}</option>
            <option value="nonzero">{t.lpWinding}</option>
          </select>
        </label>
        {number('close', 'lpAuto', 3, 30, ' px')}
        {number('angle', 'lpAngle', 0.1, 180, ' °')}
        <select
          aria-label={t.lpAngle}
          value={o.angle}
          onChange={(e) => configure({ angle: +e.target.value })}
        >
          {[1, 5, 10, 15, 22.5, 30, 45, 60, 90].map((n) => (
            <option key={n} value={n}>
              {n}°
            </option>
          ))}
          {![1, 5, 10, 15, 22.5, 30, 45, 60, 90].includes(o.angle) && (
            <option disabled value={o.angle}>
              {t.lpCustom}
            </option>
          )}
        </select>
        {flag('snap', 'lpSnap')}
        {number('tolerance', 'lpTolerance', 1, 40, ' px')}
        {flag('snapPixel', 'precSnapPixel')}
        {flag('snapGrid', 'precSnapGrid')}
        {flag('snapGuide', 'precSnapGuide')}
        {flag('objects', 'lpObjects')}
        {flag('points', 'lpPoints')}
        {flag('auto', 'lpScroll')}
        {number('margin', 'lpMargin', 8, 100, ' px')}
        {number('speed', 'lpMax', 10, 3000, ' px/s')}
      </div>
      <h3>{t.lpPreview}</h3>
      <div className="lp-grid">
        {flag('path', 'lpPath')}
        {flag('showPoints', 'lpNodes')}
        {flag('closing', 'lpClosing')}
        {flag('fill', 'lpFill')}
        {flag('length', 'lpLength')}
        {flag('degrees', 'lpDegrees')}
        {number('opacity', 'lpOpacity', 0, 100, ' %')}
        <label>
          {t.lpColor}
          <input
            type="color"
            value={o.color}
            onChange={(e) => configure({ color: e.target.value })}
          />
        </label>
        <label>
          {t.selView}
          <select
            value={s.view}
            onChange={(e) => ui({ quick: false, view: e.target.value as typeof s.view })}
          >
            {views.map((k) => (
              <option key={k} value={k}>
                {t[k]}
              </option>
            ))}
          </select>
        </label>
        <Num
          label={t.opacity}
          value={s.opacity}
          min={0}
          max={100}
          set={(opacity) => ui({ opacity })}
        />
      </div>
      <footer>
        <button onClick={() => configure(defaults)}>{t.lpReset}</button>
        <button className="primary" onClick={dismiss}>
          {t.close}
        </button>
      </footer>
    </>
  )
}
function Presets() {
  const { custom, options } = useLasso(),
    t = useText(),
    [i, pick] = useState(0),
    [name, set] = useState('')
  const list = [
    ...builtins.map((v, i) => ({ name: t[('lp' + i) as TextKey], value: { ...defaults, ...v } })),
    ...custom,
  ]
  const current = list[i]!,
    j = i - builtins.length
  function save(value: Options) {
    configure({}, [...custom, { name: name.trim() || current.name + ' +', value }])
    pick(list.length)
    set('')
  }
  return (
    <>
      <select
        size={10}
        style={{ height: 'auto', width: '93%' }}
        aria-label={t.lpPresets}
        value={i}
        onChange={(e) => {
          pick(+e.target.value)
          set('')
        }}
      >
        {list.map((p, n) => (
          <option key={n} value={n}>
            {p.name}
          </option>
        ))}
      </select>
      <div>
        {t[current.value.type]} · {t.selFeather} {current.value.radius}px · {t.lpStable}{' '}
        {current.value.amount}%
      </div>
      <label>
        {t.lpName}
        <input
          maxLength={80}
          value={name}
          onChange={(e) => set(e.target.value)}
          placeholder={current.name}
        />
      </label>
      <div className="sel-row">
        <button disabled={!name.trim() || custom.length >= 64} onClick={() => save(options)}>
          {t.lpStore}
        </button>
        <button disabled={custom.length >= 64} onClick={() => save(current.value)}>
          {t.lpCopy}
        </button>
        <button
          disabled={j < 0 || !name.trim()}
          onClick={() =>
            configure(
              {},
              custom.map((p, k) => (k === j ? { ...p, name: name.trim() } : p)),
            )
          }
        >
          {t.lpChange}
        </button>
        <button
          disabled={j < 0}
          onClick={() => {
            pick(0)
            configure(
              {},
              custom.filter((_, k) => k !== j),
            )
          }}
        >
          {t.lpRemove}
        </button>
      </div>
      <footer>
        <button onClick={() => configure(defaults)}>{t.lpReset}</button>
        <button
          className="primary"
          onClick={() => {
            configure(current.value)
            dismiss()
          }}
        >
          {t.lpUse}
        </button>
      </footer>
    </>
  )
}
function Thumb({ s }: { s: SavedPath }) {
  const data = useMemo(() => {
    const b = box(s.points),
      m = Math.max(b.width, b.height) * 0.08
    return {
      view: [b.x - m, b.y - m, b.width + 2 * m, b.height + 2 * m].join(' '),
      d:
        'M' +
        s.points
          .filter((_, i) => i % Math.max(1, Math.ceil(s.points.length / 1024)) === 0)
          .map((p) => p.x + ' ' + p.y)
          .join('L') +
        'Z',
    }
  }, [s.points])
  return (
    <svg viewBox={data.view}>
      <path
        d={data.d}
        fillRule={s.rule}
        fill="#54c8ff99"
        stroke="#54c8ff"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
function Paths({ tab }: { tab: Tab }) {
  const v = useLasso(),
    t = useText(),
    paths = tab.doc.marquee?.paths ?? [],
    [id, pick] = useState(v.source),
    s = paths.find((p) => p.id === id)
  const [name, set] = useState(s?.name ?? t.lpPaths + ' ' + (paths.length + 1))
  return (
    <>
      <div>{t.lpHint}</div>
      <label>
        {t.lpName}
        <input
          className="lp-name"
          value={name}
          maxLength={120}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <div className="sel-row">
        <button
          disabled={v.busy || !v.path.closed || !name.trim()}
          onClick={() => void compute('save', name)}
        >
          {t.lpSave}
        </button>
        <button
          disabled={v.busy || !s || s.id !== v.source || !v.path.closed || !name.trim()}
          onClick={() => void compute('save', name, s!.id)}
        >
          {t.lpUpdate}
        </button>
      </div>
      <div className="sel-list">
        {paths.map((p) => (
          <button
            key={p.id}
            aria-pressed={id === p.id}
            onClick={() => {
              pick(p.id)
              set(p.name)
            }}
          >
            <Thumb s={p} />
            <span>
              {p.name}
              <small>
                {p.points.length} · {t.selFeather} {p.radius}px · v{p.revision}
              </small>
            </span>
          </button>
        ))}
      </div>
      {s && (
        <>
          <div className="sel-row">
            <button disabled={!name.trim()} onClick={() => manage(tab, s, 'lpRename', name)}>
              {t.lpRename}
            </button>
            <button
              disabled={paths.length >= 64}
              onClick={() =>
                manage(
                  tab,
                  s,
                  'lpDuplicate',
                  name === s.name ? s.name.slice(0, 118) + ' +' : name || s.name,
                )
              }
            >
              {t.lpDuplicate}
            </button>
            <button onClick={() => manage(tab, s, 'lpDelete', name)}>{t.lpDelete}</button>
          </div>
          <footer>
            <button onClick={() => loadPath(s)}>{t.lpLoad}</button>
            <button className="primary" onClick={() => loadPath(s, true)}>
              {t.lpConvert}
            </button>
          </footer>
        </>
      )}
      {v.error && <small role="alert">{t[v.error]}</small>}
    </>
  )
}
export function Panel({ tab }: { tab: Tab }) {
  const t = useText(),
    p = useLasso((s) => s.panel)
  return (
    <Dialog
      title={p === 'paths' ? t.lpPaths : p === 'presets' ? t.lpPresets : t.lpSettings}
      className="sel-dialog lp-panel"
      dismiss={dismiss}
    >
      {p === 'paths' ? <Paths tab={tab} /> : p === 'presets' ? <Presets /> : <Settings />}
    </Dialog>
  )
}
