import { Entry } from '../refine/Entry'
import { useState } from 'react'
import { Settings2, SlidersHorizontal, ScanEye, SwatchBook } from 'lucide-react'
import type { Tab } from '../../stores/workspace'
import { configure, update, useWand } from '../../stores/wand'
import { active, command } from '../../services/selection'
import { beginWand, cancelWand, change, schedule } from '../../services/wand'
import { useText, type TextKey } from '../../i18n'
import { useSelection, ui } from '../../stores/selection'
import {
  presets,
  defaults,
  tolerance,
  channel,
  effective,
  sizes,
  backgrounds,
  bases,
  policies,
  type Settings,
} from '../../engines/wand/settings'
import { matcher } from '../../engines/wand/match'
import { metrics, type Sample } from '../../engines/color/space'
import { averages } from '../../engines/color/sample'
import { methods, sources } from '../../engines/magnetic/settings'
import { Num, Modes } from '../selection/Options'
import { Library } from '../color/Library'
import { Flag, Choice, Preview } from '../color/Controls'
import { Dialog } from '../../components/Dialog'
import '../lasso/lasso.css'
import './wand.css'
function Size() {
  const t = useText(),
    o = useWand((s) => s.options)
  return (
    <select
      title={t.cwSize}
      aria-label={t.cwSize}
      value={o.size}
      onChange={(e) => change({ size: Number(e.target.value) as Settings['size'] })}
    >
      {sizes.map((n) => (
        <option key={n} value={n}>
          {n === 1 ? t.cwPoint : n + ' × ' + n}
        </option>
      ))}
    </select>
  )
}
function Tolerance() {
  const t = useText(),
    o = useWand((s) => s.options),
    v = tolerance(o)
  const set = (n: number) => change({ [channel(effective(o))]: Math.max(0, Math.min(255, n)) })
  return (
    <label
      onWheel={(e) => set(v + (e.deltaY > 0 ? -1 : 1) * (e.shiftKey ? 10 : 1))}
      onKeyDown={(e) => {
        if (e.shiftKey && e.key.startsWith('Arrow')) {
          e.preventDefault()
          set(v + (['ArrowUp', 'ArrowRight'].includes(e.key) ? 10 : -10))
        }
      }}
    >
      {t.cwTolerance}
      <input
        type="number"
        min={0}
        max={255}
        aria-label={t.cwTolerance}
        value={v}
        onChange={(e) => set(+e.target.value)}
      />
      <input
        type="range"
        aria-label={t.cwDrag}
        min={0}
        max={255}
        value={v}
        onChange={(e) => set(+e.target.value)}
      />
    </label>
  )
}
const dismiss = () => update({ panel: undefined })
function Panel() {
  const { panel, options: o, custom, draft } = useWand(),
    t = useText()
  const num = (k: keyof Settings, key: TextKey, max = 255, min = 0) => (
    <Num
      label={t[key]}
      value={Number(o[k])}
      min={min}
      max={max}
      set={(n) => change({ [k]: k === 'limit' ? Math.round(n) : n })}
    />
  )
  if (!panel) return null
  return (
    <Dialog title={t[panel]} className="sel-dialog lp-panel mg-panel" dismiss={dismiss}>
      {panel === 'cwPresets' ? (
        <Library
          prefix="cw"
          current={o}
          values={presets.map((p) => ({ ...defaults, ...p }))}
          custom={custom}
          store={(c) => configure({}, c)}
          on={(v) => {
            change(v)
            dismiss()
          }}
          describe={(v) =>
            t[effective(v)] +
            ' · ' +
            t.cwTolerance +
            ' ' +
            tolerance(v) +
            ' · ' +
            v.size +
            ' × ' +
            v.size
          }
        />
      ) : (
        <>
          {draft?.kind === 'cwBackground' && (
            <>
              <h3>{t.cwBackground}</h3>
              <p>{t.cwGuide}</p>
              <div className="lp-grid">
                <Choice
                  label="cwBackground"
                  value={o.background}
                  keys={backgrounds}
                  on={(background) => change({ background })}
                />
                <label>
                  {t.cwCustom}
                  <input
                    type="color"
                    value={o.custom}
                    onChange={(e) => change({ custom: e.target.value, background: 'cwCustom' })}
                  />
                </label>
                <Flag label="cwConnected" value={o.border} on={(border) => change({ border })} />
                <Flag label="cwInterior" value={!o.border} on={(v) => change({ border: !v })} />
                <Flag label="cwInvert" value={o.invert} on={(invert) => change({ invert })} />
              </div>
            </>
          )}
          <h3>{t.cwSample}</h3>
          <div className="lp-grid">
            <Choice
              label="cwSource"
              value={o.source}
              keys={sources}
              on={(source) => change({ source })}
            />
            <Flag label="mgEffects" value={o.effects} on={(effects) => change({ effects })} />
            <Choice
              label="cwSize"
              value={o.average}
              keys={averages}
              on={(average) => change({ average })}
            />
            <Choice
              label="cwConnectivity"
              value={o.diagonal ? 'cwEight' : 'cwFour'}
              keys={['cwFour', 'cwEight']}
              on={(v) => change({ diagonal: v === 'cwEight' })}
            />
            <Choice
              label="cwSimilar"
              value={o.basis}
              keys={bases}
              on={(basis) => change({ basis })}
            />
            {num('limit', 'cwLimit', 8, 1)}
            <Choice
              label="cwAlpha"
              value={o.alpha}
              keys={policies}
              on={(alpha) => change({ alpha })}
            />
            {num('alphaTolerance', 'cwAlphaTol')}
            {num('alphaWeight', 'mgAlphaWeight', 1)}
            {num('minimum', 'cwMin', o.maximum)}
            {num('maximum', 'cwMaxAlpha', 255, o.minimum)}
          </div>
          <h3>{t.cwEdge}</h3>
          <div className="lp-grid">
            <Choice
              label="mgDetection"
              keys={methods}
              value={o.method}
              on={(method) => change({ method })}
            />
            <Flag label="cwSoft" value={o.soft} on={(soft) => change({ soft })} />
            {num('threshold', 'cwThreshold', 1)}
            {num('weight', 'cwWeight')}
            {num('sigma', 'mgSigma', 3)}
            <Choice
              label="mgNoise"
              value={o.noise}
              keys={['lpOff', 'cwMean', 'cwMedian']}
              on={(noise) => change({ noise })}
            />
            <Flag label="cwGaps" value={o.gaps} on={(gaps) => change({ gaps })} />
            <Flag label="cwClean" value={o.clean} on={(clean) => change({ clean })} />
            <Flag
              label="cwDrag"
              value={o.interactive}
              on={(interactive) => change({ interactive })}
            />
            <Preview />
          </div>
          <footer>
            <button onClick={() => change(defaults)}>{t.lpReset}</button>
            <button className="primary" onClick={dismiss}>
              {t.lpPreview}
            </button>
          </footer>
        </>
      )}
    </Dialog>
  )
}
function Swatch({ sample, label }: { sample: Sample; label: string }) {
  const t = useText(),
    [status, set] = useState<TextKey>()
  const rgb = sample.rgba.slice(0, 3).join(', '),
    lab = sample.lab.map((n) => n.toFixed(2)).join(', ')
  const copy = async (s: string) => {
    try {
      await navigator.clipboard.writeText(s)
      set('cwCopied')
    } catch {
      set('cwCopyError')
    }
  }
  return (
    <span className="cw-sample" title={label}>
      <i style={{ backgroundColor: sample.hex, opacity: sample.rgba[3] / 255 }} />
      {label}
      <button title={t.cwCopy + ' HEX'} onClick={() => void copy(sample.hex)}>
        {sample.hex}
      </button>
      <button title={t.cwCopy + ' RGB'} onClick={() => void copy(rgb)}>
        RGB {rgb}
      </button>
      <button title={t.cwCopy + ' Lab'} onClick={() => void copy(lab)}>
        Lab {lab}
      </button>
      A {sample.rgba[3]} · Y {sample.y.toFixed(1)} {status && t[status]}
    </span>
  )
}
function Inspector({ tab }: { tab: Tab }) {
  const { sample, hover, cursor, draft, last, options: o, mask } = useWand(),
    t = useText()
  const ref = draft ?? last,
    m = draft ? mask : active(tab)
  const match = sample && matcher([sample], o),
    d = match && hover && match.test(...hover.rgba)
  return (
    <>
      {sample && <Swatch sample={sample} label={t.cwSample} />}
      {ref && (
        <span>
          ({ref.point.x}, {ref.point.y})
        </span>
      )}
      {cursor && hover && (
        <>
          <button
            title={t.cwSet}
            aria-label={t.cwSet}
            onClick={() => schedule({ kind: 'wand', point: cursor, mode: o.mode })}
          >
            <i className="cw-chip" style={{ display: 'block', backgroundColor: hover.hex }} />
          </button>
          <span>
            {t.cwCursor} {hover.hex} ({cursor.x}, {cursor.y})
          </span>
        </>
      )}
      {d !== undefined && (
        <span title={t.cwDiff}>
          Δ {Number.isFinite(d) ? d.toFixed(2) : '∞'} {match?.matches(d) ? '✓' : '×'}
        </span>
      )}
      {m && (
        <span title={t.cwCount + ' · ' + t.cwCoverage}>
          {m.count.toLocaleString()} px · {((100 * m.sum) / (255 * m.width * m.height)).toFixed(2)}%
        </span>
      )}
      {!sample && !hover && t.cwHint}
      <button
        onClick={() => {
          cancelWand()
          update({ sample: undefined, last: undefined })
        }}
      >
        {t.cwReset}
      </button>
    </>
  )
}
export default function WandOptions({ tab }: { tab: Tab }) {
  const o = useWand((s) => s.options),
    draft = useWand((s) => s.draft),
    inspector = useWand((s) => s.inspector),
    panel = useWand((s) => s.panel),
    t = useText(),
    q = useSelection((s) => s.quick)
  const m = active(tab)
  return (
    <>
      <div className="options sel-options lp-options cw-options">
        <Modes value={draft?.mode ?? o.mode} on={(mode) => change({ mode })} />
        <Entry tab={tab} />
        <Tolerance />
        <select
          title={t.cwMatch}
          aria-label={t.cwMatch}
          value={o.metric}
          onChange={(e) =>
            change({ metric: e.target.value as Settings['metric'], alpha: 'cwIgnore' })
          }
        >
          {metrics.map((k) => (
            <option key={k} value={k}>
              {t[k]}
            </option>
          ))}
        </select>
        <Flag
          label="cwContiguous"
          value={o.contiguous}
          on={(contiguous) => change({ contiguous })}
        />
        <Size />
        <button
          title={t.cwSettings}
          aria-label={t.cwSettings}
          onClick={() => update({ panel: 'cwSettings' })}
        >
          <Settings2 />
        </button>
        <button
          title={t.cwPresets}
          aria-label={t.cwPresets}
          onClick={() => update({ panel: 'cwPresets' })}
        >
          <SlidersHorizontal />
        </button>
        <Flag
          label="mgAll"
          value={o.source === 'mgAll'}
          on={(v) => change({ source: v ? 'mgAll' : 'mgLayer', effects: v })}
        />
        <Flag
          label="cwEdge"
          value={o.protect}
          on={(protect) => change({ protect })}
          disabled={!o.contiguous && !draft}
        />
        <Flag label="selAA" value={o.aa} on={(aa) => change({ aa })} />
        <Num
          label={t.selFeather}
          value={o.radius}
          min={0}
          max={1000}
          set={(radius) => change({ radius })}
        />
        <button title={t.lpReset} onClick={() => change(defaults)}>
          {t.lpReset}
        </button>
      </div>
      <div className="options sel-options lp-editor cw-editor">
        {draft && (
          <>
            <button className="primary" onClick={() => schedule(draft, true)}>
              {t.cwApply}
            </button>
            <button onClick={() => cancelWand()}>{t.cwCancel}</button>
          </>
        )}
        <Flag
          label="mgLive"
          value={o.live}
          on={(live) => {
            if (!live) cancelWand()
            change({ live })
          }}
        />
        <button
          title={t.selQuick}
          aria-label={t.selQuick}
          aria-pressed={q}
          onClick={() => ui({ quick: !q, hidden: false })}
        >
          <ScanEye />
        </button>
        <button
          title={t.cwInspector}
          aria-label={t.cwInspector}
          aria-pressed={inspector}
          onClick={() => update({ inspector: !inspector })}
        >
          <SwatchBook />
        </button>
        {(['cwSimilar', 'cwGrow', 'cwBackground'] as const).map((k) => (
          <button
            key={k}
            aria-pressed={draft?.kind === k}
            disabled={k !== 'cwBackground' && !m?.count}
            onClick={() => beginWand(k)}
          >
            {t[k]}
          </button>
        ))}
        <button
          disabled={!m}
          onClick={() => {
            cancelWand()
            command(tab, 'selInvert')
          }}
        >
          {t.selInvert}
        </button>
        {inspector && <Inspector tab={tab} />}
      </div>
      {panel && <Panel />}
    </>
  )
}
