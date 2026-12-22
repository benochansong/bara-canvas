import { useRef, useState } from 'react'
import { clamp } from '../../engines/adjust/curves'
import { useText, type TextKey } from '../../i18n'
import { cancel, patch, useAdjust, type Picker } from './session'

export function Choices<K extends TextKey>({
  label,
  items,
  value,
  on,
}: {
  label: TextKey
  items: readonly K[]
  value: K
  on: (v: K) => void
}) {
  const t = useText()
  return (
    <select
      aria-label={t[label]}
      title={t[label]}
      value={value}
      onChange={(e) => on(e.target.value as K)}
    >
      {items.map((v) => (
        <option key={v} value={v}>
          {t[v]}
        </option>
      ))}
    </select>
  )
}
export type NumberField = {
  label: string
  v: number
  min: number
  max: number
  step?: number
  change: (v: number) => void
  finish: () => void
}
export function Slider({ label, v, min, max, step = 1, change, finish }: NumberField) {
  const [raw, set] = useState<string>()
  const active = useRef(false)
  const update = (n: number) => {
    if (Number.isFinite(n)) change(clamp(+(Math.round(n / step) * step).toFixed(4), min, max))
  }
  const commit = () => {
    active.current = false
    set(undefined)
    finish()
  }
  const abort = () => {
    active.current = false
    set(undefined)
    cancel()
  }
  const keys = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      abort()
      e.currentTarget.blur()
    }
    if (e.key === 'Enter') {
      commit()
      e.currentTarget.blur()
    }
    if (['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].includes(e.key)) {
      if (e.currentTarget.type === 'number' && ['ArrowRight', 'ArrowLeft'].includes(e.key)) return
      e.preventDefault()
      set(undefined)
      update(
        v + step * (e.shiftKey ? 10 : 1) * (['ArrowUp', 'ArrowRight'].includes(e.key) ? 1 : -1),
      )
    }
  }
  return (
    <div className="aj-slider">
      <span title={label}>{label}</span>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={v}
        onPointerDown={(e) => {
          active.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onChange={(e) => update(+e.target.value)}
        onPointerUp={commit}
        onPointerCancel={abort}
        onLostPointerCapture={() => {
          if (active.current) commit()
        }}
        onBlur={commit}
        onKeyDown={keys}
        onKeyUp={commit}
      />
      <input
        type="number"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={raw ?? +v.toFixed(4)}
        onChange={(e) => {
          set(e.target.value)
          if (e.target.value !== '') update(e.target.valueAsNumber)
        }}
        onKeyDown={keys}
        onBlur={commit}
      />
    </div>
  )
}
export function Pickers({ list }: { list: Picker[] }) {
  const s = useAdjust(),
    t = useText()
  return (
    <div className="aj-grid">
      {list.map((p) => (
        <button
          key={p}
          aria-pressed={s.pick === p}
          onClick={() => patch({ pick: s.pick === p ? undefined : p })}
        >
          {
            t[
              p === 'black'
                ? 'ajSampleBlack'
                : p === 'gray'
                  ? 'ajSampleGray'
                  : p === 'white'
                    ? 'ajSampleWhite'
                    : p
            ]
          }
        </button>
      ))}
      <select
        aria-label={t.ajSampleSize}
        value={s.sampleSize}
        onChange={(e) => patch({ sampleSize: +e.target.value })}
      >
        {[1, 3, 5, 11, 31].map((n) => (
          <option key={n} value={n}>
            {n} × {n}
          </option>
        ))}
      </select>
    </div>
  )
}
export const rgbKeys = ['ajRed', 'ajGreen', 'ajBlue'] as const
export const family = ['ajRed', 'ajYellow', 'ajGreen', 'ajCyan', 'ajBlue', 'ajMagenta'] as const
export function Channel({ keys }: { keys: readonly TextKey[] }) {
  const c = useAdjust((s) => s.channel)
  return (
    <Choices
      label="ajChannel"
      items={keys}
      value={keys[c] ?? keys[0]!}
      on={(v) => patch({ channel: keys.indexOf(v), pick: undefined })}
    />
  )
}
