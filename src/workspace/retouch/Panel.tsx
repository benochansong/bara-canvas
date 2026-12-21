import { OptionStrip } from '../tools/OptionStrip'
import { useState, useRef } from 'react'
import { SlidersHorizontal, SplitSquareHorizontal } from 'lucide-react'
import { useText, type TextKey } from '../../i18n'
import {
  tools,
  ranges,
  modes,
  outputs,
  isRetouch,
  type Adjustment,
} from '../../engines/retouch/model'
import { limits, tipShape, tips } from '../../engines/brush/settings'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { useBrush, adjust } from '../../stores/brush'
import { clearStyle, openLibrary, useLibrary } from '../../stores/library'
import { panel } from '../../stores/dynamics'
import {
  useRetouch,
  rt,
  configureRT,
  setProfile,
  activateRT,
  presets,
  presetKeys,
  saveRT,
  updateRT,
  views,
} from '../../stores/retouch'
import { editRetouch } from '../../services/retouch'
import { Choice, Check, NumberControl } from '../clone/Panel'
import { showPanel } from '../layout/store'
import { selectEditorTool } from '../../engines/image/controller'
import { Histogram } from './Histogram'
import './retouch.css'
function Preset() {
  const t = useText(),
    s = useRetouch()
  return (
    <select
      aria-label={t.rtPreset}
      value=""
      onChange={(e) => {
        const i = +e.target.value
        const p = presets[i] ?? s.saved[i - presets.length]!.p
        clearStyle()
        const output = s.profiles[s.last].output
        activateRT(
          i >= presets.length
            ? p
            : {
                ...p,
                output: output === 'rtGray' && p.settings.tool === 'rtSponge' ? 'rtMask' : output,
              },
        )
        adjust({ angle: 0, roundness: 100 })
      }}
    >
      <option disabled value="">
        {t.rtPreset}
      </option>
      {presetKeys.map((k, i) => (
        <option key={k} value={i}>
          {t[k]}
        </option>
      ))}
      {s.saved.map((v, i) => (
        <option key={i} value={i + presets.length}>
          {v.name}
        </option>
      ))}
    </select>
  )
}
function Controls({ full = false }: { full?: boolean }) {
  const t = useText(),
    state = useRetouch(),
    p = state.profiles[state.last],
    s = p.settings,
    sponge = s.tool === 'rtSponge'
  const brush = useBrush((s) => s.settings),
    active = useLibrary((s) => s.active)
  const num = (k: keyof Adjustment, label: string, min = 0, max = 100) => (
    <NumberControl
      label={label}
      value={s[k] as number}
      min={min}
      max={max}
      slider={full}
      set={(v) => configureRT({ [k]: v })}
    />
  )
  const check = (k: keyof Adjustment, label: string) => (
    <Check label={label} v={!!s[k]} set={(v) => configureRT({ [k]: v })} />
  )
  const tip = (k: keyof typeof p.brush, label: string) => (
    <NumberControl
      label={label}
      value={brush[k]}
      min={limits[k][1]}
      max={limits[k][2]}
      slider={full}
      set={(v) => adjust({ [k]: v })}
    />
  )
  return (
    <>
      <Preset />
      {full && <div className="cl-caption">{t.rtBrush}</div>}
      {tip('size', t.clSize)}
      {tip('hardness', t.clHardness)}
      {full && tip('opacity', t.rtOpacity)}
      {(full || sponge) && tip('flow', t.clFlow)}
      {full && (
        <>
          {tip('spacing', t.clSpacing)}
          {tip('smoothing', t.clSmooth)}
          <div className="cl-row">
            <select
              aria-label={t.clTip}
              value=""
              onChange={(e) => {
                clearStyle()
                adjust(tipShape(e.target.value as (typeof tips)[number]))
              }}
            >
              <option disabled value="">
                {active?.brush.name ?? t.clTip}
              </option>
              {tips.map((k) => (
                <option key={k} value={k}>
                  {t[k]}
                </option>
              ))}
            </select>
            <button onClick={() => openLibrary()}>{t.libWindow}</button>
            <button onClick={() => panel('dynamics')}>{t.dynWindow}</button>
          </div>
          <Check label={t.brPressure} v={brush.pressure} set={(pressure) => adjust({ pressure })} />
        </>
      )}
      {(!sponge || full) && (
        <Check label={t.rtPressure} v={p.pressure} set={(pressure) => setProfile({ pressure })} />
      )}
      {full && <div className="cl-caption">{sponge ? t.rtMode : t.rtRange}</div>}
      {sponge ? (
        <>
          <Choice
            label={t.rtMode}
            compact={!full}
            value={s.mode}
            items={modes}
            set={(mode) => configureRT({ mode })}
          />
          {num('strength', t.rtStrength)}
          {s.mode === 'rtSaturate' && check('vibrance', t.rtVibrance)}
          {full && check('preserve', t.rtPreserve)}
        </>
      ) : (
        <>
          <Choice
            label={t.rtRange}
            compact={!full}
            items={ranges}
            value={s.range}
            set={(range) => configureRT({ range })}
          />
          {num('exposure', t.rtExposure)}
          {check('protect', t.rtProtect)}
        </>
      )}
      {(full || sponge) && check('skin', t.rtSkin)}
      {full && (
        <details>
          <summary>{t.rtAdvanced}</summary>
          {sponge ? (
            s.mode === 'rtSaturate' && (
              <>
                {s.vibrance && num('vivid', t.rtVivid)}
                {num('limit', t.rtLimit)}
                {check('saturated', t.rtSaturated)}
              </>
            )
          ) : (
            <>
              {s.range !== 'rtAll' && (
                <>
                  {num('center', t.rtCenter)}
                  {num('width', t.rtWidth, 1)}
                </>
              )}
              {num('maxEV', t.rtMax, 0, 4)}
              {s.protect && (
                <>
                  {num('protection', t.rtProtection)}
                  {check('highlights', t.rtHigh)}
                  {check('shadows', t.rtLow)}
                  {check('texture', t.rtTexture)}
                </>
              )}
              {p.output !== 'rtGray' && (
                <>
                  {check('hue', t.rtHue)}
                  {check('chroma', t.rtChroma)}
                  {s.hue && !s.chroma && check('gamut', t.rtGamut)}
                </>
              )}
            </>
          )}
          <small>{t.rtProfile}</small>
        </details>
      )}
      {full && s.skin && (
        <>
          <small>{t.rtColors}</small>
          {num('skinStrength', t.rtProtection)}
          {num('hueRange', t.rtHueRange, 1, 180)}
          {num('chromaRange', t.rtChromaRange, 1)}
          {num('lumaRange', t.rtLumaRange, 1)}
          <div className="cl-row">
            {s.samples.map((color, i) => (
              <button
                key={i}
                style={{ background: color, width: 26 }}
                title={color}
                aria-label={color}
                onClick={() => configureRT({ samples: s.samples.filter((_, j) => i !== j) })}
              />
            ))}
            <button aria-pressed={state.pick} onClick={() => updateRT({ pick: !state.pick })}>
              {state.pick ? t.rtSampling : t.rtSample}
            </button>
            <button onClick={() => configureRT({ samples: [] })}>{t.rtReset}</button>
            <button
              aria-pressed={state.view === 'rtSkinView'}
              onClick={() =>
                updateRT({ view: state.view === 'rtSkinView' ? 'rtAfter' : 'rtSkinView' })
              }
            >
              {t.rtSkinView}
            </button>
          </div>
        </>
      )}
      {full && <div className="cl-caption">{t.rtNon}</div>}
      <Choice
        label={t.rtOutput}
        compact={!full}
        items={sponge ? outputs.filter((v) => v !== 'rtGray') : outputs}
        value={p.output}
        set={(output) => {
          setProfile({ output })
          updateRT({ erase: false })
        }}
      />
    </>
  )
}

export function RetouchOptions() {
  const t = useText(),
    s = useRetouch()
  return (
    <div className="options cl-bar rt-bar">
      <button aria-label={t.rtPanel} title={t.rtPanel} onClick={() => showPanel('rtPanel')}>
        <SlidersHorizontal size={16} />
        <span>{t.rtPanel}</span>
      </button>
      <OptionStrip key={s.last}>
        <Choice label={t.rtTool} compact value={s.last} items={tools} set={selectEditorTool} />
        <Controls />
      </OptionStrip>
      <button
        aria-label={t.rtCompare}
        title={t.rtCompare}
        aria-pressed={s.view !== 'rtAfter'}
        onClick={() =>
          updateRT({ view: s.view === 'rtAfter' ? 'rtVertical' : 'rtAfter', hide: false })
        }
      >
        <SplitSquareHorizontal size={16} />
      </button>
    </div>
  )
}
export function Compare({ enabled, filter = false }: { enabled: boolean; filter?: boolean }) {
  const t = useText(),
    s = useRetouch(),
    hold = useRef(s.view)
  const [hist, setHist] = useState(false)
  return (
    <>
      <div className="cl-caption">{t.rtCompare}</div>
      <Choice
        label={t.rtView}
        items={
          filter
            ? views.filter((v) => v !== 'rtSkinView')
            : views.filter((v) => v !== 'fbDetailMap' && v !== 'fbEdgeMap')
        }
        value={s.view}
        set={(view) => updateRT({ view, hide: false })}
      />
      <Choice
        label={t.rtRef}
        items={['rtSession', 'rtStroke'] as const}
        value={s.reference}
        set={(reference) => updateRT({ reference })}
      />
      {(s.view === 'rtVertical' || s.view === 'rtHorizontal') && (
        <NumberControl
          label={t.rtSplit}
          slider
          min={0}
          max={100}
          value={s.split}
          set={(split) => updateRT({ split })}
        />
      )}
      <Check label={t.rtInside} v={s.inside} set={(inside) => updateRT({ inside })} />
      {enabled && <Check label={t.rtHide} v={s.hide} set={(hide) => updateRT({ hide })} />}
      <button
        onPointerDown={(e) => {
          hold.current = rt().view
          e.currentTarget.setPointerCapture(e.pointerId)
          updateRT({ view: 'rtBefore' })
        }}
        onLostPointerCapture={() => updateRT({ view: hold.current })}
      >
        {t.rtHold}
      </button>
      <Check
        label={t.rtWarning}
        v={s.view === 'rtWarning'}
        set={(v) => updateRT({ view: v ? 'rtWarning' : 'rtAfter' })}
      />
      {s.view === 'rtWarning' && (
        <>
          <Check label={t.rtHighlight} v={s.high} set={(high) => updateRT({ high })} />
          <Check label={t.rtShadow} v={s.low} set={(low) => updateRT({ low })} />
          <Check label={t.rtWatch} v={s.rgb} set={(rgb) => updateRT({ rgb })} />
          <Check label={t.rtNew} v={s.newOnly} set={(newOnly) => updateRT({ newOnly })} />
          <NumberControl
            label={t.rtThreshold}
            slider
            value={s.threshold}
            min={0}
            max={64}
            set={(threshold) => updateRT({ threshold })}
          />
          <NumberControl
            label={t.rtWarningOpacity}
            slider
            value={s.warningOpacity}
            min={0}
            max={100}
            set={(warningOpacity) => updateRT({ warningOpacity })}
          />
        </>
      )}
      <details onToggle={(e) => setHist(e.currentTarget.open)}>
        <summary>{t.rtHistogram}</summary>
        {hist && <Histogram />}
      </details>
    </>
  )
}
export function RetouchPanel({ tab }: { tab?: Tab }) {
  const t = useText(),
    s = useRetouch(),
    p = s.profiles[s.last],
    tool = useWorkspace((w) => w.tool)
  const [name, setName] = useState(''),
    [error, warn] = useState<TextKey>()
  const l = tab?.doc.layers.find((v) => v.id === tab.doc.activeLayerId)
  function edit(k: Parameters<typeof editRetouch>[1]) {
    if (!tab) return
    warn(undefined)
    try {
      editRetouch(tab, k)
    } catch (e) {
      warn(e instanceof Error && e.message in t ? (e.message as TextKey) : 'brBad')
    }
  }
  return (
    <div className="cl-panel rt-panel">
      <div className="cl-row">
        {tools.map((k) => (
          <button key={k} aria-pressed={tool === k} onClick={() => selectEditorTool(k)}>
            {t[k]}
          </button>
        ))}
      </div>
      {isRetouch(tool) && (
        <>
          <Controls full />
          {p.output !== 'rtDirect' && (
            <>
              <small>{p.output === 'rtGray' ? t.rtGrayInfo : t.rtDetails}</small>
              <button disabled={!tab} onClick={() => edit('rtCreate')}>
                {t.rtCreate}
              </button>
            </>
          )}
        </>
      )}
      {l?.retouch && (
        <>
          <div className="cl-caption">
            {l.name} · {t[l.retouch.settings.tool]}
          </div>
          <div className="cl-row">
            <button onClick={() => edit('rtLoad')}>{t.rtLoad}</button>
            {tool === l.retouch.settings.tool && (
              <button onClick={() => edit('rtChange')}>{t.rtChange}</button>
            )}
            {isRetouch(tool) && p.output !== 'rtDirect' && (
              <>
                <button aria-pressed={!s.erase} onClick={() => updateRT({ erase: false })}>
                  {t.rtAdd}
                </button>
                <button aria-pressed={s.erase} onClick={() => updateRT({ erase: true })}>
                  {t.rtErase}
                </button>
                <button onClick={() => edit('rtEdit')}>{t.rtEdit}</button>
              </>
            )}
          </div>
        </>
      )}
      {error && <small role="alert">{t[error]}</small>}
      {isRetouch(tool) && (
        <>
          <Compare enabled={!!l?.retouch} />
          <details>
            <summary>{t.rtSave}</summary>
            <div className="cl-row">
              <input
                aria-label={t.rtNamed}
                placeholder={t.rtNamed}
                maxLength={48}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <button
                disabled={!name.trim()}
                onClick={() => {
                  saveRT(name)
                  setName('')
                }}
              >
                {t.rtSave}
              </button>
            </div>
          </details>
          <small>{t.rtHint}</small>
        </>
      )}
    </div>
  )
}
