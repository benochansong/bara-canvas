import { useState } from 'react'
import { RotateCcw, Scissors, RefreshCw, Scan } from 'lucide-react'
import { useText, type TextKey } from '../../i18n'
import { get, update, type Session } from '../../stores/refine'
import { display, reset } from '../../services/refine'
import {
  configure,
  choose,
  auto,
  refineHair,
  recalc,
  focus,
  download,
} from '../../services/matting'
import {
  base,
  profiles,
  qualities,
  ranges,
  halos,
  comparisons,
  readPreset,
  type Field,
  type Config,
} from '../../engines/matting/settings'
import { Slider } from '../color/Slider'
import { Choice, Flag } from '../color/Controls'
const slot = 'bara.matting.preset.1'
export function Bar({ v }: { v: Session }) {
  const t = useText(),
    s = v.frame.mat ?? base,
    empty = !v.frame.working.count && !v.frame.fg.count
  return (
    <>
      <button
        className="mt-hair"
        disabled={empty}
        title={empty ? t.mtEmpty : t.mtScopeHint}
        onClick={refineHair}
      >
        <Scissors />
        {t.mtStart}
      </button>
      <button disabled={empty} title={empty ? t.mtEmpty : t.mtBuild} onClick={auto}>
        <Scan />
        {t.mtBuild}
      </button>
      <button title={t.mtAgain} aria-label={t.mtAgain} onClick={() => recalc()}>
        <RefreshCw />
      </button>
      <select
        aria-label={t.mtQuality}
        title={t.mtQuality}
        value={s.quality}
        onChange={(e) => configure({ quality: e.target.value as Config['quality'], mode: s.mode })}
      >
        {qualities.map((q) => (
          <option key={q} value={q}>
            {t[q]}
          </option>
        ))}
      </select>
    </>
  )
}
function Value({ field: k }: { field: Field }) {
  const t = useText(),
    s = get()!.frame.mat ?? base
  const [initial, min, max, unit] = ranges[k]
  const clear = () => update({ gesture: undefined })
  return (
    <div
      className="sm-param mt-param"
      title={t[`mtHelp_${k}`]}
      onBlur={clear}
      onPointerDown={clear}
      onPointerUp={clear}
    >
      <Slider
        name={t[`mt_${k}`] + ' (' + unit + ')'}
        value={s[k]}
        min={min}
        max={max}
        on={(v) => configure({ [k]: v }, k)}
      />
      <button
        onClick={() => configure({ [k]: initial })}
        aria-label={t.smReset + ' ' + t[`mt_${k}`]}
      >
        <RotateCcw />
      </button>
    </div>
  )
}
const values = (...keys: Field[]) => keys.map((k) => <Value key={k} field={k} />)
export function Compared({ v }: { v: Session }) {
  return (
    <>
      <Choice
        label="mtFirst"
        keys={comparisons}
        value={v.display.left}
        on={(left) => display({ left })}
      />
      <Choice
        label="mtSecond"
        keys={comparisons}
        value={v.display.right}
        on={(right) => display({ right })}
      />
    </>
  )
}
export function Matting({ v }: { v: Session }) {
  const t = useText(),
    f = v.frame,
    s = f.mat ?? base,
    r = v.preview,
    e = r?.evidence
  const [saved, set] = useState<TextKey>()
  const flag = (k: keyof Config, label: TextKey) => (
    <Flag label={label} value={!!s[k]} on={(x) => configure({ [k]: x })} />
  )
  function store(save: boolean) {
    try {
      if (save) {
        localStorage.setItem(slot, JSON.stringify(s))
        set('mtSaved')
      } else {
        configure({
          ...readPreset(localStorage.getItem(slot) ?? ''),
          enabled: true,
          mode: 'mtCustom',
        })
        set(undefined)
      }
    } catch {
      set('smError')
    }
  }
  return (
    <>
      <details open className="mt-panel">
        <summary>{t.mtTitle}</summary>
        <div className="sm-row">
          <Flag
            label="mtTitle"
            value={s.enabled}
            on={(enabled) => {
              configure({ enabled, mode: s.mode })
              if (!enabled) display({ mode: 'smOnion' })
            }}
          />
          <button onClick={auto}>{t.mtShowTri}</button>
        </div>
        <Choice label="mtMode" keys={profiles} value={s.mode} on={choose} />
        {s.enabled && (
          <>
            <Choice
              label="mtOutput"
              keys={qualities}
              value={s.final}
              on={(final) => configure({ final, mode: s.mode })}
            />
            <div className="sm-row">
              <button onClick={() => store(true)}>{t.mtSave}</button>
              <button onClick={() => store(false)}>{t.mtLoad}</button>
              <button onClick={() => choose('mtGeneral')}>{t.smReset}</button>
            </div>
            {saved && <small>{t[saved]}</small>}
            {e && (
              <small>
                {t[e.stats.quality]} · {Math.round(e.stats.ms)} ms · {t.mtUnknown}{' '}
                {e.stats.unknown.toLocaleString()}
                <br />
                {t.mtAbsent} {e.stats.missing.toLocaleString()}
              </small>
            )}
            {f.zone || f.focus ? <small className="sm-warning">{t.mtScope}</small> : null}
            <small>{t.mtScopeHint}</small>
            {values('radius', 'strength')}
            {flag('adaptive', 'mtAdaptive')}
            {s.adaptive && values('min', 'max', 'priority')}
            {values('edge', 'density', 'smooth')}
          </>
        )}
      </details>
      {s.enabled && (
        <>
          <details>
            <summary>{t.mtEdges}</summary>
            {values(
              'detail',
              'preserve',
              'suppress',
              'fur',
              'length',
              'texture',
              'soft',
              'furRecovery',
            )}
          </details>
          <details>
            <summary>{t.mtGlass}</summary>
            {values('transparency', 'search', 'opacity')}
            {flag('highlights', 'mtHighlights')}
            {flag('shadows', 'mtShadows')}
          </details>
          <details>
            <summary>{t.mtRgb}</summary>
            {values('color')}
            {flag('luma', 'smLuma')}
            {flag('original', 'mtOriginal')}
            {flag('skin', 'mtSkin')}
          </details>
          <details>
            <summary>{t.mtSpill}</summary>
            {flag('spill', 'mtSpill')}
            {s.spill && values('spillAmount', 'similarity', 'width')}
            {flag('auto', 'mtAuto')}
            {!s.auto && (
              <label>
                {t.mtManual}
                <input
                  type="color"
                  value={s.bg}
                  onChange={(e) => configure({ bg: e.target.value })}
                />
              </label>
            )}
            <Choice label="mtHalo" keys={halos} value={s.halo} on={(halo) => configure({ halo })} />
            {s.halo !== 'smOff' && (
              <>
                {values('haloWidth', 'haloStrength', 'guard')}
                {flag('keepAlpha', 'mtKeep')}
              </>
            )}
          </details>
          <details>
            <summary>{t.mtTrust}</summary>
            <small>{t.mtReport}</small>
            {values('threshold')}
            <Flag
              label="mtShow"
              value={v.display.protections}
              on={(protections) => display({ protections })}
            />
            <Slider
              name={t.smOpacity}
              value={v.display.hintOpacity}
              on={(hintOpacity) => display({ hintOpacity })}
            />
            <div className="sm-row">
              <button onClick={() => display({ mode: 'mtTrust' })}>{t.mtTrust}</button>
              <button onClick={() => display({ mode: 'mtLow' })}>{t.mtFind}</button>
              <button disabled={!e || !!v.busy} onClick={focus}>
                {t.mtFocus}
              </button>
              <button onClick={() => update({ tool: 'mtFrontPen' })}>{t.mtFrontPen}</button>
              <button onClick={() => update({ tool: 'mtBackPen' })}>{t.mtBackPen}</button>
              <button
                onClick={() =>
                  configure({ radius: s.radius + 5, max: s.max + 8, search: s.search + 12 })
                }
              >
                {t.mtExpand}
              </button>
              <button disabled={!f.focus && !f.zone} onClick={() => recalc()}>
                {t.mtLocal}
              </button>
              <button onClick={() => recalc(true)}>{t.mtWhole}</button>
              <button onClick={reset}>{t.mtRestore}</button>
            </div>
          </details>
          {e && r && (
            <details>
              <summary>{t.mtExport}</summary>
              <div className="sm-row">
                {(
                  [
                    [r.mask, 'mtExport', 'Alpha'],
                    [e.trimap, 'mtExportTri', 'Trimap'],
                    [e.confidence, 'mtExportTrust', 'Confidence-diagnostic'],
                  ] as const
                ).map(([m, k, n]) => (
                  <button
                    key={k}
                    disabled={!!v.busy || !!v.error}
                    onClick={() => void download(m, n)}
                  >
                    {t[k]}
                  </button>
                ))}
              </div>
            </details>
          )}
        </>
      )}
    </>
  )
}
