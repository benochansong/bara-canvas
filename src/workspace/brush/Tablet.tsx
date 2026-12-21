import { useState, useCallback, useRef, type PointerEvent } from 'react'
import { useWords, type Word } from '../../i18n/dynamics'
import {
  knots,
  lookup,
  presets,
  editPoint,
  calibrate,
  bound,
  type Pressure,
  type Curve,
} from '../../engines/brush/pressure'
import { fresh } from '../../engines/brush/profile'
import {
  useSignal,
  useProfiles,
  current,
  saveProfiles,
  append,
  importProfile,
  remove,
  pressureChange,
  updateProfile,
} from '../../stores/dynamics'
import { Pad } from './Pad'
export function Range({
  title,
  v,
  min = 0,
  max = 100,
  unit = '%',
  step = 1,
  set,
}: {
  title: string
  v: number
  min?: number
  max?: number
  step?: number
  unit?: string
  set: (n: number) => void
}) {
  return (
    <label className="dy-range">
      <span>{title}</span>
      <input
        aria-label={title}
        type="range"
        min={min}
        max={max}
        step={step}
        value={v}
        onChange={(e) => set(e.target.valueAsNumber)}
      />
      <output>
        {+v.toFixed(2)}
        {unit}
      </output>
    </label>
  )
}
export function Select<T extends Word>({
  title,
  values,
  v,
  set,
}: {
  title: string
  values: readonly T[]
  v: T
  set: (k: T) => void
}) {
  const t = useWords()
  return (
    <label className="dy-row">
      {title}
      <select aria-label={title} value={v} onChange={(e) => set(e.target.value as T)}>
        {values.map((k) => (
          <option key={k} value={k}>
            {t[k]}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Flag({ title, v, set }: { title: string; v: boolean; set: (b: boolean) => void }) {
  return (
    <label className="dy-flag">
      <input type="checkbox" checked={v} onChange={(e) => set(e.target.checked)} />
      {title}
    </label>
  )
}
function Graph({ p }: { p: Pressure }) {
  const t = useWords(),
    q = useSignal((s) => s.last),
    drag = useRef(-1)
  const f = lookup(p),
    a = p.curve === 'custom' ? p.points : knots(p.curve)
  function pos(e: PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    return {
      x: bound((((e.clientX - r.left) * 320) / r.width - 10) / 300),
      y: bound(1 - (((e.clientY - r.top) * 152) / r.height - 10) / 132),
    }
  }
  function edit(i: number, pt?: { x: number; y: number }) {
    pressureChange({ curve: 'custom', points: editPoint(a, i, pt) })
  }
  const x = q?.normalized ?? 0,
    y = q?.pressure ?? 0
  return (
    <>
      <div className="dy-row">
        <span>
          {t.output} {y.toFixed(3)}
        </span>
        <span>
          {t.input} {x.toFixed(3)}
        </span>
      </div>
      <svg
        className="dy-graph"
        aria-label={t.curve}
        viewBox="0 0 320 152"
        preserveAspectRatio="none"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          const i = Number((e.target as Element).getAttribute('data-knot') ?? -1)
          if (e.button === 2) {
            if (i >= 0) edit(i)
            return
          }
          if (e.button !== 0) return
          if (i < 0) {
            edit(-1, pos(e))
            return
          }
          drag.current = i
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (drag.current >= 0 && e.buttons === 1) edit(drag.current, pos(e))
        }}
        onLostPointerCapture={() => (drag.current = -1)}
        onPointerUp={() => (drag.current = -1)}
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <path
            key={i}
            stroke="#353c47"
            d={'M10 ' + (10 + 33 * i) + 'h300 M' + (10 + i * 75) + ' 10v132'}
          />
        ))}
        <path d="M10 142L310 10" stroke="#697487" strokeDasharray="3 3" />
        <polyline
          fill="none"
          stroke="#38d9a9"
          strokeWidth="2"
          points={Array.from({ length: 151 }, (_, i) =>
            [10 + 2 * i, 142 - f(i / 150) * 132].join(','),
          ).join(' ')}
        />
        <path
          stroke="#ffb84d"
          pointerEvents="none"
          d={'M' + (10 + 300 * x) + ' 142V' + (142 - 132 * y) + 'H10'}
        />
        {a.map((v, i) => (
          <circle
            key={i}
            data-knot={i}
            r="5"
            cx={10 + v.x * 300}
            cy={142 - v.y * 132}
            fill="#17191d"
            stroke="#32c5ff"
            strokeWidth="2"
          />
        ))}
        <circle r="3" pointerEvents="none" fill="#ffb84d" cx={10 + 300 * x} cy={142 - y * 132} />
      </svg>
      <small>{t.curveHelp}</small>
    </>
  )
}
export function CurveEditor() {
  const t = useWords(),
    p = current().pressure
  const choose = (curve: Curve) =>
    pressureChange({ curve, ...(curve === 'linear' ? { points: knots('linear') } : {}) })
  return (
    <>
      <div className="dy-row">
        <Flag title={t.pressure} v={p.enabled} set={(enabled) => pressureChange({ enabled })} />
        <button onClick={() => choose('linear')}>{t.reset}</button>
      </div>
      <fieldset disabled={!p.enabled}>
        <Select title={t.curve} v={p.curve} values={presets} set={choose} />
        <Graph p={p} />
        <Range
          title={t.low}
          v={p.low}
          max={+(p.high - 0.01).toFixed(2)}
          step={0.01}
          unit=""
          set={(low) => pressureChange({ low })}
        />
        <Range
          title={t.high}
          v={p.high}
          min={+(p.low + 0.01).toFixed(2)}
          max={1}
          step={0.01}
          unit=""
          set={(high) => pressureChange({ high })}
        />
        <Range
          title={t.sensitivity}
          v={p.sensitivity}
          min={25}
          max={400}
          set={(sensitivity) => pressureChange({ sensitivity })}
        />
        <Range title={t.noise} max={95} v={p.noise} set={(noise) => pressureChange({ noise })} />
      </fieldset>
    </>
  )
}
export function Calibration() {
  const t = useWords(),
    [stage, step] = useState(-1),
    [warn, error] = useState(false),
    [trial, test] = useState<Pressure>()
  const samples = useRef<number[][]>([])
  const collect = useCallback(
    (v: number) => {
      const row = samples.current[stage]
      if (row && row.length < 8192) row.push(v)
    },
    [stage],
  )
  function restart() {
    samples.current = [[], [], []]
    step(0)
    error(false)
    test(undefined)
  }
  if (stage < 0) return <button onClick={restart}>{t.calibrate}</button>
  function next() {
    if (stage === 3) {
      pressureChange({ low: trial!.low, high: trial!.high, enabled: true })
      step(-1)
      return
    }
    if (samples.current[stage]!.length < 12) {
      error(true)
      return
    }
    if (stage === 2) {
      const range = calibrate(samples.current)
      if (!range) {
        restart()
        error(true)
        return
      }
      test({ ...current().pressure, low: range.low, high: range.high, enabled: true })
    }
    error(false)
    step(stage + 1)
  }
  return (
    <div className="dy-cal">
      <strong>
        {stage + 1}/4 · {[t.light, t.normal, t.heavy, t.try][stage]}
      </strong>
      {trial && (
        <div>
          {trial.low} – {trial.high}
        </div>
      )}
      <Pad key={stage} live trial={trial} collect={collect} />
      {warn && <p>{t.retry}</p>}
      <div className="dy-row">
        <button onClick={() => step(-1)}>{t.cancel}</button>
        <button onClick={restart}>{t.reset}</button>
        <button onClick={next}>{trial ? t.apply : t.next}</button>
      </div>
    </div>
  )
}
export function Profiles() {
  const t = useWords(),
    { active, list, home } = useProfiles(),
    p = current()
  const [name, set] = useState(''),
    [bad, fail] = useState(false),
    file = useRef<HTMLInputElement>(null)
  function save() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ version: 1, profile: p }, null, 2)], { type: 'application/json' }),
    )
    const a = document.createElement('a')
    a.download = 'BARA-pressure.json'
    a.href = url
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }
  return (
    <>
      <label className="dy-row">
        {t.profile}
        <select value={active} onChange={(e) => saveProfiles({ active: +e.target.value })}>
          {list.map((v, i) => (
            <option key={i} value={i}>
              {home === i ? '★ ' : ''}
              {v.name}
            </option>
          ))}
        </select>
      </label>
      <details>
        <summary>
          {t.profile} · {t.more}
        </summary>
        <input
          value={name}
          maxLength={48}
          placeholder={p.name}
          aria-label={t.name}
          onChange={(e) => set(e.target.value)}
        />
        <div className="dy-buttons">
          <button
            disabled={list.length >= 32}
            onClick={() => append(fresh(name.trim() || 'Profile ' + (list.length + 1)))}
          >
            {t.new}
          </button>
          <button
            disabled={!name.trim()}
            onClick={() => {
              updateProfile({ name: name.trim() })
              set('')
            }}
          >
            {t.rename}
          </button>
          <button
            disabled={list.length >= 32}
            onClick={() => append({ ...p, name: (p.name + ' +').slice(0, 48) })}
          >
            {t.duplicate}
          </button>
          <button disabled={list.length === 1} onClick={remove}>
            {t.remove}
          </button>
          <button onClick={() => saveProfiles({ home: active })}>{t.home}</button>
          <button onClick={() => updateProfile(fresh(p.name))}>{t.reset}</button>
          <button onClick={() => file.current?.click()}>{t.import}</button>
          <button onClick={save}>{t.export}</button>
          <input
            hidden
            type="file"
            ref={file}
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f)
                try {
                  fail(f.size > 65536 || !importProfile(await f.text()))
                } catch {
                  fail(true)
                }
            }}
          />
        </div>
        {bad && <p role="alert">{t.failed}</p>}
      </details>
    </>
  )
}
