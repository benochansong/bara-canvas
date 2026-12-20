import { useState } from 'react'
import type { Size } from '../../core/types/geometry'
import { useText, type TextKey } from '../../i18n'
export function Num({
  name,
  label,
  id,
  value,
  on,
  disabled,
}: {
  name?: TextKey
  label?: string
  id?: string
  value: number
  on: (v: number) => void
  disabled?: boolean
}) {
  const t = useText(),
    [raw, set] = useState<string>()
  const title = name ? t[name] : label
  return (
    <label>
      {title}
      <input
        disabled={disabled}
        type="number"
        aria-label={id ?? title}
        step="any"
        value={raw ?? (Number.isFinite(value) ? +value.toFixed(5) : '')}
        onFocus={(e) => e.target.select()}
        onBlur={() => set(undefined)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            e.currentTarget.blur()
          }
        }}
        onChange={(e) => {
          set(e.target.value)
          if (Number.isFinite(e.target.valueAsNumber)) on(e.target.valueAsNumber)
        }}
      />
    </label>
  )
}
export function Choice<T extends string>({
  name,
  items,
  value,
  on,
  disabled,
}: {
  name: TextKey
  items: readonly T[]
  value: T
  on: (v: T) => void
  disabled?: boolean
}) {
  const t = useText()
  return (
    <label>
      {t[name]}
      <select
        aria-label={t[name]}
        value={value}
        disabled={disabled}
        onChange={(e) => on(e.target.value as T)}
      >
        {items.map((k) => (
          <option key={k} value={k}>
            {Object.hasOwn(t, k) ? t[k as TextKey] : k}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Toggle({
  name,
  value,
  on,
  disabled,
}: {
  name: TextKey
  value: boolean
  on: (v: boolean) => void
  disabled?: boolean
}) {
  const t = useText()
  return (
    <label>
      <input
        type="checkbox"
        disabled={disabled}
        checked={value}
        onChange={(e) => on(e.target.checked)}
      />
      {t[name]}
    </label>
  )
}
export function Dimensions({ value: s }: { value: Size }) {
  return (
    <span>
      {Math.round(s.width)} × {Math.round(s.height)} px
    </span>
  )
}
