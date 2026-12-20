import { useState, type PointerEvent } from 'react'
import { useText } from '../../../i18n'
import { gradientAt } from '../../../engines/styles/fills'
import { stops, type Gradient } from '../../../engines/styles/model'
import { gradients } from '../../../engines/styles/library'
import { useShelf } from './Shelf'
type Num = {
  label: string
  v: number
  set: (n: number) => void
  min?: number
  max?: number
  unit?: string
  step?: number
}
export function Num({ label, v, set, min = 0, max = 100, unit = '%', step = 1 }: Num) {
  const [text, edit] = useState<string>()
  function commit(n: number) {
    if (Number.isFinite(n)) set(Math.min(max, Math.max(min, n)))
  }
  function dial(e: PointerEvent) {
    const b = e.currentTarget.getBoundingClientRect()
    commit(
      (Math.round(
        (Math.atan2(b.top + b.height / 2 - e.clientY, e.clientX - b.left - b.width / 2) * 180) /
          Math.PI,
      ) +
        360) %
        360,
    )
  }
  return (
    <div className="st-num">
      <span>{label}</span>
      <div>
        {unit === '°' && max === 360 && (
          <span
            className="st-dial"
            title={label}
            style={{ transform: 'rotate(' + -v + 'deg)' }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              dial(e)
            }}
            onPointerMove={(e) => {
              if (e.buttons) dial(e)
            }}
          />
        )}
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={v}
          onChange={(e) => commit(e.target.valueAsNumber)}
        />
      </div>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        aria-label={label}
        value={text ?? +v.toFixed(2)}
        onChange={(e) => {
          edit(e.target.value)
          commit(e.target.valueAsNumber)
        }}
        onBlur={() => edit(undefined)}
        onKeyDown={(e) => {
          if (e.shiftKey && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
            e.preventDefault()
            edit(undefined)
            commit(v + step * (e.key === 'ArrowUp' ? 10 : -10))
          }
        }}
      />
      <small>{unit}</small>
    </div>
  )
}
export function Color({
  value,
  set,
  label,
}: {
  value: string
  set: (v: string) => void
  label?: string
}) {
  const t = useText(),
    [text, edit] = useState<string>()
  return (
    <div className="st-color">
      <span>{label ?? t.styleColor}</span>
      <input
        type="color"
        aria-label={label ?? t.styleColor}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
      <input
        aria-label="HEX"
        maxLength={7}
        value={text ?? value}
        onChange={(e) => {
          const s = e.target.value
          edit(s)
          if (/^#?[a-f0-9]{6}$/i.test(s)) set('#' + s.slice(-6))
        }}
        onBlur={() => edit(undefined)}
      />
      {[1, 3, 5].map((i, k) => (
        <input
          type="number"
          key={i}
          aria-label={'RGB'[k]}
          title={'RGB'[k]}
          min={0}
          max={255}
          value={parseInt(value.slice(i, i + 2), 16)}
          onChange={(e) => {
            const n = e.target.valueAsNumber
            if (Number.isInteger(n) && n >= 0 && n <= 255)
              set(value.slice(0, i) + n.toString(16).padStart(2, '0') + value.slice(i + 2))
          }}
        />
      ))}
    </div>
  )
}
export function GradientEdit({ g, set }: { g: Gradient; set: (g: Gradient) => void }) {
  const t = useText(),
    [alpha, switchBank] = useState(false),
    [selected, select] = useState(0)
  const shelf = useShelf(),
    [name, rename] = useState('')
  const key = alpha ? 'alpha' : 'colors',
    list = g[key],
    index = Math.min(selected, list.length - 1),
    stop = list[index]!
  function update(
    patch: Partial<Gradient['colors'][number] & Gradient['alpha'][number]>,
    i = index,
  ) {
    set({ ...g, [key]: list.map((p, j) => (i === j ? { ...p, ...patch } : p)) })
  }
  function add(at = 50) {
    if (list.length >= 64) return
    const rgb: [number, number, number] = [0, 0, 0],
      a = gradientAt(g)(at / 100, rgb)
    const entry = alpha
      ? { opacity: Math.round(a * 100) }
      : {
          color:
            '#' +
            rgb
              .map((x) =>
                Math.round(x * 255)
                  .toString(16)
                  .padStart(2, '0'),
              )
              .join(''),
        }
    select(list.length)
    set({ ...g, [key]: [...list, { ...entry, at, mid: 50 }] })
  }
  const sample = gradientAt(g)
  const colors = Array.from({ length: 51 }, (_, i) => {
    const c: [number, number, number] = [0, 0, 0],
      a = sample(i / 50, c)
    return 'rgba(' + c.map((v) => Math.round(v * 255)).join(',') + ',' + a + ')'
  })
  return (
    <fieldset className="st-gradient">
      <legend>{t.styleGrad}</legend>
      <select
        aria-label={t.styleGrad}
        value=""
        onChange={(e) => {
          const v = [...gradients, ...shelf.ramps][+e.target.value]
          if (v) set(structuredClone(v.value))
        }}
      >
        <option value="" disabled>
          {t.styleGrad}…
        </option>
        {[...gradients, ...shelf.ramps].map((p, i) => (
          <option key={i} value={i}>
            {p.name}
          </option>
        ))}
      </select>
      <div className="st-actions">
        {[false, true].map((a, i) => (
          <button
            key={i}
            aria-pressed={alpha === a}
            onClick={() => {
              switchBank(a)
              select(0)
            }}
          >
            {a ? t.styleAlpha : t.styleStops}
          </button>
        ))}
      </div>
      <div
        className="st-ramp"
        style={{ backgroundImage: 'linear-gradient(to right,' + colors.join(',') + ')' }}
        onDoubleClick={(e) => {
          const b = e.currentTarget.getBoundingClientRect()
          add(Math.round(((e.clientX - b.left) / b.width) * 100))
        }}
      >
        {list.map((s, i) => (
          <button
            key={i}
            aria-label={(alpha ? t.styleAlpha : t.styleStops) + ' ' + (i + 1)}
            style={{
              left: s.at + '%',
              background: 'color' in s ? s.color : 'rgba(255,255,255,' + s.opacity / 100 + ')',
            }}
            aria-pressed={i === index}
            onFocus={() => select(i)}
            onPointerDown={(e) => {
              select(i)
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                const b = e.currentTarget.parentElement!.getBoundingClientRect()
                update(
                  {
                    at: Math.max(
                      0,
                      Math.min(100, Math.round(((e.clientX - b.left) * 100) / b.width)),
                    ),
                  },
                  i,
                )
              }
            }}
          />
        ))}
      </div>
      <div className="st-actions">
        <button disabled={list.length >= 64} onClick={() => add()}>
          + {t.styleAdd}
        </button>
        <button
          disabled={list.length <= 2}
          onClick={() => set({ ...g, [key]: list.filter((_, j) => j !== index) })}
        >
          {t.styleRemove}
        </button>
        <button onClick={() => set(stops(['#000000', '#ffffff']))}>{t.styleReset}</button>
      </div>
      <Num label={t.stylePos} v={stop.at} set={(at) => update({ at })} />
      <Num label={t.styleMid} min={1} max={99} v={stop.mid} set={(mid) => update({ mid })} />
      {'color' in stop ? (
        <Color value={stop.color} set={(color) => update({ color })} />
      ) : (
        <Num label={t.opacity} v={stop.opacity} set={(opacity) => update({ opacity })} />
      )}
      <div className="st-actions">
        <input
          placeholder={t.styleName}
          maxLength={80}
          value={name}
          onChange={(e) => rename(e.target.value)}
        />
        <button
          disabled={!name.trim()}
          onClick={() => {
            shelf.write({ ramps: [...shelf.ramps, { name: name.trim(), value: g }] })
            rename('')
          }}
        >
          {t.styleNewGradient}
        </button>
      </div>
    </fieldset>
  )
}
