import { useState } from 'react'
import { z } from 'zod'
import { useText, type TextKey } from '../../i18n'
import { downloadProject } from '../../services/files'
import { Numeric, Toggle } from '../clipboard/Controls'
export function Choice<T extends string>({
  label,
  value,
  items,
  names,
  set,
}: {
  label: string
  value: T
  items: readonly T[]
  names?: readonly string[]
  set: (v: T) => void
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => set(e.target.value as T)}>
        {items.map((k, i) => (
          <option key={k} value={k}>
            {names?.[i] ?? k}
          </option>
        ))}
      </select>
    </label>
  )
}
export function useFields<T extends object>(v: T, put: (p: Partial<T>) => void) {
  const t = useText()
  const field = (k: keyof T, label: TextKey | 'X' | 'Y', min = -1e8, max = 1e8, scale = 1) => {
    const text = label === 'X' || label === 'Y' ? label : t[label]
    const set = (x: unknown) => put({ [k]: x } as Partial<T>)
    const value = v[k],
      key = String(k)
    return typeof value === 'number' ? (
      <Numeric
        key={key}
        label={text}
        min={min}
        max={max}
        value={value * scale}
        set={(x) => set(x / scale)}
      />
    ) : typeof value === 'boolean' ? (
      <Toggle key={key} label={text} value={value} set={set} />
    ) : (
      <label key={key}>
        {text}
        <input
          type={/color|minor$/i.test(key) ? 'color' : 'text'}
          maxLength={128}
          value={String(value)}
          onChange={(e) => set(e.target.value)}
        />
      </label>
    )
  }
  return field
}
export function Presets<T>({
  id,
  built,
  v,
  set,
  schema,
}: {
  id: 'precLayout' | 'precGridPreset' | 'alSnapPreset'
  built: { name: string; value: T }[]
  v: T
  set: (p: T) => void
  schema: z.ZodType<T>
}) {
  const t = useText(),
    key = 'bara.' + id + '.1'
  const model = z.strictObject({
    name: z.string().trim().min(1).max(100),
    value: schema,
    favorite: z.boolean(),
  })
  type Item = { name: string; value: T; favorite: boolean }
  const [list, save] = useState<Item[]>(() => {
    try {
      return z
        .array(model)
        .max(100)
        .parse(JSON.parse(localStorage.getItem(key) ?? '[]')) as Item[]
    } catch {
      return []
    }
  })
  const [index, choose] = useState(-1),
    [error, fail] = useState(false)
  const write = (items: Item[]) => {
    try {
      if (items.length > 100) throw Error()
      localStorage.setItem(key, JSON.stringify(items))
      save(items)
      fail(false)
    } catch {
      fail(true)
    }
  }
  const entries = [...built.map((p) => ({ ...p, favorite: false })), ...list],
    picked = entries[index]
  const add = (item: Item) => {
    write([...list, item])
    choose(entries.length)
  }
  const store = (rename = false, copy = false) => {
    const name = prompt(t.presetTitle, (picked?.name ?? t.precCustom) + (copy ? ' 2' : ''))?.trim()
    if (!name) return
    try {
      const item = model.parse({
        name,
        value: (rename || copy) && picked ? picked.value : v,
        favorite: !!picked?.favorite,
      }) as Item
      if (rename) write(list.map((e) => (e === picked ? item : e)))
      else add(item)
    } catch {
      fail(true)
    }
  }
  const custom = index >= built.length && !!picked
  return (
    <>
      <label>
        {t[id]}
        <select
          value={index}
          onChange={(e) => {
            const i = +e.target.value
            choose(i)
            if (entries[i]) set(entries[i].value)
          }}
        >
          <option value={-1}>{t.precCustom}</option>
          {entries.map(({ name, favorite }, i) => (
            <option key={i} value={i}>
              {favorite ? '★ ' : ''}
              {name}
            </option>
          ))}
        </select>
      </label>
      <div className="so-tools">
        <button onClick={() => store()}>{t.savePreset}</button>
        <button
          onClick={() => {
            set(built[0]!.value)
            choose(0)
          }}
        >
          {t.smartResetOne}
        </button>
        <details>
          <summary>•••</summary>
          <div className="so-tools">
            <button disabled={!custom} onClick={() => store(true)}>
              {t.precRename}
            </button>
            <button onClick={() => store(false, true)}>{t.copyPreset}</button>
            <button
              disabled={!custom}
              onClick={() => {
                write(list.filter((e) => e !== picked))
                choose(-1)
              }}
            >
              {t.deletePreset}
            </button>
            <button
              disabled={!custom && !schema.safeParse(v).success}
              onClick={() =>
                custom
                  ? write(list.map((e) => (e === picked ? { ...e, favorite: !e.favorite } : e)))
                  : add({
                      name: picked?.name ?? t.precCustom,
                      value: v,
                      favorite: true,
                    })
              }
            >
              ★ {t.clipFavorite}
            </button>
            <button
              onClick={() => {
                if (!schema.safeParse(v).success) return fail(true)
                downloadProject(
                  new Blob(
                    [
                      JSON.stringify({
                        name: picked?.name ?? t.precCustom,
                        value: v,
                        favorite: false,
                      }),
                    ],
                    { type: 'application/json' },
                  ),
                  id + '.json',
                )
              }}
            >
              {t.precSave}
            </button>
            <label>
              {t.precImport}
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  try {
                    if (file.size > 32768) throw Error()
                    const item = model.parse(JSON.parse(await file.text())) as Item
                    add(item)
                    set(item.value)
                  } catch {
                    fail(true)
                  }
                }}
              />
            </label>
          </div>
        </details>
      </div>
      {error && <p role="alert">{t.precInvalid}</p>}
    </>
  )
}
