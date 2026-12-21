import { useClone, change as changeClone } from '../../stores/clone'
import { modes as cloneModes, type Mode as CloneMode } from '../../engines/clone/mapping'
import { Drawer } from '../library/Library'
import { openLibrary } from '../../stores/library'
import { panel as openDynamics } from '../../stores/dynamics'
import { Pipette, Paintbrush, SlidersHorizontal } from 'lucide-react'
import { useText } from '../../i18n'
import { useBrush, adjust, update, selectPreset, useInk, maskActive } from '../../stores/brush'
import { useWorkspace, type Tab } from '../../stores/workspace'
import {
  limits,
  modes,
  clamp,
  preset,
  presets,
  tips,
  tipShape,
  type Field,
  type Settings,
} from '../../engines/brush/settings'
import { reason } from '../../services/brush'
import { showPanel } from '../layout/store'
import { DrawingOptions, DrawingPanel } from './Drawing'
import { useDrawing } from '../../stores/drawing'
import { Preview } from './Preview'
import './brush.css'
const names = {
  size: 'brSize',
  hardness: 'brHardness',
  opacity: 'opacity',
  flow: 'brFlow',
  smoothing: 'brSmoothing',
  roundness: 'brRound',
  angle: 'brAngle',
  spacing: 'brSpacing',
  minimum: 'brMin',
} as const
function NumberField({ field, panel = false }: { field: Field; panel?: boolean }) {
  const t = useText(),
    v = useBrush((s) => s.settings[field]),
    [base, min, max] = limits[field]
  const set = (value: number) => adjust({ [field]: clamp(field, value) })
  const scale = field === 'size' || field === 'spacing'
  const name = t[names[field]]
  return (
    <label className="br-number" title={name} onDoubleClick={() => set(base)}>
      <span>{name}</span>
      {panel && (
        <input
          type="range"
          aria-label={name}
          min={scale ? 0 : min}
          max={scale ? 1000 : max}
          value={scale ? (Math.log(v) / Math.log(max)) * 1000 : v}
          onChange={(e) =>
            set(scale ? Math.pow(max, Number(e.target.value) / 1000) : Number(e.target.value))
          }
        />
      )}
      <input
        type="number"
        aria-label={name}
        min={min}
        max={max}
        key={v}
        step={field === 'size' ? 0.1 : 1}
        defaultValue={v}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') e.currentTarget.value = String(v)
          if (['Enter', 'Escape'].includes(e.key)) e.currentTarget.blur()
        }}
        onBlur={(e) => {
          const el = e.currentTarget
          const n = el.value ? clamp(field, el.valueAsNumber) : v
          el.value = String(n)
          if (n !== v) set(n)
        }}
      />
      <small>{field === 'size' ? 'px' : field === 'angle' ? '°' : '%'}</small>
    </label>
  )
}
function Mode() {
  const stamping = useWorkspace((s) => s.tool === 'stamp'),
    cloneMode = useClone((s) => s.mode)
  const t = useText(),
    mode = useBrush((s) => s.settings.mode)
  return (
    <select
      aria-label={t.brMode}
      title={t.brMode}
      value={stamping ? cloneMode : mode}
      onChange={(e) =>
        stamping
          ? changeClone({ mode: e.target.value as CloneMode })
          : adjust({ mode: e.target.value as Settings['mode'] })
      }
    >
      {(stamping ? cloneModes : modes).map((k) => (
        <option key={k} value={k}>
          {t[k]}
        </option>
      ))}
    </select>
  )
}
export function Presets() {
  const t = useText(),
    { custom, current } = useBrush()
  return (
    <select
      aria-label={t.brPreset}
      value={current ?? ''}
      onChange={(e) => {
        selectPreset(e.target.value as (typeof presets)[number])
        e.target.blur()
      }}
    >
      <option value="" disabled>
        {t.brPreset}
      </option>
      {presets.map((k) => (
        <option key={k} value={k}>
          {t[k]}
        </option>
      ))}
      {custom && <option value="brCustom">{t.brCustom}</option>}
    </select>
  )
}
function SampleControls() {
  const t = useText()
  const all = useBrush((s) => s.all),
    sample = useBrush((s) => s.sample)
  return (
    <>
      {' '}
      <label>
        {t.brSample}
        <select value={+all} onChange={(e) => update({ all: e.target.value === '1' })}>
          <option value="1">{t.brAll}</option>
          <option value="0">{t.brLayer}</option>
        </select>
      </label>
      <select
        aria-label={t.brPoint}
        value={sample}
        onChange={(e) => update({ sample: Number(e.target.value) as 1 | 3 | 5 | 11 })}
      >
        {[1, 3, 5, 11].map((n) => (
          <option key={n} value={n}>
            {n === 1 ? t.brPoint : n + ' × ' + n}
          </option>
        ))}
      </select>
    </>
  )
}
export function DropperOptions() {
  const t = useText(),
    color = useInk((s) => s.foreground)
  return (
    <div className="options cl-bar">
      <div className="cl-scroll">
        <span className="active-tool">
          <Pipette />
          {t.eyedropper}
        </span>
        <SampleControls />
        <output>{color.toUpperCase()}</output>
        <span>{t.dropperHint}</span>
      </div>
    </div>
  )
}
export function BrushOptions({ tab }: { tab?: Tab }) {
  const t = useText(),
    mask = useBrush((s) => tab && maskActive(tab, s.mask))
  const drawing = useDrawing()
  if ((drawing.tip ?? drawing.tool) !== 'brush') return <DrawingOptions tab={tab} />
  const warning = tab && reason(tab, mask)
  return (
    <div className="options br-options">
      <span className="active-tool" title={t.brAdjust}>
        <Paintbrush />
        {mask ? t.brMask : t.brush}
      </span>
      <button
        title={t.brSettings}
        aria-label={t.brSettings}
        onClick={() => showPanel('properties')}
      >
        <SlidersHorizontal />
      </button>
      {warning && (
        <>
          <span className="br-blocked" title={t[warning]}>
            {t[warning]}
          </span>
          <button onClick={() => useWorkspace.getState().perform({ kind: 'newLayer' })}>
            {t.newLayer}
          </button>
        </>
      )}
      <button onClick={() => openLibrary()} title={t.libWindow}>
        {t.libWindow}
      </button>
      <Presets />
      {(['size', 'hardness', 'opacity', 'flow', 'spacing', 'smoothing'] as const).map((k) => (
        <NumberField key={k} field={k} />
      ))}
      <Mode />
    </div>
  )
}
export function BrushPanel() {
  const t = useText(),
    { settings: s, recent, current } = useBrush(),
    colors = useInk()
  const drawing = useDrawing()
  if ((drawing.tip ?? drawing.tool) !== 'brush') return <DrawingPanel />
  const picked = tips.find((k) => {
    const p = tipShape(k)
    return p.roundness === s.roundness && p.hardness === s.hardness
  })
  return (
    <section className="br-panel" aria-label={t.brSettings}>
      <strong>{t.brSettings}</strong>
      <button onClick={() => openDynamics('dynamics')}>{t.dynWindow}</button>
      <Drawer />
      <Preview />
      <label>
        {t.brPreset}
        <Presets />
      </label>
      <div className="br-presets">
        {presets.map((k) => {
          const p = preset(k)
          return (
            <button
              title={t[k]}
              aria-label={t[k]}
              aria-pressed={current === k}
              key={k}
              onClick={() => selectPreset(k)}
            >
              <i
                style={{
                  height: (20 * p.roundness) / 100,
                  transform: 'rotate(' + p.angle + 'deg)',
                  background:
                    'radial-gradient(closest-side,currentColor ' + p.hardness + '%,transparent)',
                }}
              />
            </button>
          )
        })}
      </div>
      {!!recent.length && (
        <div className="br-actions">
          {t.brRecent}
          {recent.map((k) => (
            <button key={k} onClick={() => selectPreset(k)}>
              {t[k]}
            </button>
          ))}
        </div>
      )}
      <label>
        {t.brTip}
        <select
          value={picked ?? ''}
          onChange={(e) => adjust(tipShape(e.target.value as (typeof tips)[number]))}
        >
          <option disabled value="">
            —
          </option>
          {tips.map((k) => (
            <option value={k} key={k}>
              {t[k]}
            </option>
          ))}
        </select>
      </label>
      {(['size', 'hardness', 'roundness', 'angle', 'spacing'] as const).map((k) => (
        <NumberField key={k} field={k} panel />
      ))}
      <strong>{t.brPaint}</strong>
      <NumberField field="opacity" panel />
      <NumberField field="flow" panel />
      <label>
        {t.brMode}
        <Mode />
      </label>
      <div className="br-actions">
        {(['foreground', 'background'] as const).map((k) => (
          <button key={k} onClick={() => update({ picker: k })}>
            <i style={{ background: colors[k] }} />
            {t[k]}
          </button>
        ))}
      </div>
      <NumberField field="smoothing" panel />
      <div className="br-actions">
        {(['stabilize', 'pressure'] as const).map((k) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={s[k]}
              onChange={(e) => adjust({ [k]: e.target.checked })}
            />
            {k === 'pressure' ? t.brPressure : t.brStabilize}
          </label>
        ))}
      </div>
      <NumberField field="minimum" panel />
      <SampleControls />
      <div className="br-actions">
        <button onClick={() => selectPreset(current ?? 'brHard')}>{t.brReset}</button>
        <button onClick={() => update({ custom: s, current: 'brCustom' })}>{t.brSave}</button>
        <button onClick={() => selectPreset('brHard')}>{t.brRestore}</button>
      </div>
    </section>
  )
}
