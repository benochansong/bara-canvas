import { Drawer } from '../library/Library'
import { panel as openDynamics } from '../../stores/dynamics'
import { useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { useText, type TextKey } from '../../i18n'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { useBrush, update, useInk } from '../../stores/brush'
import {
  profile,
  useDrawing,
  activeTool,
  change,
  modify,
  select,
  switchTool,
  save,
} from '../../stores/drawing'
import {
  library,
  base,
  eraseTool,
  pixel,
  limits,
  sampling,
  targets,
  matching,
  shapes,
  snapping,
  rubbers,
  type Drawing,
  type Preset,
} from '../../engines/brush/drawing'
import { usePrecision, configure } from '../../stores/precision'
import { useDisplay, display } from '../../stores/display'
import { reason } from '../../services/brush'
import { showPanel } from '../layout/store'
import { icons } from './Group'
import { Preview } from './Preview'
import { limits as ranges, clamp, type Field } from '../../engines/brush/settings'
const labels = {
  size: 'brSize',
  hardness: 'brHardness',
  opacity: 'opacity',
  flow: 'brFlow',
  spacing: 'brSpacing',
  smoothing: 'brSmoothing',
  minimum: 'brMin',
  angleStep: 'drAngle',
  tolerance: 'drTol',
  guard: 'drGuard',
  amount: 'drAmount',
} as const
type Numeric = keyof typeof labels
const titles = {
  perfect: 'drPerfect',
  auto: 'drAuto',
  continuous: 'drLine',
  trim: 'drTrim',
  sharp: 'drSharp',
  exact: 'drExact',
  useBackground: 'drUseBg',
  pressure: 'brPressure',
  strength: 'drPressure',
  protect: 'drProtect',
  restore: 'drRestore',
  aa: 'drAA',
  all: 'drLayers',
  connected: 'drConnected',
} as const
function fields(s: Drawing, panel: boolean, t: ReturnType<typeof useText>) {
  const tool = activeTool(),
    magic = tool === 'magicEraser'
  function number(k: Numeric) {
    const name = t[labels[k]],
      v = s[k]
    const min = k === 'size' || k === 'spacing' || k === 'angleStep' ? 1 : 0
    const max =
      k === 'angleStep'
        ? 90
        : k === 'tolerance' && magic
          ? 255
          : k in ranges
            ? ranges[k as Field][2]
            : 100
    function set(n: number) {
      modify({
        [k]: k in ranges ? clamp(k as Field, n) : Math.max(min, Math.min(max, Math.round(n))),
      })
    }
    return (
      <label className="br-number" title={name}>
        <span>{name}</span>
        {panel && (
          <input
            type="range"
            aria-label={name}
            min={min}
            max={k === 'size' ? 1000 : max}
            value={k === 'size' ? (Math.log(v) / Math.log(max)) * 1000 : v}
            onChange={(e) =>
              set(
                k === 'size'
                  ? Math.pow(max, e.currentTarget.valueAsNumber / 1000)
                  : e.currentTarget.valueAsNumber,
              )
            }
          />
        )}
        <input
          type="number"
          min={min}
          max={max}
          key={v}
          defaultValue={v}
          aria-label={name}
          onFocus={(e) => e.target.select()}
          onBlur={(e) => {
            if (e.target.value) set(e.target.valueAsNumber)
            e.target.value = String(profile()[k])
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') e.currentTarget.value = String(v)
            if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
          }}
        />
        <small>
          {k === 'size' ? 'px' : k === 'angleStep' ? '°' : magic && k === 'tolerance' ? '' : '%'}
        </small>
      </label>
    )
  }
  function toggle(k: keyof typeof titles) {
    return (
      <label title={k === 'restore' ? t.drContrast : undefined}>
        <input type="checkbox" checked={s[k]} onChange={(e) => modify({ [k]: e.target.checked })} />
        {t[titles[k]]}
      </label>
    )
  }
  function choice(k: keyof Drawing, label: TextKey, options: readonly TextKey[]) {
    return (
      <label title={t[label]}>
        {panel && t[label]}
        <select
          aria-label={t[label]}
          value={String(s[k])}
          onChange={(e) => {
            const value = e.target.value
            modify({
              [k]: value,
              ...(k === 'target' && value === 'drPixels' ? { restore: false } : {}),
              ...(k === 'rubber' ? { smoothing: value === 'brush' ? 10 : 0 } : {}),
            })
            e.target.blur()
          }}
        >
          {options.map((v) => (
            <option key={v} value={v}>
              {t[v]}
            </option>
          ))}
        </select>
      </label>
    )
  }
  return { number, toggle, choice }
}
function ToolFields({ panel = false }: { panel?: boolean }) {
  const t = useText(),
    tool = activeTool(),
    s = profile(),
    magic = tool === 'magicEraser',
    pencil = tool === 'pencil',
    erase = tool === 'eraser',
    bg = tool === 'backgroundEraser',
    cells = pixel(tool, s),
    block = erase && s.rubber === 'drBlock'
  const { choice, number, toggle } = fields(s, panel, t)
  const preview = useDrawing((s) => s.preview)
  return (
    <>
      {erase && choice('rubber', 'drMode', rubbers)}
      {cells && !block && choice('shape', 'drShape', shapes)}
      {!magic && number('size')}
      {!magic && !cells && number('hardness')}
      {(!bg || panel) && number('opacity')}
      {cells && !block && toggle('perfect')}
      {pencil && toggle('auto')}
      {erase && number('flow')}
      {(erase || pencil) && number('smoothing')}
      {bg && (
        <>
          {choice('sampling', 'drSampling', sampling)}
          {choice('limit', 'drLimits', limits)}
        </>
      )}
      {(magic || bg) && number('tolerance')}
      {bg && toggle('protect')}
      {magic && (
        <>
          {toggle('aa')}
          {toggle('connected')}
          {toggle('all')}
        </>
      )}
      {eraseTool(tool) && choice('target', 'drTarget', targets)}
      {eraseTool(tool) && s.target !== 'drPixels' && toggle('restore')}
      {panel && (
        <>
          {cells && !block && (
            <>
              {toggle('continuous')}
              {s.perfect && (
                <>
                  {toggle('trim')}
                  {s.trim && toggle('sharp')}
                </>
              )}
            </>
          )}
          {pencil && s.auto && (
            <>
              {toggle('exact')}
              {!s.exact && number('tolerance')}
              {toggle('useBackground')}
            </>
          )}
          {(bg || magic || (pencil && s.auto && !s.exact)) && choice('metric', 'drColor', matching)}
          {(bg || magic) && (
            <label>
              {t.drSampling}
              <select
                value={s.sample}
                onChange={(e) => modify({ sample: Number(e.target.value) as Drawing['sample'] })}
              >
                {[1, 3, 5, 11].map((n) => (
                  <option key={n} value={n}>
                    {n} × {n}
                  </option>
                ))}
              </select>
            </label>
          )}
          {bg && (
            <>
              {number('flow')}
              {number('smoothing')}
              {s.protect && (
                <>
                  {number('guard')}
                  {number('amount')}
                  <label>
                    <input
                      type="checkbox"
                      checked={preview}
                      onChange={(e) => change({ preview: e.target.checked })}
                    />
                    {t.drPreview}
                  </label>
                </>
              )}
            </>
          )}
          {!magic && (
            <>
              {(!cells || !s.continuous) && number('spacing')}
              {choice('snap', 'drSnap', snapping)}
              {s.snap === 'drAngle' && number('angleStep')}
              {toggle('pressure')}
              {s.pressure && number('minimum')}
              {!pencil && toggle('strength')}
            </>
          )}
        </>
      )}
    </>
  )
}
export function Grid() {
  const t = useText(),
    f = usePrecision((s) => s.prefs),
    quality = useDisplay((s) => s.quality)
  return (
    <>
      <label>
        {t.precPixels}
        <select
          value={f.pixels ? 'on' : f.auto ? 'auto' : 'off'}
          onChange={(e) =>
            configure({
              pixels: e.target.value === 'on',
              auto: e.target.value === 'auto',
              extras: true,
            })
          }
        >
          <option value="on">{t.precPixels}</option>
          <option value="auto">{t.precAuto}</option>
          <option value="off">{t.off}</option>
        </select>
      </label>
      <label>
        {t.drPreviewMode}
        <select
          value={quality}
          onChange={(e) => display({ quality: e.target.value as typeof quality })}
        >
          <option value="automatic">{t.automatic}</option>
          <option value="smooth">{t.smooth}</option>
          <option value="pixelated">{t.drNearest}</option>
        </select>
      </label>
    </>
  )
}
export function DrawingOptions({ tab }: { tab?: Tab }) {
  const t = useText(),
    k = activeTool(),
    Icon = icons[k],
    warning = tab && reason(tab)
  return (
    <div className="options br-options dr-options">
      <span className="active-tool">
        <Icon />
        {t[k]}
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
          <span className="br-blocked">{t[warning]}</span>
          <button onClick={() => useWorkspace.getState().perform({ kind: 'newLayer' })}>
            {t.newLayer}
          </button>
        </>
      )}
      <ToolFields />
    </div>
  )
}
export function DrawingPanel() {
  const t = useText(),
    { saved, recent, selected } = useDrawing(),
    k = activeTool()
  const [name, edit] = useState('')
  const colors = useInk()
  const chosen = selected !== '' && Number.isInteger(Number(selected))
  useBrush((s) => s.mask)
  return (
    <section className="br-panel dr-panel" aria-label={t.brSettings}>
      <strong>{t[k]}</strong>
      <button onClick={() => openDynamics('dynamics')}>{t.dynWindow}</button>
      <Drawer />
      <Preview />
      <select
        aria-label={t.brPreset}
        value={selected}
        onChange={(e) => {
          const v = e.target.value
          select(Number.isInteger(Number(v)) ? Number(v) : (v as Preset))
          e.target.blur()
        }}
      >
        <option value="" disabled>
          {t.brPreset}
        </option>
        {Object.keys(library).map((v) => (
          <option key={v} value={v}>
            {t[v as Preset]}
          </option>
        ))}
        {saved.map((v, i) => (
          <option key={i} value={i}>
            {v.name}
          </option>
        ))}
      </select>
      {pixel(k, profile()) && <small>{t.drLocal}</small>}
      <ToolFields panel />
      <div className="br-actions">
        {(['foreground', 'background'] as const).map((slot) => (
          <button key={slot} onClick={() => update({ picker: slot })}>
            <i style={{ background: colors[slot] }} />
            {t[slot]}
          </button>
        ))}
      </div>
      <Grid />
      <input
        value={name}
        maxLength={48}
        placeholder={t.drName}
        aria-label={t.drName}
        onChange={(e) => edit(e.target.value)}
      />
      <div className="br-actions">
        <button
          disabled={!name.trim()}
          onClick={() => {
            save(name)
            edit('')
          }}
        >
          {t.brSave}
        </button>
        {chosen && (
          <button
            disabled={!name.trim()}
            onClick={() => {
              save(name, Number(selected))
              edit('')
            }}
          >
            {t.drRename}
          </button>
        )}
        <button onClick={() => modify(base(k))}>{t.brRestore}</button>
      </div>
      <div className="br-actions">
        {t.brRecent}
        {recent.map((v) => (
          <button key={v} onClick={() => switchTool(v)}>
            {t[v]}
          </button>
        ))}
      </div>
    </section>
  )
}
