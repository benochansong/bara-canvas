import { Presets } from '../brush/Controls'
import { useEffect, useRef, useState } from 'react'
import { Stamp, RotateCcw, Ellipsis, Plus, TriangleAlert, Eye, EyeOff } from 'lucide-react'
import { useText, type TextKey } from '../../i18n'
import {
  editSlot,
  reset,
  resetSlot,
  select,
  current,
  change,
  setup,
  sourceOf,
  useClone,
  clone,
} from '../../stores/clone'
import { useWorkspace } from '../../stores/workspace'
import { useBrush, adjust } from '../../stores/brush'
import { panel } from '../../stores/dynamics'
import { openLibrary, useLibrary, clearStyle } from '../../stores/library'
import {
  empty,
  scopes,
  interpolation,
  transfers,
  destinations,
  modes,
  previews,
  transform,
  type Slot,
} from '../../engines/clone/mapping'
import { limits, tipShape, tips, type Field } from '../../engines/brush/settings'
import { showPanel } from '../layout/store'
import { thumbnail } from './preview'
import './clone.css'
export function Choice<T extends TextKey>({
  label,
  items,
  value,
  set,
  compact = false,
}: {
  label: string
  items: readonly T[]
  value: T
  set: (v: T) => void
  compact?: boolean
}) {
  const t = useText()
  return (
    <label>
      {!compact && label}
      <select
        aria-label={label}
        value={value}
        title={label}
        onChange={(e) => set(e.target.value as T)}
      >
        {items.map((k) => (
          <option key={k} value={k}>
            {t[k]}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Check({ label, v, set }: { label: string; v: boolean; set: (v: boolean) => void }) {
  return (
    <label className="cl-check">
      <input type="checkbox" checked={v} onChange={(e) => set(e.target.checked)} />
      {label}
    </label>
  )
}
export function NumberControl({
  label,
  min,
  max,
  value,
  set,
  step = 1,
  slider = false,
}: {
  label: string
  min: number
  max: number
  value: number
  set: (n: number) => void
  step?: number
  slider?: boolean
}) {
  const [text, edit] = useState<string>()
  function commit(s: string) {
    const n = Number(s)
    const v = Math.max(min, Math.min(max, n))
    if (s.trim() && Number.isFinite(n) && v !== value) set(v)
    edit(undefined)
  }
  return (
    <label>
      {label}
      {slider && (
        <input
          aria-label={label}
          min={min}
          max={max}
          value={value}
          step={step}
          type="range"
          onChange={(e) => set(e.target.valueAsNumber)}
        />
      )}
      <input
        type="number"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={text ?? +value.toFixed(2)}
        onChange={(e) => {
          const n = e.target.valueAsNumber
          edit(e.target.value)
          if (n >= min && n <= max) set(n)
        }}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
    </label>
  )
}
export function Size({ k, label }: { k: Field; label: string }) {
  const v = useBrush((s) => s.settings[k]),
    [, min, max] = limits[k]
  return (
    <NumberControl label={label} min={min} max={max} value={v} set={(n) => adjust({ [k]: n })} />
  )
}
function Settings({ bar = false }: { bar?: boolean }) {
  const state = useClone(),
    t = useText(),
    s = current()
  return (
    <>
      <Check
        label={t.clAligned}
        v={s.aligned}
        set={(aligned) => editSlot({ aligned, anchor: undefined })}
      />
      <Choice
        label={t.clSample}
        compact={bar}
        items={scopes}
        value={s.scope}
        set={(scope) => editSlot({ scope })}
      />
      <Choice
        label={t.clNon}
        compact={bar}
        items={destinations}
        value={state.destination}
        set={setup}
      />
      {bar ? (
        <button
          aria-label={t.clShow}
          title={t.clShow}
          aria-pressed={state.overlay}
          onClick={() => change({ overlay: !state.overlay })}
        >
          {state.overlay ? <Eye size={16} /> : <EyeOff size={16} />}
        </button>
      ) : (
        <Check label={t.clShow} v={state.overlay} set={(overlay) => change({ overlay })} />
      )}
    </>
  )
}
function Fields({ bar = false }: { bar?: boolean }) {
  const t = useText(),
    state = useClone(),
    active = useLibrary((s) => s.active)
  return (
    <>
      <span className="cl-preset">
        <Presets />
      </span>
      <button title={t.libWindow} onClick={() => openLibrary()}>
        {t.libWindow}
      </button>
      <select
        className="cl-tip"
        aria-label={t.clTip}
        value=""
        onChange={(e) => {
          clearStyle()
          adjust(tipShape(e.target.value as (typeof tips)[number]))
        }}
      >
        <option value="" disabled>
          {active?.brush.name ?? t.clTip}
        </option>
        {tips.map((v) => (
          <option key={v} value={v}>
            {t[v]}
          </option>
        ))}
      </select>
      <Size k="size" label={t.clSize} />
      <Size k="hardness" label={t.clHardness} />
      <Choice
        label={t.clMode}
        items={modes}
        compact={bar}
        value={state.mode}
        set={(mode) => change({ mode })}
      />
      <Size k="opacity" label={t.clStrength} />
      <Size k="flow" label={t.clFlow} />
    </>
  )
}
function status(t: ReturnType<typeof useText>) {
  const slot = current(),
    src = sourceOf(slot)
  return src
    ? '#' +
        (clone().index + 1) +
        ' · ' +
        src.tab.doc.name +
        ' / ' +
        src.layer.name +
        ' · ' +
        t[slot.scope]
    : slot.source
      ? t.clUnavailable
      : t.clMissing
}
export function CloneOptions() {
  const t = useText()
  useWorkspace((s) => s.tabs)
  useClone()
  const source = status(t)
  return (
    <div className="options cl-bar">
      <button
        title={t.clPanel + ' · ' + source}
        aria-label={t.clPanel}
        onClick={() => showPanel('clPanel')}
      >
        <Stamp size={16} />{' '}
        <span title={source}>
          {sourceOf(current())
            ? '#' + (clone().index + 1) + ' · ' + sourceOf(current())?.layer.name
            : source}
        </span>
      </button>
      <div className="cl-scroll">
        <Fields bar />
        <Settings bar />
      </div>
      <button title={t.clToolReset} aria-label={t.clToolReset} onClick={reset}>
        <RotateCcw size={15} />
      </button>
      <button aria-label={t.clMore} title={t.clMore} onClick={() => showPanel('clPanel')}>
        <Ellipsis size={18} />
      </button>
    </div>
  )
}
export function SlotButton({ index, s }: { index: number; s: Slot }) {
  const ref = useRef<HTMLCanvasElement>(null),
    t = useText()
  const src = sourceOf(s),
    state = useClone(),
    doc = src?.tab.doc
  const [bad, warn] = useState(false)
  useEffect(() => {
    try {
      thumbnail(s, ref.current!)
      warn(false)
    } catch {
      warn(true)
    }
  }, [s, doc, state.transfer])
  const label = t.clSource + ' ' + (index + 1)
  return (
    <button
      aria-label={label}
      title={label + ' · ' + (src ? src.layer.name : s.source ? t.clUnavailable : t.clMissing)}
      aria-pressed={state.index === index}
      onClick={() => select(index)}
    >
      <canvas width={48} height={48} ref={ref} />
      {!s.source ? <Plus size={18} /> : !src || bad ? <TriangleAlert size={18} /> : null}
      <b>{index + 1}</b>
    </button>
  )
}
export function ClonePanel() {
  const t = useText(),
    state = useClone(),
    slot = current()
  useWorkspace((s) => s.tabs)
  const ref = slot.source
  const source = sourceOf(slot)
  function scale(k: 'sx' | 'sy', n: number) {
    const other = k === 'sx' ? 'sy' : 'sx'
    const ratio = n / slot[k]
    editSlot({
      [k]: n,
      ...(slot.linked ? { [other]: Math.min(1000, Math.max(1, ratio * slot[other])) } : {}),
    })
  }
  return (
    <section className="cl-panel">
      <div className="cl-slots">
        {state.slots.map((s, index) => (
          <SlotButton key={index} index={index} s={s} />
        ))}
      </div>
      <div className="cl-caption" title={status(t)}>
        {source ? status(t) : ref ? t.clUnavailable : t.clHint}
      </div>
      {source && ref && (
        <small>
          {t.clPoint} · {+ref.point.x.toFixed(2)}, {+ref.point.y.toFixed(2)}
        </small>
      )}
      <Settings />
      <small>{t.clExplain}</small>
      <Choice
        label={t.clChannel}
        items={transfers}
        value={state.transfer}
        set={(transfer) => change({ transfer, destination: 'clActive' })}
      />
      <small>{state.transfer === 'clImage' ? t.clTarget : t.clMaskTarget}</small>
      <Choice
        label={t.clInterpolation}
        items={interpolation}
        value={state.quality}
        set={(quality) => change({ quality })}
      />
      <details open>
        <summary>{t.clAdjust}</summary>
        <small>{t.clOffsetHelp}</small>
        <NumberControl
          label={t.clDX}
          min={-65536}
          max={65536}
          value={slot.dx}
          set={(dx) => editSlot({ dx })}
        />
        <NumberControl
          label={t.clDY}
          min={-65536}
          max={65536}
          value={slot.dy}
          set={(dy) => editSlot({ dy })}
        />
        <NumberControl
          label={t.clWidth + ' %'}
          min={1}
          max={1000}
          value={slot.sx}
          set={(x) => scale('sx', x)}
        />
        <NumberControl
          label={t.clHeight + ' %'}
          min={1}
          max={1000}
          value={slot.sy}
          set={(y) => scale('sy', y)}
        />
        <Check label={t.clLinked} v={slot.linked} set={(linked) => editSlot({ linked })} />
        <NumberControl
          slider
          label={t.clRotation}
          min={-180}
          max={180}
          value={slot.rotation}
          set={(rotation) => editSlot({ rotation })}
        />
        <div className="cl-row">
          {[0, 15, 30, 45, 90, 180].map((rotation) => (
            <button key={rotation} onClick={() => editSlot({ rotation })}>
              {rotation}°
            </button>
          ))}
        </div>
        <div className="cl-row">
          <button aria-pressed={slot.flipX} onClick={() => editSlot({ flipX: !slot.flipX })}>
            {t.clFlipX}
          </button>
          <button aria-pressed={slot.flipY} onClick={() => editSlot({ flipY: !slot.flipY })}>
            {t.clFlipY}
          </button>
          <button onClick={() => editSlot({ flipX: !slot.flipX, flipY: !slot.flipY })}>
            {t.clFlipBoth}
          </button>
          <button onClick={() => editSlot(transform())}>{t.clReset}</button>
        </div>
      </details>
      <details open>
        <summary>{t.clOverlay}</summary>
        <NumberControl
          slider
          label={t.clOpacity}
          min={0}
          max={100}
          value={state.opacity}
          set={(opacity) => change({ opacity })}
        />
        <Choice
          label={t.clOverlayMode}
          items={previews}
          value={state.previewMode}
          set={(previewMode) => change({ previewMode })}
        />
        {(
          [
            ['clipped', 'clClipped'],
            ['invert', 'clInvert'],
            ['cross', 'clCross'],
            ['outline', 'clOutline'],
            ['coords', 'clCoords'],
            ['delta', 'clDelta'],
          ] as const
        ).map(([k, label]) => (
          <Check key={k} label={t[label]} v={state[k]} set={(v) => change({ [k]: v })} />
        ))}
      </details>
      <details>
        <summary>{t.clBrush}</summary>
        <Fields />
        <Size k="spacing" label={t.clSpacing} />
        <Size k="smoothing" label={t.clSmooth} />
        <Size k="angle" label={t.clAngle} />
        <Size k="roundness" label={t.clRound} />
        <button onClick={() => panel('dynamics')}>{t.dynWindow}</button>
      </details>
      <label>
        {t.clCopy}
        <select value="" onChange={(e) => editSlot({ ...slot }, Number(e.target.value))}>
          <option disabled value="">
            —
          </option>
          {state.slots.map((_, i) => (
            <option value={i} key={i} disabled={i === state.index}>
              {t.clSource} {i + 1}
            </option>
          ))}
        </select>
      </label>
      <div className="cl-row">
        <button onClick={resetSlot}>{t.clResetSlot}</button>
        <button onClick={() => editSlot(empty())}>{t.clClear}</button>
        <button onClick={() => change({ slots: Array.from({ length: 5 }, empty) })}>
          {t.clClearAll}
        </button>
      </div>
    </section>
  )
}
