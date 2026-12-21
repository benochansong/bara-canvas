import { Entry } from '../refine/Entry'
import { MagneticOptions } from '../magnetic/Options'
import {
  Check,
  FolderOpen,
  Undo2,
  Redo2,
  Settings2,
  SlidersHorizontal,
  X,
  ScanEye,
  PanelsTopLeft,
} from 'lucide-react'
import { useText } from '../../i18n'
import { configure, useLasso, update } from '../../stores/lasso'
import type { Tab } from '../../stores/workspace'
import { ui, useSelection } from '../../stores/selection'
import { tools, type Options } from '../../engines/lasso/settings'
import {
  close,
  discard,
  edit,
  preview,
  push,
  select,
  travel,
  compute,
  resetPath,
} from '../../services/lasso'
import { Modes, Num } from '../selection/Options'
import { Panel } from './Panel'
import './lasso.css'
export default function LassoOptions({ tab }: { tab: Tab }) {
  const t = useText(),
    v = useLasso(),
    o = v.options,
    p = v.path,
    selected = v.pick.length > 0,
    edge = v.edge >= 0,
    q = useSelection((s) => s.quick)
  if (o.type === 'lpMagnetic') return <MagneticOptions tab={tab} />
  const action = p.closed ? t.lpApply : t.lpClose
  return (
    <>
      <div className="options sel-options lp-options">
        <select
          aria-label={t.lasso}
          value={o.type}
          onChange={(e) => configure({ type: e.target.value as Options['type'] })}
        >
          {tools.map((k) => (
            <option key={k} value={k}>
              {t[k]}
            </option>
          ))}
        </select>
        <Modes
          value={v.mode ?? o.mode}
          on={(mode) => {
            if (!v.mode) configure({ mode })
          }}
        />
        <Entry tab={tab} />
        <i />
        <Num
          label={t.selFeather}
          value={o.radius}
          set={(radius) => configure({ radius })}
          min={0}
          max={1000}
        />
        <label>
          <input type="checkbox" checked={o.aa} onChange={() => configure({ aa: !o.aa })} />
          {t.selAA}
        </label>
        <label>
          <input type="checkbox" checked={o.edit} onChange={() => configure({ edit: !o.edit })} />
          {t.lpBefore}
        </label>
        <i />
        <button title={t.lpUndo} aria-label={t.lpUndo} disabled={!v.undo} onClick={() => travel()}>
          <Undo2 />
        </button>
        <button
          title={t.lpRedo}
          aria-label={t.lpRedo}
          disabled={!v.redo}
          onClick={() => travel(true)}
        >
          <Redo2 />
        </button>
        {p.closed ? (
          <button onClick={() => push(p.points, false)}>{t.lpOpen}</button>
        ) : (
          <button disabled={p.points.length < 3} onClick={() => close(true)}>
            {t.lpEdit}
          </button>
        )}
        <button
          disabled={!p.points.length || v.busy}
          title={action}
          aria-label={action}
          className="primary"
          onClick={() => close()}
        >
          <Check />
          {action}
        </button>
        <button title={t.lpCancel} aria-label={t.lpCancel} disabled={!v.mode} onClick={discard}>
          <X />
        </button>
        <i />
        <button
          title={t.lpPreview + ' · Q'}
          aria-label={t.lpPreview}
          aria-pressed={v.mode ? v.preview : q}
          onClick={() => (v.mode ? preview() : ui({ quick: !q, hidden: false }))}
        >
          <ScanEye />
        </button>
        <button
          title={t.lpSettings}
          aria-label={t.lpSettings}
          onClick={() => update({ panel: 'settings' })}
        >
          <Settings2 />
        </button>
        <button
          title={t.lpPresets}
          aria-label={t.lpPresets}
          onClick={() => update({ panel: 'presets' })}
        >
          <SlidersHorizontal />
        </button>
        <button title={t.lpPaths} aria-label={t.lpPaths} onClick={() => update({ panel: 'paths' })}>
          <FolderOpen />
          {t.lpPaths}
        </button>
      </div>
      {p.closed && (
        <div className="options sel-options lp-editor">
          <strong>
            <PanelsTopLeft />
            {t.lpEdit} · {p.points.length}
          </strong>
          {edge ? (
            <>
              <button onClick={() => edit('line')}>{t.lpLine}</button>
              <button onClick={() => edit('free')}>{t.lpCurve}</button>
              <button aria-pressed={v.replace} onClick={() => update({ replace: !v.replace })}>
                {t.lpReplace}
              </button>
              <button onClick={() => edit('smooth')}>{t.lpSmooth}</button>
              <button onClick={() => edit('reset')}>{t.lpSegmentReset}</button>
            </>
          ) : selected ? (
            <>
              <button onClick={() => edit('corner')}>{t.lpSharp}</button>
              <button onClick={() => edit('soft')}>{t.lpSoften}</button>
            </>
          ) : (
            <>
              <button onClick={() => void compute('smooth')}>{t.lpSmooth}</button>
              <button onClick={() => void compute('simplify')}>{t.lpSimplify}</button>
            </>
          )}
          {selected && (
            <>
              <button onClick={() => edit('delete')}>{t.lpDeletePoint}</button>
              <button aria-label={t.selClear} onClick={() => select([])}>
                <X />
              </button>
            </>
          )}
          <button aria-pressed={v.compare} onClick={() => update({ compare: !v.compare })}>
            {t.lpOriginal}
          </button>
          <button onClick={resetPath}>{t.lpResetPath}</button>
          <button onClick={() => update({ panel: 'paths' })}>{t.lpSave}</button>
        </div>
      )}
      {v.panel && <Panel tab={tab} />}
    </>
  )
}
