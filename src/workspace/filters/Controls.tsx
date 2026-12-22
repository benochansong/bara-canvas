import { useState } from 'react'
import { descriptions, parameters, type Filter } from '../../engines/filters/model'
import { useText } from '../../i18n'
import { blendRegistry } from '../../core/layer/blend'
import { clamp } from '../../engines/adjust/curves'
import { label } from './state'
type NumberProps = {
  title: string
  value: number
  min: number
  max: number
  step?: number
  change: (v: number) => void
  finish?: () => void
}
export function Numeric({ title, value, min, max, step = 1, change, finish }: NumberProps) {
  const [raw, set] = useState<string>()
  const setValue = (n: number) => {
    if (Number.isFinite(n)) change(clamp(+(Math.round(n / step) * step).toFixed(3), min, max))
  }
  const done = () => {
    set(undefined)
    finish?.()
  }
  const keys = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      done()
      e.currentTarget.blur()
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      set(undefined)
      setValue(value + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1))
    }
  }
  return (
    <div className="sf-num">
      <span title={title}>{title}</span>
      <input
        type="range"
        aria-label={title}
        value={value}
        min={min}
        max={max}
        step={step}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerUp={done}
        onKeyDown={keys}
        onKeyUp={done}
        onBlur={done}
        onChange={(e) => setValue(e.target.valueAsNumber)}
      />
      <input
        type="number"
        aria-label={title}
        value={raw ?? +value.toFixed(3)}
        min={min}
        max={max}
        step={step}
        onKeyDown={keys}
        onBlur={done}
        onChange={(e) => {
          set(e.target.value)
          setValue(e.target.valueAsNumber)
        }}
      />
    </div>
  )
}
function Dial({
  angle,
  change,
  finish,
}: {
  angle: number
  change: (v: number) => void
  finish?: () => void
}) {
  function move(e: React.PointerEvent) {
    const b = e.currentTarget.getBoundingClientRect()
    change(
      Math.round(
        (Math.atan2(e.clientY - b.top - b.height / 2, e.clientX - b.left - b.width / 2) * 180) /
          Math.PI,
      ),
    )
  }
  return (
    <div
      className="sf-dial"
      title={label('angle')}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        move(e)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e)
      }}
      onPointerUp={finish}
    >
      <i style={{ transform: 'rotate(' + angle + 'deg)' }} />
    </div>
  )
}
export function Controls({
  filter: f,
  update,
  finish,
}: {
  filter: Filter
  update: (f: Filter, now?: boolean) => void
  finish?: () => void
}) {
  const t = useText(),
    v = f.parameters,
    kind = v.type
  const change = (name: string, value: unknown, now = false) =>
    update(
      { ...f, revision: f.revision + 1, parameters: parameters.parse({ ...v, [name]: value }) },
      now,
    )
  return (
    <section className="sf-controls">
      <h3>{t[`sf${kind}`]}</h3>
      <p>{t[`sfTip${kind}`]}</p>
      <div className="sf-row">
        <label>
          <input
            type="checkbox"
            checked={f.enabled}
            onChange={() => update({ ...f, enabled: !f.enabled }, true)}
          />
          {t.sfEnabled}
        </label>
        <select
          aria-label={t.sfBlend}
          value={f.blendMode}
          onChange={(e) => update({ ...f, blendMode: e.target.value as Filter['blendMode'] }, true)}
        >
          {blendRegistry.map((m) => (
            <option key={m.id} value={m.id}>
              {t[m.name]}
            </option>
          ))}
        </select>
      </div>
      <Numeric
        title={t.sfOpacity}
        min={0}
        max={100}
        value={f.opacity}
        change={(opacity) => update({ ...f, opacity })}
        finish={finish}
      />
      {descriptions[kind].map((field) => {
        const { name, min, max, step, options } = field,
          value = Reflect.get(v, name),
          title = label(name)
        if (
          (name === 'blades' && v.type === 'lensBlur' && v.shape !== 'polygon') ||
          (name === 'angle' && v.type === 'smartSharpen' && v.remove !== 'motionBlur') ||
          (name === 'shine' && v.type === 'oilPaint' && !v.lighting)
        )
          return null
        if (typeof value === 'boolean')
          return (
            <label key={name}>
              <input
                type="checkbox"
                checked={value}
                onChange={(e) => change(name, e.target.checked, true)}
              />
              {title}
            </label>
          )
        if (options)
          return (
            <label key={name}>
              {title}
              <select
                aria-label={title}
                value={value}
                onChange={(e) => change(name, e.target.value, true)}
              >
                {options.map((o) => (
                  <option key={o} value={o}>
                    {label(o)}
                  </option>
                ))}
              </select>
            </label>
          )
        if (typeof value === 'string')
          return (
            <label key={name}>
              {title}
              <input
                type="color"
                value={value}
                onChange={(e) => change(name, e.target.value, true)}
              />
            </label>
          )
        return (
          <div key={name}>
            {name === 'angle' && (
              <Dial angle={value} change={(a) => change(name, a)} finish={finish} />
            )}
            <Numeric
              title={title}
              min={min!}
              max={max!}
              step={step}
              value={value}
              change={(n) => change(name, n)}
              finish={finish}
            />
            {name === 'seed' && (
              <button
                onClick={() =>
                  change(name, crypto.getRandomValues(new Uint32Array(1))[0]! >>> 1, true)
                }
              >
                {t.sfRandom}
              </button>
            )}
          </div>
        )
      })}
    </section>
  )
}
