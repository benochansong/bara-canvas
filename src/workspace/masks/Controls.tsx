import { useState, useRef } from 'react'
import { useText, type TextKey } from '../../i18n'
import type { Tab } from '../../stores/workspace'
import type { Layer } from '../../core/layer/model'
import { geometry, numeric, type Field } from '../../engines/masks/geometry'
import { types, blends, type Gradient } from '../../engines/masks/edits'
import { comparisons, previews, type Session } from '../../engines/masks/studio'
import { angle, sub, length } from '../../engines/transform/matrix'
import {
  applyDraft,
  cancelDraft,
  changeAppearance,
  changeDraft,
  displayDraft,
  draft,
  resetMask,
  startDraft,
  canTransform,
} from '../../services/maskEditor'
import { accessMask } from '../../services/masks'
import { maskUI, useMasks } from '../../services/maskSession'
import { maskMenu } from './commands'
import { Presets } from './Presets'
import './studio.css'
const num = (v: number) => String(+v.toFixed(3))
type Params = {
  name: string
  value: number
  set: (n: number) => void
  min?: number
  max?: number
  step?: number
  unit?: string
  live?: boolean
}
function NumberBox({
  name,
  value,
  set,
  min = -1e7,
  max = 1e7,
  step = 1,
  unit = '',
  live = false,
}: Params) {
  const [text, write] = useState<string>(),
    cancel = useRef(false)
  const valid = (v: string) => !!v.trim() && Number.isFinite(Number(v))
  const fix = (v: number) => Math.max(min, Math.min(max, v))
  return (
    <span className="mx-num">
      <input
        type="text"
        role="spinbutton"
        inputMode="decimal"
        aria-label={name}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        value={text ?? num(value)}
        onFocus={() => {
          cancel.current = false
        }}
        onChange={(e) => {
          const v = e.target.value
          write(v)
          if (live && valid(v)) set(fix(+v))
        }}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Escape') {
            cancel.current = true
            write(undefined)
            cancelDraft()
            e.currentTarget.blur()
          }
          if (e.key === 'Enter') {
            e.preventDefault()
            e.currentTarget.blur()
          }
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            const n = fix(
              (text && valid(text) ? +text : value) +
                (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1),
            )
            write(num(n))
            if (live) set(n)
          }
        }}
        onBlur={() => {
          if (!cancel.current && text !== undefined) {
            if (valid(text)) {
              if (!live) set(fix(+text))
              else finishAuto()
            } else if (live) cancelDraft()
          }
          write(undefined)
        }}
      />
      {unit}
    </span>
  )
}
function finishAuto() {
  const s = draft()
  if (s && (s.kind === 'mxFeather' || s.kind === 'mxDensity')) applyDraft()
}
function Slider(p: Params & { tip?: string; reset?: () => void; auto?: boolean }) {
  const t = useText()
  const { name, min = 0, max = 100, value, set, step = 1, tip } = p
  return (
    <div className="mx-slider" title={tip}>
      <span>{name}</span>
      <input
        type="range"
        aria-label={name}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => set(e.target.valueAsNumber)}
        onPointerUp={() => {
          if (p.auto) finishAuto()
        }}
        onPointerCancel={() => {
          if (p.auto) cancelDraft()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation()
            cancelDraft()
          }
          if (e.shiftKey && e.key.startsWith('Arrow')) {
            e.preventDefault()
            set(
              Math.max(
                min,
                Math.min(
                  max,
                  value + (['ArrowLeft', 'ArrowDown'].includes(e.key) ? -10 : 10) * step,
                ),
              ),
            )
          }
        }}
        onKeyUp={(e) => {
          if (p.auto && e.key.startsWith('Arrow')) finishAuto()
        }}
        onBlur={() => {
          if (p.auto) finishAuto()
        }}
      />
      <NumberBox {...p} min={min} max={max} live />
      {p.reset && (
        <button
          title={p.name === t.mxDensity ? t.mxResetDensity : t.mxResetFeather}
          onClick={p.reset}
        >
          ↺
        </button>
      )}
    </div>
  )
}
function Appearance({ tab, auto = false }: { tab: Tab; auto?: boolean }) {
  const t = useText(),
    d = useMasks((s) => s.draft),
    m = d?.mask ?? accessMask(tab).m!
  return (
    <>
      <Slider
        auto={auto}
        name={t.mxDensity}
        value={m.density * 100}
        unit="%"
        tip={t.mxDensityTip}
        set={(v) => changeAppearance(tab, 'density', v)}
        reset={auto ? () => resetMask(tab, 'mxResetDensity') : undefined}
      />
      <Slider
        auto={auto}
        name={t.mxFeather}
        value={m.feather}
        max={1000}
        step={0.1}
        unit="px"
        tip={t.mxFeatherTip}
        set={(v) => changeAppearance(tab, 'feather', v)}
        reset={auto ? () => resetMask(tab, 'mxResetFeather') : undefined}
      />
    </>
  )
}
function Commands({ tab, keys }: { tab: Tab; keys: TextKey[] }) {
  const t = useText()
  return (
    <div className="lm-actions">
      {maskMenu(tab)
        .filter((v) => keys.includes(v.key))
        .map((v) => (
          <button
            key={v.key}
            disabled={v.disabled}
            title={v.hint && t[v.hint]}
            onClick={() => v.run?.()}
          >
            {t[v.key]}
          </button>
        ))}
    </div>
  )
}
export function Advanced({ tab, l }: { tab: Tab; l: Layer }) {
  const t = useText(),
    { edit } = accessMask(tab),
    g = geometry(l, l.pasteMask!)
  return (
    <>
      <fieldset className="mx-main" disabled={!edit}>
        <details open>
          <summary>{t.mxAdjust}</summary>
          <Appearance tab={tab} auto />
          <div className="lm-actions">
            <button disabled={!canTransform(tab)} onClick={() => startDraft(tab, 'mxTransform')}>
              {t.mxTransform}
            </button>
            <button onClick={() => startDraft(tab, 'mxGradient')}>{t.mxGradient}</button>
          </div>
          <Commands tab={tab} keys={['smInvertMask']} />
        </details>
        <details>
          <summary>{t.mxTransform}</summary>
          <small>
            X {num(g.x)} · Y {num(g.y)} · {num(g.width)} × {num(g.height)} · {num(g.rotation)}°
          </small>
          <Commands tab={tab} keys={['mxTransform']} />
          <button disabled={!canTransform(tab)} onClick={() => resetMask(tab, 'mxResetTransform')}>
            {t.mxResetTransform}
          </button>
        </details>
        <details open>
          <summary>{t.mxRefine}</summary>
          <Commands tab={tab} keys={['mxRefine', 'lmRefine']} />
        </details>
        <Presets tab={tab} />
      </fieldset>
      <details>
        <summary>{t.mxActions}</summary>
        <Commands
          tab={tab}
          keys={[
            'mxCopy',
            'mxPaste',
            'mxDuplicate',
            'mxMove',
            'mxCopyProps',
            'mxPasteProps',
            'mxRawSel',
            'mxFinalSel',
            'mxFinalAdd',
            'mxFinalSub',
            'mxFinalAnd',

            'lmApply',
            'smRemoveMask',
          ]}
        />
        <div className="lm-actions">
          <button disabled={!edit} onClick={() => resetMask(tab, 'mxResetAppearance')}>
            {t.mxResetAppearance}
          </button>
          <button disabled={!canTransform(tab)} onClick={() => resetMask(tab, 'mxReset')}>
            {t.mxReset}
          </button>
        </div>
      </details>
    </>
  )
}
function Transform({ s }: { s: Session }) {
  const t = useText(),
    g = geometry(s.l, s.mask)
  const change = (k: Field, n: number) => {
    try {
      const mask = numeric(s.l, s.mask, k, n, s.lock)
      changeDraft({
        mask,
        action:
          k === 'rotation'
            ? 'mxRotate'
            : k.startsWith('flip')
              ? 'mxFlip'
              : k === 'x' || k === 'y'
                ? 'lmMove'
                : 'mxTransform',
      })
    } catch {
      maskUI({ failure: 'mxBad' })
    }
  }
  const field = (name: string, k: Field, v: number, min?: number, max?: number, unit?: string) => (
    <label>
      {name}
      <NumberBox name={name} value={v} set={(n) => change(k, n)} min={min} max={max} unit={unit} />
    </label>
  )
  return (
    <>
      <div className="mx-pair">
        {field('X', 'x', g.x)}
        {field('Y', 'y', g.y)}
        {field(t.mxWidth, 'width', g.width, 0.01)}
        {field(t.mxHeight, 'height', g.height, 0.01)}
        {field('X %', 'sx', g.sx, 0.01, 1e6)}
        {field('Y %', 'sy', g.sy, 0.01, 1e6)}
      </div>
      <label>
        <input
          type="checkbox"
          checked={s.lock}
          onChange={(e) => displayDraft({ lock: e.target.checked })}
        />
        {t.mxLock}
      </label>
      {field(t.mxAngleValue, 'rotation', g.rotation, -3600, 3600, '°')}
      <div className="mx-pair">
        {field(t.mxOrigin + ' X', 'pivotX', g.pivot.x)}
        {field(t.mxOrigin + ' Y', 'pivotY', g.pivot.y)}
      </div>
      <div className="lm-actions">
        <button onClick={() => change('flipX', 1)}>{t.mxFlipX}</button>
        <button onClick={() => change('flipY', 1)}>{t.mxFlipY}</button>
      </div>
      <div className="mx-triple">
        {[-90, 90, 180].map((a) => (
          <button key={a} onClick={() => change('rotation', g.rotation + a)}>
            {a > 0 ? '+' : ''}
            {a}°
          </button>
        ))}
      </div>
      {field(t.mxSkewX + ' Δ', 'skewX', 0, -85, 85, '°')}
      {field(t.mxSkewY + ' Δ', 'skewY', 0, -85, 85, '°')}
    </>
  )
}
function GradientFields({ s }: { s: Session }) {
  const g = s.gradient,
    t = useText(),
    v = sub(g.end, g.start)
  const patch = (p: Partial<Gradient>) => changeDraft({ gradient: { ...g, ...p } })
  return (
    <>
      <small>
        {num(angle(v))}° · {num(length(v))} px
      </small>
      <div className="mx-pair">
        <select
          aria-label={t.mxKind}
          value={g.kind}
          onChange={(e) => patch({ kind: e.target.value as Gradient['kind'] })}
        >
          {types.map((k) => (
            <option key={k} value={k}>
              {t[k]}
            </option>
          ))}
        </select>
        <select
          aria-label={t.mxMode}
          value={g.blend}
          onChange={(e) => patch({ blend: e.target.value as Gradient['blend'] })}
        >
          {blends.map((k) => (
            <option key={k} value={k}>
              {t[k]}
            </option>
          ))}
        </select>
      </div>
      <Slider name={t.mxFrom} value={g.from} max={255} set={(from) => patch({ from })} />
      <Slider name={t.mxTo} value={g.to} max={255} set={(to) => patch({ to })} />
      <Slider
        name={t.mxMid}
        min={1}
        max={99}
        value={g.middle}
        unit="%"
        set={(middle) => patch({ middle })}
      />
      <Slider name={t.mxOpacity} value={g.opacity} unit="%" set={(opacity) => patch({ opacity })} />
      <div className="mx-pair">
        <button aria-pressed={g.reverse} onClick={() => patch({ reverse: !g.reverse })}>
          {t.mxReverse}
        </button>
        <button aria-pressed={g.dither} onClick={() => patch({ dither: !g.dither })}>
          {t.mxDither}
        </button>
      </div>
      {g.stops.map((p, i) => {
        const set = (q: Partial<typeof p>) =>
          patch({ stops: g.stops.map((v, j) => (i === j ? { ...v, ...q } : v)) })
        return (
          <div className="mx-stop" key={i}>
            <NumberBox
              name={t.mxPosition + ' ' + (i + 1)}
              min={1}
              max={99}
              value={p.offset}
              unit="%"
              set={(offset) => set({ offset })}
            />
            <NumberBox
              name={t.lmValue + ' ' + (i + 1)}
              min={0}
              max={255}
              value={p.value}
              set={(value) => set({ value })}
            />
            <button
              title={t.mxRemove}
              onClick={() => patch({ stops: g.stops.filter((_, j) => i !== j) })}
            >
              ×
            </button>
          </div>
        )
      })}
      <button
        disabled={g.stops.length >= 16}
        onClick={() => patch({ stops: [...g.stops, { offset: 50, value: 128 }] })}
      >
        + {t.mxStop}
      </button>
    </>
  )
}

export function SessionPanel({ s }: { s: Session }) {
  const t = useText()
  const edge = (
    k: keyof Session['edges'],
    name: string,
    max = 100,
    min = 0,
    unit = '%',
    tip?: string,
  ) => (
    <Slider
      {...{ name, max, min, unit, tip }}
      value={s.edges[k]}
      set={(n) => changeDraft({ edges: { ...s.edges, [k]: n } })}
    />
  )
  return (
    <section className="mx-session">
      <details open>
        <summary>{t[s.kind]}</summary>
        {s.kind === 'mxTransform' ? (
          <Transform s={s} />
        ) : s.kind === 'mxGradient' ? (
          <GradientFields s={s} />
        ) : (
          <>
            {edge('smooth', t.mxSmooth)}
            {edge('contrast', t.mxContrast)}
            {edge('shift', t.mxShift, 100, -100, '%', t.mxShiftTip)}
            {edge('expand', t.mxExpand, 500, 0, 'px')}
            {edge('contract', t.mxContract, 500, 0, 'px')}
          </>
        )}
      </details>
      <details open>
        <summary>{t.mxAdjust}</summary>
        <Appearance tab={s.tab} />
        <button
          aria-pressed={s.mask.inverted}
          onClick={() => changeDraft({ mask: { ...s.mask, inverted: !s.mask.inverted } })}
        >
          {t.lmInvert}
        </button>
      </details>
    </section>
  )
}
export function MaskBar({ s }: { s: Session }) {
  const t = useText()
  return (
    <div className="mx-bar">
      <strong>{t[s.kind]}</strong>
      <select
        aria-label={t.mxView}
        value={s.preview}
        onChange={(e) => displayDraft({ preview: e.target.value as Session['preview'] })}
      >
        {previews.map((k) => (
          <option key={k} value={k}>
            {t[k]}
          </option>
        ))}
      </select>
      <button aria-pressed={s.raw} onClick={() => displayDraft({ raw: !s.raw })}>
        {t[s.raw ? 'mxRaw' : 'mxEffective']}
      </button>
      <select
        aria-label={t.mxCompare}
        value={s.compare}
        onChange={(e) => displayDraft({ compare: e.target.value as Session['compare'] })}
      >
        {comparisons.map((k) => (
          <option key={k} value={k}>
            {t[k]}
          </option>
        ))}
      </select>
      <button
        aria-pressed={s.hold}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          displayDraft({ hold: true })
        }}
        onLostPointerCapture={() => displayDraft({ hold: false })}
        onKeyDown={(e) => {
          if (e.key === ' ') {
            e.stopPropagation()
            displayDraft({ hold: true })
          }
        }}
        onKeyUp={() => displayDraft({ hold: false })}
        onBlur={() => displayDraft({ hold: false })}
      >
        {t.mxHold}
      </button>
      <button className="primary" onClick={applyDraft}>
        {t.mxApply}
      </button>
      <button onClick={cancelDraft}>{t.cancel}</button>
      {s.pending && <small role="status">{t.mxBusy}</small>}
    </div>
  )
}
