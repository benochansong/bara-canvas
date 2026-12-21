import { Entry } from '../refine/Entry'
import { Settings2, SlidersHorizontal, ScanEye, Undo2, Redo2 } from 'lucide-react'
import { useText, type TextKey } from '../../i18n'
import { useSelection, ui } from '../../stores/selection'
import { update, useQuick, configure } from '../../stores/quick'
import { type Tab, useWorkspace } from '../../stores/workspace'
import {
  tip,
  defaults,
  labels,
  modes,
  qualities,
  strategies,
  windows,
  presets,
  type Options,
} from '../../engines/quick/settings'
import { sources } from '../../engines/magnetic/settings'
import { accept, change, clearSeeds, cancelQuick, refine, strokes } from '../../services/quick'
import { Num } from '../selection/Options'
import { Flag, Choice, Preview } from '../color/Controls'
import { Library } from '../color/Library'
import { Dialog } from '../../components/Dialog'
import '../lasso/lasso.css'
import './quick.css'
const close = () => update({ panel: undefined })
function Panel() {
  const { panel, options: o, custom } = useQuick(),
    t = useText(),
    p = useSelection()
  const num = (k: keyof Options, label: TextKey, max = 100, min = 0) => (
    <Num
      value={Number(o[k])}
      label={t[label]}
      min={min}
      max={max}
      set={(n) => change({ [k]: Math.round(n) })}
    />
  )
  const flag = (k: keyof Options, label: TextKey) => (
    <Flag label={label} value={!!o[k]} on={(v) => change({ [k]: v })} />
  )
  if (!panel) return null
  return (
    <Dialog title={t[panel]} className="sel-dialog lp-panel mg-panel" dismiss={close}>
      {panel === 'qsPresets' ? (
        <Library
          prefix="qs"
          current={o}
          custom={custom}
          store={(list) => configure({}, list)}
          values={presets.map((v) => ({ ...defaults, ...v }))}
          on={(v) => {
            change(v)
            close()
          }}
          describe={(v) => t[v.quality] + ' · ' + v.size + ' px · ' + t.cwEdge + ' ' + v.edge}
        />
      ) : (
        <>
          <h3>{t.qsBrush}</h3>
          <div className="lp-grid">
            {num('size', 'qsSize', 2000, 1)}
            {num('hardness', 'qsHard')}
            {num('spacing', 'qsSpacing', 200, 1)}
            {num('roundness', 'qsRound', 100, 10)}
            {num('angle', 'qsAngle', 360)}
            {num('smoothing', 'lpSmoothing')}
            {flag('pressure', 'qsPressure')}
            {flag('auto', 'qsAuto')}
            <Choice
              label="cwSource"
              value={o.source}
              keys={sources}
              on={(source) => change({ source })}
            />
            {flag('effects', 'mgEffects')}
          </div>
          <h3>{t.qsAlgorithm}</h3>
          <div className="lp-grid">
            <Choice
              label="qsAlgorithm"
              value={o.strategy}
              keys={strategies}
              on={(strategy) => change({ strategy })}
            />
            <label>
              {t.qsWindow}
              <select
                value={o.window}
                onChange={(e) => change({ window: Number(e.target.value) as Options['window'] })}
              >
                {windows.map((k) => (
                  <option key={k} value={k}>
                    {k} × {k}
                  </option>
                ))}
              </select>
            </label>
            {num('threshold', 'qsThreshold')}
            {num('range', 'qsRange', 12000, 8)}
            {num('color', 'mgColorWeight')}
            {num('texture', 'qsTexture')}
            {num('spatial', 'qsSpatial')}
            {num('reject', 'qsBackground')}
            {num('variation', 'qsVariation')}
            {num('edge', 'cwEdge')}
            {num('step', 'qsStep', 64, 5)}
            {num('compact', 'qsCompact', 80, 1)}
            {num('iterations', 'qsIterations', 10, 1)}
            {num('enhance', 'qsEnhance')}
            {num('minimum', 'qsMinimum', 65536)}
            {num('holes', 'qsHoles', 65536)}
            {flag('largest', 'qsLargest')}
            <Flag label="qsKeep" value={!o.holes} on={(v) => change({ holes: v ? 0 : 16 })} />
          </div>
          <h3>{t.lpPreview}</h3>
          <div className="lp-grid">
            <Preview />
            <Choice
              label="mgPreview"
              value={o.map}
              keys={['lpOff', 'mgPreview', 'mgScore']}
              on={(map) => change({ map })}
            />
            {flag('region', 'qsArea')}
            {flag('cursor', 'qsCursor')}
            {flag('seeds', 'qsSeeds')}
            <Flag label="qsBoundary" value={p.boundary} on={(boundary) => ui({ boundary })} />
            <Num
              label={t.lpOpacity}
              value={p.opacity}
              min={0}
              max={100}
              set={(opacity) => ui({ opacity })}
            />
            <label>
              {t.mgOverlay}
              <input type="color" value={p.color} onChange={(e) => ui({ color: e.target.value })} />
            </label>
          </div>
          <footer>
            <button onClick={() => change(tip)}>{t.qsReset}</button>
            <button onClick={() => change(defaults)}>{t.lpReset}</button>
            <button className="primary" onClick={close}>
              {t.cwApply}
            </button>
          </footer>
        </>
      )}
    </Dialog>
  )
}
export default function QuickOptions({ tab }: { tab: Tab }) {
  const t = useText(),
    v = useQuick(),
    o = v.options,
    q = useSelection((s) => s.quick),
    list = strokes(tab)
  const locked = v.progress !== undefined || v.drawing
  const count = list.filter((s) => s.mode === 'subtract').length
  return (
    <>
      <div className="options sel-options lp-options qs-options">
        {modes.map((k) => (
          <button key={k} aria-pressed={o.mode === k} onClick={() => configure({ mode: k })}>
            {t[labels[k]]}
          </button>
        ))}
        <Entry tab={tab} />
        <Num
          label={t.qsSize}
          min={1}
          max={2000}
          value={o.size}
          set={(size) => configure({ size })}
        />
        <input
          type="range"
          min="1"
          max="2000"
          value={o.size}
          title={t.qsSize}
          onChange={(e) => configure({ size: +e.target.value })}
        />
        <Num
          label={t.qsHard}
          min={0}
          max={100}
          value={o.hardness}
          set={(hardness) => configure({ hardness })}
        />
        <button
          title={t.qsSettings}
          aria-label={t.qsSettings}
          onClick={() => update({ panel: 'qsSettings' })}
        >
          <Settings2 />
        </button>
        <button
          title={t.qsPresets}
          aria-label={t.qsPresets}
          onClick={() => update({ panel: 'qsPresets' })}
        >
          <SlidersHorizontal />
        </button>
        <select
          aria-label={t.qsQuality}
          value={o.quality}
          onChange={(e) => change({ quality: e.target.value as Options['quality'] })}
        >
          {qualities.map((k, i) => (
            <option key={k} value={k}>
              {t[i === 0 ? 'qsFast' : i === 1 ? 'qsBalanced' : k]}
            </option>
          ))}
        </select>
        <Num label={t.cwEdge} min={0} max={100} value={o.edge} set={(edge) => change({ edge })} />
        <Num
          label={t.qsEnhance}
          min={0}
          max={100}
          value={o.enhance}
          set={(enhance) => change({ enhance })}
        />
        <Flag
          label="mgAll"
          value={o.source === 'mgAll'}
          on={(v) => change({ source: v ? 'mgAll' : 'mgLayer', effects: v })}
        />
        <Flag label="selAA" value={o.aa} on={(aa) => change({ aa })} />
        <Num
          label={t.selFeather}
          min={0}
          max={1000}
          value={o.radius}
          set={(radius) => change({ radius })}
        />
      </div>
      <div className="options sel-options lp-editor qs-editor">
        <button disabled={!v.ready || locked} className="primary" onClick={accept}>
          {t.cwApply}
        </button>
        <button disabled={!v.draft && !v.drawing} onClick={() => cancelQuick()}>
          {t.cwCancel}
        </button>
        <button disabled={!list.length || locked} onClick={refine}>
          {t.qsRefine}
        </button>
        <Flag label="qsDraft" value={o.preview} on={(preview) => configure({ preview })} />
        <Flag label="qsSeeds" value={o.seeds} on={(seeds) => configure({ seeds })} />
        <button
          aria-pressed={q}
          title={t.selQuick}
          aria-label={t.selQuick}
          onClick={() => ui({ quick: !q, hidden: false })}
        >
          <ScanEye />
        </button>
        <button
          title={t.lpUndo}
          disabled={!tab.past.length || locked}
          onClick={() => useWorkspace.getState().history('undo')}
        >
          <Undo2 />
        </button>
        <button
          title={t.lpRedo}
          disabled={locked}
          onClick={() => useWorkspace.getState().history('redo')}
        >
          <Redo2 />
        </button>
        {list.length ? (
          <>
            <strong>
              {t.qsForeground} {list.length - count} · {t.qsBack} {count}
            </strong>
            {(['qsClear', 'qsClearFG', 'qsClearBG'] as const).map((k) => (
              <button key={k} disabled={locked} onClick={() => clearSeeds(k)}>
                {t[k]}
              </button>
            ))}
          </>
        ) : (
          t.qsHint
        )}
      </div>
      {v.panel && <Panel />}
    </>
  )
}
