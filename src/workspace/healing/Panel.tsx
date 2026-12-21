import { useEffect, useRef } from 'react'
import { Bandage, ScanSearch, SlidersHorizontal } from 'lucide-react'
import { useText } from '../../i18n'
import { useWorkspace } from '../../stores/workspace'
import {
  useHealing,
  configure,
  updateHeal,
  resetHealing,
  views,
  healingTool,
  heal,
} from '../../stores/healing'
import { clone, current, change, editSlot, useClone, sourceOf } from '../../stores/clone'
import { clearStyle, openLibrary, useLibrary } from '../../stores/library'
import { adjust, useBrush } from '../../stores/brush'
import { panel } from '../../stores/dynamics'
import { tipShape, tips } from '../../engines/brush/settings'
import { methods, tasks, preset, radii, qualities } from '../../engines/healing/model'
import { scopes } from '../../engines/clone/mapping'
import { showPanel } from '../layout/store'
import { Choice, Check, Size, NumberControl, SlotButton } from '../clone/Panel'
import { selectEditorTool } from '../../engines/image/controller'
import './healing.css'
function Type({ manual }: { manual: boolean }) {
  const t = useText(),
    s = useHealing((v) => v.settings)
  return (
    <Choice
      label={t.hlMethod}
      compact
      items={manual ? methods : methods.filter((k) => k !== 'hlSampled')}
      value={s.method}
      set={(method) => configure({ method })}
    />
  )
}
function Output({ compact = false }: { compact?: boolean }) {
  const s = useHealing((v) => v.settings),
    t = useText()
  return (
    <Choice
      label={t.clNon}
      compact={compact}
      items={['hlActive', 'hlNew', 'hlRetouch'] as const}
      value={s.output}
      set={(output) => configure({ output })}
    />
  )
}
function Brush({ full = false }: { full?: boolean }) {
  const t = useText(),
    active = useLibrary((s) => s.active),
    s = useHealing((v) => v.settings),
    pressure = useBrush((s) => s.settings.pressure)
  return (
    <>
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
      <Size label={t.clSize} k="size" />
      <Size label={t.clHardness} k="hardness" />
      {full && (
        <>
          <button onClick={() => openLibrary()}>{t.libWindow}</button>
          <Size label={t.clStrength} k="opacity" />
          <Size label={t.clFlow} k="flow" />
          <Size label={t.clSpacing} k="spacing" />
          <Size label={t.clSmooth} k="smoothing" />
          <Size label={t.clAngle} k="angle" />
          <Size label={t.clRound} k="roundness" />
          <Check label={t.brPressure} v={pressure} set={(pressure) => adjust({ pressure })} />
          <Size label={t.hlMinimum} k="minimum" />
          <Check label={t.hlPressure} v={s.pressure} set={(pressure) => configure({ pressure })} />
          <button onClick={() => panel('dynamics')}>{t.dynWindow}</button>
        </>
      )}
    </>
  )
}
function Source({ manual, compact = false }: { manual: boolean; compact?: boolean }) {
  const t = useText(),
    s = useHealing((v) => v.settings)
  useClone()
  const slot = current()
  return (
    <>
      {manual && (
        <Check
          label={t.clAligned}
          v={slot.aligned}
          set={(aligned) => editSlot({ aligned, anchor: undefined })}
        />
      )}
      <Choice
        label={t.clSample}
        compact={compact}
        value={s.scope}
        items={scopes}
        set={(scope) => {
          configure({ scope })
          if (manual) editSlot({ scope })
        }}
      />
    </>
  )
}
export function HealingOptions({ manual }: { manual: boolean }) {
  const t = useText(),
    s = useHealing((v) => v.settings),
    review = useHealing((v) => !!v.preview)
  useEffect(() => {
    if (review) showPanel('hlPanel')
  }, [review])
  return (
    <div className="options cl-bar hl-bar">
      <button title={t.hlPanel} aria-label={t.hlPanel} onClick={() => showPanel('hlPanel')}>
        <SlidersHorizontal size={16} />
        <span>{t.hlPanel}</span>
      </button>
      <div className="cl-scroll">
        <Type manual={manual} />
        <Choice
          label={t.hlQuality}
          compact
          value={s.quality}
          items={qualities}
          set={(quality) => configure({ quality })}
        />
        <Brush />
        <Source manual={manual} compact />
        <Output compact />
        <Choice
          label={t.hlTask}
          compact
          value={s.task}
          items={tasks}
          set={(task) => configure(preset(task))}
        />
        {manual ? (
          <>
            <Size label={t.clStrength} k="opacity" />
            <Size label={t.clFlow} k="flow" />
            <NumberControl
              label={t.hlColor}
              value={s.color}
              min={0}
              max={100}
              set={(color) => configure({ color })}
            />
          </>
        ) : (
          <NumberControl
            label={t.hlEdge}
            value={s.edge}
            min={0}
            max={100}
            set={(edge) => configure({ edge })}
          />
        )}
      </div>
      <button
        title={t.hlCompare}
        aria-label={t.hlCompare}
        aria-pressed={s.compare}
        onClick={() => {
          configure({ compare: !s.compare })
          showPanel('hlPanel')
        }}
      >
        <ScanSearch size={17} />
      </button>
    </div>
  )
}
function Thumb({ data }: { data: Uint8ClampedArray }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    ref.current
      ?.getContext('2d')
      ?.putImageData(new ImageData(new Uint8ClampedArray(data), 32, 32), 0, 0)
  }, [data])
  return <canvas width={32} height={32} ref={ref} aria-hidden />
}
function Compare() {
  const t = useText(),
    { preview, index, view } = useHealing()
  if (!preview) return null
  const {
      box,
      source,
      result: { repairs },
    } = preview,
    n = repairs.length
  function pick(i: number) {
    updateHeal({ index: (i + n) % n, view: 'hlAfter' })
  }
  return (
    <>
      <div className="hl-candidates">
        {repairs.map(({ candidate: b, thumbnail, method }, i) => (
          <button key={i} aria-pressed={i === index} onClick={() => pick(i)}>
            <Thumb data={thumbnail} />
            <span>
              {t.hlCandidate} {i + 1} · {Math.round(b.confidence * 100)}%<br />
              {Math.round(source?.x ?? box.x + box.width / 2 + b.dx)},{' '}
              {Math.round(source?.y ?? box.y + box.height / 2 + b.dy)} · {t.hlTexture}{' '}
              {Math.round(b.texture * 100)}%<small>{t[method]}</small>
            </span>
          </button>
        ))}
      </div>
      {n > 1 && (
        <div className="cl-row">
          <button onClick={() => pick(index - 1)}>{t.hlPrevious}</button>
          <button onClick={() => pick(index + 1)}>{t.hlNext}</button>
        </div>
      )}
      <Choice label={t.hlView} items={views} value={view} set={(view) => updateHeal({ view })} />
      <i className="hl-score" />
      <small>{t.hlRelative}</small>
      <div className="cl-row">
        <button
          onClick={() => {
            heal().cancel?.()
            selectEditorTool('healing')
          }}
        >
          {t.hlOther}
        </button>
        <button onClick={() => heal().cancel?.()}>{t.hlRestore}</button>
      </div>
    </>
  )
}
export function HealingPanel() {
  const t = useText(),
    state = useHealing(),
    s = state.settings,
    tool = useWorkspace((w) => w.tool)
  const manual = tool === 'healing',
    slots = useClone((s) => s.slots),
    slot = current()
  useWorkspace((w) => w.tabs)
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    if (state.preview) ref.current?.scrollTo(0, 0)
  }, [state.preview])
  const num = (key: keyof typeof s, label: string, min = 0, max = 100) => (
    <NumberControl
      label={label}
      slider
      min={min}
      max={max}
      value={Number(s[key])}
      set={(value) => configure({ [key]: Math.round(value) })}
    />
  )
  const flag = (key: keyof typeof s, label: string) => (
    <Check label={label} v={!!s[key]} set={(value) => configure({ [key]: value })} />
  )
  return (
    <section ref={ref} className="cl-panel hl-panel">
      <div className="cl-caption">
        <Bandage size={16} />
        {t.hlPanel}
      </div>
      <div className="cl-row">
        <button aria-pressed={manual} onClick={() => selectEditorTool('healing')}>
          {t.hlManual}
        </button>
        <button
          aria-pressed={tool === 'spotHealing'}
          onClick={() => selectEditorTool('spotHealing')}
        >
          {t.hlAutomatic}
        </button>
      </div>
      {(state.stage || state.message) && (
        <small role="status">{t[(state.stage ?? state.message)!]}</small>
      )}
      <Compare />
      <small>{manual ? t.hlHint : t.hlSpotHint}</small>
      {manual && (
        <>
          <div className="cl-slots">
            {slots.map((v, i) => (
              <SlotButton key={i} index={i} s={v} />
            ))}
          </div>
          <small>
            {sourceOf(slot)?.layer.name ?? t.clMissing} · {t[slot.scope]}
          </small>
          <div className="cl-row">
            <button onClick={() => showPanel('clPanel')}>
              {t.clPanel} · {t.clAdjust}
            </button>
          </div>
          <Check label={t.clShow} v={clone().overlay} set={(overlay) => change({ overlay })} />
          <small>{t.hlManualNote}</small>
        </>
      )}
      <Source manual={manual} />
      <Output />
      {s.output !== 'hlActive' && <small>{t.hlMaskNote}</small>}
      {flag('compare', t.hlCompare)}
      {num('threshold', t.hlThreshold)}
      <details open>
        <summary>{t.hlMethod}</summary>
        <Choice
          label={t.hlTask}
          items={tasks}
          value={s.task}
          set={(task) => configure(preset(task))}
        />
        <label>
          {t.hlMethod}
          <Type manual={manual} />
        </label>
        <Choice
          label={t.hlQuality}
          items={qualities}
          value={s.quality}
          set={(quality) => configure({ quality })}
        />
        {!manual && (
          <>
            <Choice
              label={t.hlRadius}
              items={radii}
              value={s.radius}
              set={(radius) => configure({ radius })}
            />
            {s.radius === 'hlCustom' && num('distance', t.hlRadius + ' px', 5, 2000)}
            {num('count', t.hlCandidates, 1, 3)}
          </>
        )}
        {num('patch', t.hlPatch, 3, 41)}
        {s.task === 'hlDust' && (
          <>
            {num('dust', t.hlDustSize, 1, 50)}
            {num('detection', t.hlDetection)}
            {flag('fine', t.hlFine)}
            {flag('grain', t.hlGrain)}
          </>
        )}
      </details>
      <details open>
        <summary>{t.hlColor}</summary>
        {num('texture', t.hlStrength, 0, 150)}
        {num('color', t.hlColor)}
        {num('light', t.hlLight)}
        {num('contrast', t.hlContrast)}
        {flag('preserve', t.hlPreserve)}
        {flag('highlights', t.mtHighlights)}
        {flag('shadows', t.hlShadows)}
      </details>
      <details open>
        <summary>{t.hlEdge}</summary>
        {num('edge', t.hlEdge)}
        {num('sensitivity', t.hlSensitivity)}
        {flag('strong', t.hlStrong)}
        {flag('transparent', t.hlTransparent)}
      </details>
      {healingTool(tool) && (
        <details>
          <summary>{t.clBrush}</summary>
          <Brush full />
        </details>
      )}
      <div className="cl-row">
        <button onClick={resetHealing}>{t.hlReset}</button>
      </div>
      {(state.preview || state.stage) && (
        <div className="cl-row hl-footer">
          <button disabled={!state.retry || !!state.stage} onClick={() => state.retry?.()}>
            {t.hlRetry}
          </button>
          <button className="hl-action" disabled={!state.preview} onClick={() => state.apply?.()}>
            {t.hlApplyChoice}
          </button>
          <button onClick={() => state.cancel?.()}>{t.cwCancel}</button>
        </div>
      )}
    </section>
  )
}
