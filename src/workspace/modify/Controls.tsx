import { useState } from 'react'
import {
  ChevronUp,
  ChevronDown,
  RotateCcw,
  Trash2,
  Layers,
  Scan,
  Expand,
  Shrink,
  Blend,
  Sun,
} from 'lucide-react'
import { useText, type TextKey } from '../../i18n'
import { useModify, update } from '../../stores/modify'
import { change, edit, adjust, schedule } from '../../services/modify'
import {
  shapeOps,
  morphology,
  edges,
  cleanup,
  shapes,
  step,
  sides,
  methods,
  qualities,
  boundaries,
  offset,
  type Step,
  type Op,
} from '../../engines/modify/settings'
import { Choice, Flag } from '../color/Controls'
import { Slider } from '../color/Slider'
import { factor } from '../../engines/precision/math'
const groups = [
  ['moShapeOps', shapeOps],
  ['moMorph', morphology],
  ['moEdges', edges],
  ['moCleanMenu', cleanup],
] as const
const units = ['px', 'mm', 'cm', 'in', 'pt'] as const
export function Steps() {
  const t = useText(),
    { plan, index, tab } = useModify(),
    list = plan.steps,
    s = list[index]!,
    op = s.op
  const [unit, set] = useState<(typeof units)[number]>('px')
  const f = factor(unit, tab!.doc.resolution)
  const items = groups.map(([key, ops]) => (
    <optgroup key={key} label={t[key]}>
      {ops.map((k) => (
        <option key={k} value={k}>
          {t[k]}
        </option>
      ))}
    </optgroup>
  ))
  const move = (j: number, remove = false) => {
    const steps = list.slice()
    steps.splice(index, 1)
    if (!remove) steps.splice(j, 0, s)
    change({ steps }, Math.min(j, steps.length - 1))
  }
  const slider = (k: keyof Step, label: TextKey, max = 100, min = 0, by = 1) => (
    <Slider
      name={t[label]}
      value={s[k] as number}
      min={min}
      max={max}
      step={by}
      on={(v) => edit({ [k]: by === 1 ? Math.round(v) : v })}
    />
  )
  const flag = (k: keyof Step, label: TextKey) => (
    <Flag label={label} value={!!s[k]} on={(v) => edit({ [k]: v })} />
  )
  const radius = (k: 'r' | 'ry', label: TextKey, max = 2000) => (
    <Slider
      name={t[label] + ' (' + unit + ')'}
      value={s[k] * f}
      max={max * f}
      step={unit === 'px' && op !== 'moFeather' ? 1 : 0.01}
      on={(v) => edit({ [k]: Math.min(max, op === 'moFeather' ? v / f : Math.round(v / f)) })}
    />
  )
  const hasShape =
    shapeOps.some((k) => k === op) || (morphology.some((k) => k === op) && op !== 'moBand')
  const many = ['moDilate', 'moErode', 'moOpen', 'moClose', 'moSmooth'].includes(op)
  return (
    <>
      <div className="mo-list">
        {list.map((v, i) => {
          const Icon =
            v.op === 'moDilate' || v.op === 'moExpand'
              ? Expand
              : v.op === 'moContract' || v.op === 'moErode'
                ? Shrink
                : v.op === 'moOpen' || v.op === 'moClose'
                  ? Blend
                  : v.op === 'moFeather'
                    ? Sun
                    : v.op === 'moBorder'
                      ? Scan
                      : Layers
          return (
            <div key={i} className="mo-line">
              <input
                aria-label={t.moEnable + ' ' + (i + 1)}
                type="checkbox"
                checked={v.enabled}
                onChange={() =>
                  change(
                    { steps: list.map((n, j) => (i === j ? { ...n, enabled: !n.enabled } : n)) },
                    i,
                  )
                }
              />
              <button aria-pressed={index === i} onClick={() => update({ index: i })}>
                <small>{String(i + 1).padStart(2, '0')}</small>
                <Icon />
                {t[v.op]}
                <small>
                  {v.op === 'moShift'
                    ? offset(v).toFixed(1) + ' px'
                    : v.op === 'moContrast'
                      ? v.amount + '%'
                      : v.op === 'moThreshold'
                        ? v.threshold
                        : v.op === 'moIslands'
                          ? v.min + ' px²'
                          : v.op === 'moHoles'
                            ? v.all
                              ? '∞'
                              : v.max + ' px²'
                            : v.r + ' px'}
                </small>
              </button>
            </div>
          )
        })}
      </div>
      <div className="mo-line">
        <select
          aria-label={t.moAdd}
          value=""
          disabled={list.length >= 24}
          onChange={(e) => change({ steps: [...list, step(e.target.value as Op)] }, list.length)}
        >
          <option value="" disabled>
            ＋ {t.moAdd}
          </option>
          {items}
        </select>
        <button title={t.moUp} disabled={!index} onClick={() => move(index - 1)}>
          <ChevronUp />
        </button>
        <button
          title={t.moDown}
          disabled={index === list.length - 1}
          onClick={() => move(index + 1)}
        >
          <ChevronDown />
        </button>
        <button title={t.moReset} onClick={() => edit(step(op))}>
          <RotateCcw />
        </button>
        <button title={t.lpRemove} disabled={list.length === 1} onClick={() => move(index, true)}>
          <Trash2 />
        </button>
      </div>
      <hr />
      <label>
        {t.moSettings} · {index + 1}
        <select
          aria-label={t.moSettings}
          value={op}
          onChange={(e) => edit(step(e.target.value as Op))}
        >
          {items}
        </select>
      </label>
      {(hasShape || op === 'moFeather' || op === 'moBand') && (
        <>
          <label>
            {t.moUnit}
            <select value={unit} onChange={(e) => set(e.target.value as typeof unit)}>
              {units.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          {radius(
            'r',
            op === 'moBorder' ? 'moWidth' : op === 'moBand' ? 'moInside' : 'moRadius',
            op === 'moSmooth' ? 500 : 2000,
          )}
          {hasShape && (
            <Choice
              label="moShape"
              keys={shapes}
              value={s.shape}
              disabled={op === 'moSmooth' && s.corners}
              on={(shape) => edit({ shape })}
            />
          )}
          {((hasShape && s.shape === 'moEllipse') || op === 'moBand') &&
            radius('ry', op === 'moBand' ? 'moOutside' : 'moR2')}
        </>
      )}
      {many && slider('times', 'moIterations', 10, 1)}
      {op === 'moSmooth' && (
        <>
          {slider('amount', 'moStrength')}
          {flag('corners', 'moPreserve')}
        </>
      )}
      {(op === 'moBorder' || op === 'moGradient' || op === 'moFeather') && (
        <label>
          {op === 'moFeather' ? t.moDirection : t.moPosition}
          <select value={s.side} onChange={(e) => edit({ side: e.target.value as Step['side'] })}>
            {sides.map((k) => (
              <option key={k} value={k}>
                {op === 'moFeather' && k === 'moCenter' ? t.moBoth : t[k]}
              </option>
            ))}
          </select>
        </label>
      )}
      {op === 'moBorder' && (
        <>
          {slider('blur', 'moFeather', 2000, 0, 0.1)}
          {flag('internal', 'moInternal')}
          {flag('aa', 'moAA')}
        </>
      )}
      {op === 'moFeather' && (
        <Choice
          label="moMethod"
          keys={methods}
          value={s.method}
          on={(method) => edit({ method })}
        />
      )}
      {op === 'moShift' && (
        <>
          <Flag
            label="moRelative"
            value={s.relative}
            on={(relative) => edit({ relative, shift: 0 })}
          />
          {s.relative && slider('reference', 'moReference', 2000)}
          {slider('shift', 'moShift', s.relative ? 100 : 2000, s.relative ? -100 : -2000, 0.1)}
          <small>{offset(s).toFixed(2)} px</small>
        </>
      )}
      {op === 'moThreshold' && (
        <>
          {slider('threshold', 'moThreshold', 255)}
          {slider('transition', 'moTransition', 255)}
          {flag('invert', 'moInvert')}
        </>
      )}
      {op === 'moContrast' && slider('amount', 'moContrast')}
      {op === 'moIslands' && (
        <>
          {flag('largest', 'moLargest')}
          {!s.largest && (
            <>
              {slider('min', 'moMin', 1e6, 1)}
              {slider('minW', 'moMinW', 8192, 1)}
              {slider('minH', 'moMinH', 8192, 1)}
            </>
          )}
        </>
      )}
      {op === 'moHoles' && (
        <Flag label="moAll" value={s.all} on={(all) => edit({ all, protectHoles: !all })} />
      )}
      {['moHoles', 'moClose', 'moSmooth'].includes(op) && (
        <>
          <Flag
            label="moHold"
            value={s.protectHoles}
            on={(protectHoles) => edit({ protectHoles, all: false })}
          />
          {(s.protectHoles || (op === 'moHoles' && !s.all)) && slider('max', 'moMax', 1e6, 1)}
        </>
      )}
      {['moHoles', 'moIslands'].includes(op) && <Connectivity />}
    </>
  )
}
function Connectivity() {
  const t = useText(),
    p = useModify((v) => v.plan)
  return (
    <>
      <Slider
        name={t.moThreshold}
        max={255}
        min={1}
        value={p.cut}
        on={(cut) => change({ cut: Math.round(cut) })}
      />
      <Flag label="moEight" value={p.eight} on={(eight) => change({ eight })} />
    </>
  )
}
export function Options() {
  const t = useText(),
    { plan: p, seeds } = useModify()
  return (
    <>
      <Flag label="moSoft" value={p.soft} on={(soft) => change({ soft })} />
      <Flag label="moProtect" value={p.protect} on={(protect) => change({ protect })} />
      <Choice
        label="moBoundaryMode"
        keys={boundaries}
        value={p.boundary}
        disabled={p.protect}
        on={(boundary) => change({ boundary })}
      />
      <Choice
        label="moQuality"
        keys={qualities}
        value={p.quality}
        on={(quality) => change({ quality })}
      />
      <Connectivity />
      <hr />
      <Flag label="moThin" value={p.thin} on={(thin) => change({ thin })} />
      {p.thin && (
        <>
          <Slider
            name={t.moStrength}
            value={p.strength}
            on={(strength) => change({ strength: Math.round(strength) })}
          />
          <Slider
            name={t.moFeature}
            value={p.width}
            min={1}
            on={(width) => change({ width: Math.round(width) })}
          />
          <Flag label="moConnected" value={p.connected} on={(connected) => change({ connected })} />
        </>
      )}
      <Flag label="moSeeds" value={p.seeds} on={(seeds) => change({ seeds })} />
      <Flag label="moBackSeeds" value={p.background} on={(background) => change({ background })} />
      <small>{t.moSeedHint}</small>
      <button disabled={!seeds.length} onClick={() => schedule({ seeds: [] })}>
        {t.moClear} · {seeds.length}
      </button>
    </>
  )
}
export function MatteControls() {
  const t = useText(),
    { options: o, matte, tab } = useModify()
  return (
    <>
      <strong>{t[matte!]}</strong>
      <Slider
        name={t.moWidth + ' (px)'}
        value={o.width}
        min={1}
        on={(width) => adjust({ width: Math.round(width) })}
      />
      <Slider name={t.moStrength} value={o.strength} on={(strength) => adjust({ strength })} />
      <Slider
        name={t.moSample}
        value={o.sample}
        min={1}
        max={500}
        on={(sample) => adjust({ sample })}
      />
      <Slider
        name={t.moForeground}
        value={o.foreground}
        min={1}
        max={255}
        on={(foreground) => adjust({ foreground })}
      />
      <Slider
        name={t.moMinimum}
        value={o.minimum}
        min={1}
        max={255}
        on={(minimum) => adjust({ minimum })}
      />
      {matte === 'moDefringe' && (
        <Flag label="moAlpha" value={o.alpha} on={(alpha) => adjust({ alpha })} />
      )}
      <Flag label="moEdge" value={o.edge} on={(edge) => adjust({ edge })} />
      <Flag
        label="moSelection"
        value={o.onlySelection}
        disabled={!tab?.doc.marquee?.active?.count}
        on={(onlySelection) => adjust({ onlySelection })}
      />
      <hr />
      <strong>{t.moOutput}</strong>
      <Flag label="moHide" value={o.hide} on={(hide) => adjust({ hide })} />
      <small>{t.moMatteHint}</small>
    </>
  )
}
