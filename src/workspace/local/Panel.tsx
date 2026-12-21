import { OptionStrip } from '../tools/OptionStrip'
import { useState } from 'react'
import { SlidersHorizontal, SplitSquareHorizontal } from 'lucide-react'
import { useText, type TextKey } from '../../i18n'
import {
  tools,
  filtering,
  blurs,
  sharpens,
  smudges,
  outputs,
  type Settings,
} from '../../engines/local/model'
import { scopes } from '../../engines/clone/mapping'
import { limits, tipShape, tips } from '../../engines/brush/settings'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { useBrush, adjust } from '../../stores/brush'
import { clearStyle, openLibrary, useLibrary } from '../../stores/library'
import { panel } from '../../stores/dynamics'
import { useFilter, presets, setFB, activateFB, configureFB, updateFB } from '../../stores/local'
import { useRetouch, updateRT } from '../../stores/retouch'
import { editFB } from '../../services/local'
import { Choice, Check, NumberControl } from '../clone/Panel'
import { showPanel } from '../layout/store'
import { selectEditorTool } from '../../engines/image/controller'
import { Compare } from '../retouch/Panel'

function Controls({ full = false }: { full?: boolean }) {
  const t = useText(),
    state = useFilter(),
    p = state.profiles[state.last],
    s = p.settings,
    smear = s.tool === 'fbSmudge',
    blur = s.tool === 'fbBlur',
    sharp = s.tool === 'fbSharpen'
  const directional = blur && s.blur === 'fbDirectional',
    surface = blur && s.blur === 'fbSurface'
  const brush = useBrush((s) => s.settings),
    active = useLibrary((s) => s.active)
  const num = (k: keyof Settings, label: string, min = 0, max = 100) => (
    <NumberControl
      label={label}
      value={s[k] as number}
      step={k === 'sigma' || k === 'detailRadius' || (k === 'radius' && !surface) ? 0.1 : 1}
      min={min}
      max={max}
      slider={full}
      set={(v) => configureFB({ [k]: v })}
    />
  )
  const check = (k: keyof Settings, label: string) => (
    <Check label={label} v={!!s[k]} set={(v) => configureFB({ [k]: v })} />
  )
  const tip = (k: keyof typeof p.tip, label: string) => (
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
      <select
        aria-label={t.fbPreset}
        value=""
        onChange={(e) => {
          const k = e.target.value as keyof typeof presets
          clearStyle()
          activateFB({ ...presets[k], output: p.output })
          adjust({ angle: 0, roundness: 100 })
        }}
      >
        <option value="" disabled>
          {t.fbPreset}
        </option>
        {(Object.keys(presets) as (keyof typeof presets)[]).map((k) => (
          <option key={k} value={k}>
            {t[k]}
          </option>
        ))}
      </select>
      {full && <div className="cl-caption">{t.rtBrush}</div>}
      {tip('size', t.clSize)}
      {tip('hardness', t.clHardness)}
      {full && tip('opacity', t.rtOpacity)}
      {(full || smear) && tip('flow', t.clFlow)}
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

      {num('strength', t.fbStrength)}
      {blur ? (
        <Choice
          label={t.rtMode}
          compact={!full}
          items={blurs}
          value={s.blur}
          set={(blur) => configureFB({ blur })}
        />
      ) : sharp ? (
        <Choice
          label={t.rtMode}
          compact={!full}
          items={sharpens}
          value={s.sharpen}
          set={(sharpen) => configureFB({ sharpen })}
        />
      ) : (
        <Choice
          label={t.rtMode}
          compact={!full}
          items={smudges}
          value={s.smudge}
          set={(smudge) => configureFB({ smudge, finger: smudge === 'fbFinger' })}
        />
      )}
      {!smear &&
        !directional &&
        num('radius', t.fbRadius, surface ? 1 : sharp ? 0.1 : 0, sharp || surface ? 100 : 250)}
      {directional && (
        <>
          {num('distance', t.fbDistance, 1, 250)}
          {p.output !== 'fbLocal' && check('follow', t.fbFollow)}
          {!s.follow && num('angle', t.fbAngle, -180, 180)}
        </>
      )}
      {(sharp || surface || (blur && s.blur === 'fbEdge')) &&
        num('threshold', t.fbThreshold, 0, 255)}
      {sharp && (
        <>
          {num('amount', t.fbAmount, 0, 500)}
          {check('details', t.fbDetails)}
          {full && (
            <>
              {check('noise', t.fbNoise)}
              {check('halo', t.fbHalo)}
              {check('luminosity', t.fbLum)}
            </>
          )}
        </>
      )}
      {smear && (
        <>
          {num('pickup', t.fbPickup)}
          {num('mixing', t.fbMixing)}
          <Check
            label={t.fbFinger}
            v={s.finger || s.smudge === 'fbFinger'}
            set={(finger) =>
              configureFB({
                finger,
                smudge: !finger && s.smudge === 'fbFinger' ? 'fbNormal' : s.smudge,
              })
            }
          />
          {full && (
            <>
              {num('wetness', t.fbWet)}
              {(s.finger || s.smudge === 'fbFinger') && (
                <>
                  {num('load', t.fbLoadPaint)}
                  {num('fade', t.fbFade, 1, 5000)}
                </>
              )}
              {num('persistence', t.fbPersist)}
              {num('drag', t.fbDragRate, 0, 200)}
              {check('outside', t.fbOutside)}
            </>
          )}
        </>
      )}
      {check('pressure', t.fbPressure)}
      {full && (
        <>
          {s.pressure && num('minimum', t.fbMinimum)}
          <details>
            <summary>{t.fbAdvanced}</summary>
            {blur && !directional && s.blur !== 'fbSoft' && (
              <>
                {num('sigma', t.fbSigma, 0, 250)}
                <small>{t.fbAuto}</small>
              </>
            )}
            {blur && (surface || s.blur === 'fbEdge') && (
              <>
                {num('edge', t.fbEdgeProtect)}
                {num('lumaThreshold', t.fbLumaLimit, 0, 255)}
              </>
            )}
            {sharp && (
              <>
                {s.sharpen === 'fbDetail' && (
                  <>
                    {num('fine', t.fbFine)}
                    {num('medium', t.fbMedium)}
                    {num('large', t.fbLarge)}
                  </>
                )}
                {s.noise && (
                  <>
                    {num('noiseLimit', t.fbNoiseLimit, 0, 255)}
                    {num('reduction', t.fbReduction)}
                    {check('flat', t.fbFlat)}
                  </>
                )}
                {s.halo && (
                  <>
                    {num('limit', t.fbLimit)}
                    {check('high', t.fbHigh)}
                    {check('low', t.fbLow)}
                  </>
                )}
                {check('saturated', t.fbSaturated)}
              </>
            )}
            {check('texture', t.fbTexture)}
            {s.texture && (
              <>
                {num('textureStrength', t.fbTextureGain)}
                {num('detailRadius', t.fbDetailRadius, 0.1, 30)}
              </>
            )}
          </details>
          <div className="cl-caption">{t.fbOutput}</div>
        </>
      )}
      <Choice
        compact={!full}
        label={t.fbOutput}
        value={p.output}
        items={smear ? outputs.filter((k) => k !== 'fbLocal' && k !== 'fbRetouch') : outputs}
        set={(output) => setFB({ output })}
      />
      {p.output !== 'fbMask' && p.output !== 'fbLocal' && (
        <Choice
          label={t.fbScope}
          items={scopes}
          value={s.scope}
          set={(scope) => configureFB({ scope })}
        />
      )}
      {p.output !== 'fbMask' && !sharp && (
        <Choice
          label={t.fbAlpha}
          compact
          items={['fbAlpha', 'fbAffect'] as const}
          value={s.preserve ? 'fbAlpha' : 'fbAffect'}
          set={(k) => configureFB({ preserve: k === 'fbAlpha' })}
        />
      )}
      {full && p.output !== 'fbDirect' && (
        <small>
          {p.output === 'fbCopy'
            ? t.fbCopyHint
            : p.output === 'fbLocal'
              ? t.fbLocalHint
              : p.output === 'fbMask'
                ? t.fbMaskHint
                : t.fbRetouchHint}
        </small>
      )}
    </>
  )
}
export function FilterOptions() {
  const t = useText(),
    s = useRetouch(),
    last = useFilter((v) => v.last)
  return (
    <div className="options cl-bar rt-bar fb-bar">
      <button aria-label={t.fbPanel} title={t.fbPanel} onClick={() => showPanel('fbPanel')}>
        <SlidersHorizontal size={16} />
        <span>{t.fbPanel}</span>
      </button>
      <OptionStrip key={last}>
        <Choice label={t.rtTool} compact value={last} items={tools} set={selectEditorTool} />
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

export function FilterPanel({ tab }: { tab?: Tab }) {
  const t = useText(),
    s = useFilter(),
    p = s.profiles[s.last],
    tool = useWorkspace((w) => w.tool)
  const l = tab?.doc.layers.find((l) => l.id === tab.doc.activeLayerId)
  const [error, warn] = useState<TextKey>()
  function edit(k: Parameters<typeof editFB>[1]) {
    if (!tab) return
    warn(undefined)
    try {
      editFB(tab, k)
    } catch (e) {
      warn(e instanceof Error && e.message in t ? (e.message as TextKey) : 'brBad')
    }
  }
  return (
    <div className="cl-panel rt-panel fb-panel">
      <div className="cl-row">
        {tools.map((k) => (
          <button key={k} aria-pressed={tool === k} onClick={() => selectEditorTool(k)}>
            {t[k]}
          </button>
        ))}
      </div>
      {filtering(tool) && (
        <>
          <Controls full />
          {p.output === 'fbLocal' && (
            <button disabled={!tab} onClick={() => edit('fbCreate')}>
              {t.fbCreate}
            </button>
          )}
        </>
      )}
      {l?.localFilter && (
        <>
          <div className="cl-caption">
            {l.name} · {t[l.localFilter.settings.tool]}
          </div>
          <div className="cl-row">
            <button onClick={() => edit('fbLoad')}>{t.fbLoad}</button>
            {tool === l.localFilter.settings.tool && (
              <button onClick={() => edit('fbChange')}>{t.fbChange}</button>
            )}
            {filtering(tool) && p.output === 'fbLocal' && (
              <>
                <button aria-pressed={!s.erase} onClick={() => updateFB({ erase: false })}>
                  {t.rtAdd}
                </button>
                <button aria-pressed={s.erase} onClick={() => updateFB({ erase: true })}>
                  {t.rtErase}
                </button>
                <button onClick={() => edit('fbReset')}>{t.fbReset}</button>
              </>
            )}
          </div>
        </>
      )}
      {error && <small role="alert">{t[error]}</small>}
      {filtering(tool) && (
        <>
          <Compare filter enabled={!!l?.localFilter} />
          <button onClick={() => updateRT({ view: 'rtShowMask' })}>{t.fbShowMask}</button>
          <small>{t.fbHint}</small>
        </>
      )}
    </div>
  )
}
