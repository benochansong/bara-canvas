import { useState } from 'react'
import { useText, type TextKey } from '../../i18n'
type Item<T> = { name: string; value: T }
export function Library<T>({
  prefix,
  values,
  custom,
  current,
  store,
  on,
  describe,
}: {
  prefix: string
  values: T[]
  custom: Item<T>[]
  current: T
  store: (list: Item<T>[]) => void
  on: (value: T) => void
  describe: (value: T) => string
}) {
  const t = useText()
  const [index, pick] = useState(0),
    [name, edit] = useState('')
  const j = index - values.length,
    item = custom[j],
    value = item?.value ?? values[index]!,
    valid = name.trim() && !custom.some((p) => p.name === name.trim())
  const save = (value: T) => {
    store([...custom, { name: name.trim(), value }])
    pick(custom.length + values.length)
    edit('')
  }
  return (
    <>
      <select size={9} value={index} onChange={(e) => pick(+e.target.value)}>
        {values.map((_, i) => (
          <option key={i} value={i}>
            {t[(prefix + i) as TextKey]}
          </option>
        ))}
        {custom.map((p, i) => (
          <option key={p.name} value={i + values.length}>
            {p.name}
          </option>
        ))}
      </select>
      <p>{describe(value)}</p>
      <label>
        {t.lpName}
        <input maxLength={80} value={name} onChange={(e) => edit(e.target.value)} />
      </label>
      <div className="sel-row">
        <button disabled={!valid || custom.length >= 64} onClick={() => save(current)}>
          {t.lpStore}
        </button>
        <button disabled={!valid || custom.length >= 64} onClick={() => save(value)}>
          {t.lpCopy}
        </button>
        <button
          disabled={!item || !valid}
          onClick={() => {
            store(custom.map((p, i) => (i === j ? { ...p, name: name.trim() } : p)))
            edit('')
          }}
        >
          {t.lpChange}
        </button>
        <button
          disabled={!item}
          onClick={() => store(custom.map((p, i) => (i === j ? { ...p, value: current } : p)))}
        >
          {t.cwReplace}
        </button>
        <button
          disabled={!item}
          onClick={() => {
            store(custom.filter((_, i) => i !== j))
            pick(0)
          }}
        >
          {t.lpRemove}
        </button>
      </div>
      <footer>
        <button onClick={() => on(values[0]!)}>{t.lpReset}</button>
        <button className="primary" onClick={() => on(value)}>
          {t.lpUse}
        </button>
      </footer>
    </>
  )
}
