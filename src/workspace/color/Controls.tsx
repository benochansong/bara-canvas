import { useText, type TextKey } from '../../i18n'
import { useSelection, ui, views } from '../../stores/selection'
export function Choice<T extends TextKey>({
  label,
  value,
  keys,
  on,
  disabled,
}: {
  label: TextKey
  value: T
  keys: readonly T[]
  on: (key: T) => void
  disabled?: boolean
}) {
  const t = useText()
  return (
    <label>
      {t[label]}
      <select
        aria-label={t[label]}
        disabled={disabled}
        value={value}
        onChange={(e) => on(e.target.value as T)}
      >
        {keys.map((k) => (
          <option key={k} value={k}>
            {t[k]}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Flag({
  label,
  value,
  on,
  disabled,
}: {
  label: TextKey
  value: boolean
  on: (v: boolean) => void
  disabled?: boolean
}) {
  const t = useText()
  return (
    <label>
      <input type="checkbox" disabled={disabled} checked={value} onChange={() => on(!value)} />
      {t[label]}
    </label>
  )
}
export function Preview() {
  const v = useSelection((s) => s.view)
  return (
    <Choice
      label="selView"
      keys={views}
      value={v}
      on={(view) => ui({ view, quick: false, hidden: false })}
    />
  )
}
