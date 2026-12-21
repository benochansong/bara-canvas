import {
  Check,
  FolderOpen,
  Undo2,
  Redo2,
  Settings2,
  SlidersHorizontal,
  X,
  ScanEye,
  ScanLine,
} from 'lucide-react'
import { useText } from '../../i18n'
import { configure, useLasso, update } from '../../stores/lasso'
import type { Tab } from '../../stores/workspace'
import { ui, useSelection } from '../../stores/selection'
import { tools, type Options } from '../../engines/lasso/settings'
import { types, type Tracking } from '../../engines/magnetic/settings'
import { useMagnetic, mg, configureMagnet, show, type Action } from '../../stores/magnetic'
import { Modes, Num } from '../selection/Options'
import { Panel } from '../lasso/Panel'
import { Advanced } from './Panel'
const act = (a: Action) => mg().action?.(a)
export function MagneticOptions({ tab }: { tab: Tab }) {
  const t = useText(),
    v = useLasso(),
    o = v.options,
    p = v.path,
    q = useSelection((s) => s.quick)
  const opt = useMagnetic((s) => s.options),
    panel = useMagnetic((s) => s.panel),
    visible = useMagnetic((s) => s.show)
  const title = p.closed ? t.lpApply : t.lpClose
  return (
    <>
      <div className="options sel-options lp-options mg-options">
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
        <select
          aria-label={t.mgTracking}
          value={opt.mode}
          onChange={(e) => configureMagnet({ mode: e.target.value as Tracking['mode'] })}
        >
          {types.map((k) => (
            <option key={k} value={k}>
              {t[k]}
            </option>
          ))}
        </select>
        <button
          title={t.mgSettings}
          aria-label={t.mgSettings}
          onClick={() => show({ panel: 'mgSettings' })}
        >
          <Settings2 />
        </button>
        <button
          title={t.mgPresets}
          aria-label={t.mgPresets}
          onClick={() => show({ panel: 'mgPresets' })}
        >
          <SlidersHorizontal />
        </button>
        <Num
          label={t.mgWidth}
          value={opt.width}
          min={1}
          max={500}
          set={(width) => configureMagnet({ width })}
        />
        <Num
          label={t.mgContrast}
          value={opt.contrast}
          min={1}
          max={100}
          set={(contrast) => configureMagnet({ contrast })}
        />
        <Num
          label={t.mgFrequency}
          value={opt.frequency}
          min={1}
          max={100}
          set={(frequency) => configureMagnet({ frequency })}
        />
        <Num
          label={t.mgSensitivity}
          value={opt.sensitivity}
          min={1}
          max={100}
          set={(sensitivity) => configureMagnet({ sensitivity })}
        />
        <button
          title={t.mgPreview}
          aria-label={t.mgPreview}
          aria-pressed={visible}
          onClick={() => show({ show: !visible })}
        >
          <ScanLine />
        </button>
        <button
          title={t.lpPreview + ' · Q'}
          aria-label={t.lpPreview}
          aria-pressed={v.mode ? v.preview : q}
          onClick={() => (v.mode ? act('toggle') : ui({ quick: !q, hidden: false }))}
        >
          <ScanEye />
        </button>
        <button title={t.lpPaths} aria-label={t.lpPaths} onClick={() => update({ panel: 'paths' })}>
          <FolderOpen />
        </button>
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
      </div>
      <div className="options sel-options lp-editor">
        {!v.mode ? (
          <>
            <strong>{t.mgTracking}</strong>
            {t.mgHint} · {t.mgRadius}
          </>
        ) : (
          <>
            <button
              title={t.lpUndo}
              aria-label={t.lpUndo}
              disabled={!v.undo}
              onClick={() => act('undo')}
            >
              <Undo2 />
            </button>
            <button
              title={t.lpRedo}
              aria-label={t.lpRedo}
              disabled={!v.redo}
              onClick={() => act('forward')}
            >
              <Redo2 />
            </button>
            <button
              disabled={!p.points.length || v.busy}
              className="primary"
              onClick={() => act('close')}
            >
              <Check />
              {title}
            </button>
            <button title={t.lpCancel} aria-label={t.lpCancel} onClick={() => act('cancel')}>
              <X />
            </button>
            {p.closed ? (
              <button onClick={() => act('open')}>{t.lpOpen}</button>
            ) : (
              <button onClick={() => act('edit')}>{t.lpEdit}</button>
            )}
            <strong>
              {t.mgAnchor} · {p.magnetic?.anchors.length ?? 0}
            </strong>
            <Correction />
            {p.closed && <button onClick={() => update({ panel: 'paths' })}>{t.lpSave}</button>}
          </>
        )}
      </div>
      {v.panel && <Panel tab={tab} />}
      {panel && <Advanced panel={panel} />}
    </>
  )
}
function Correction() {
  const t = useText(),
    i = useMagnetic((m) => m.selected),
    segment = useMagnetic((m) => m.segment),
    replace = useMagnetic((m) => m.replace)
  const p = useLasso((v) => v.path),
    a = p.magnetic?.anchors[i]
  if (!a) return null
  return (
    <>
      {!segment && (
        <>
          <button aria-pressed={a.locked} onClick={() => act('lock')}>
            {t.mgLock}
          </button>
          {i > 0 && (
            <button onClick={() => act(a.kind === 'auto' ? 'manual' : 'auto')}>
              {a.kind === 'auto' ? t.mgManual : t.mgAuto}
            </button>
          )}
          <button disabled={a.locked} onClick={() => act('remove')}>
            {t.mgRemove}
          </button>
        </>
      )}
      {(i > 0 || p.closed) && (
        <>
          <button aria-pressed={a.fixed} onClick={() => act('fix')}>
            {t.mgFixed}
          </button>
          <button disabled={a.fixed} onClick={() => act('redo')}>
            {t.mgAgain}
          </button>
          <button disabled={a.fixed} onClick={() => act('line')}>
            {t.lpLine}
          </button>
          <button disabled={a.fixed} aria-pressed={replace} onClick={() => act('free')}>
            {t.lpReplace}
          </button>
          {p.closed && (
            <button disabled={a.fixed} onClick={() => act('restore')}>
              {t.lpSegmentReset}
            </button>
          )}
        </>
      )}
    </>
  )
}
