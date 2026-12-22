import { useRef, useState } from 'react'
import {
  builtins,
  instantiate,
  decode,
  encode,
  snapshot,
  type Preset,
} from '../../engines/filters/presets'
import type { Filter } from '../../engines/filters/model'
import { notice } from '../../services/lifecycle'
import { downloadProject } from '../../services/files'
import { useText } from '../../i18n'
import { local, store } from './state'
export function Presets({
  filters,
  at,
  add,
}: {
  filters: Filter[]
  at: number
  add: (items: Filter[]) => void
}) {
  const t = useText(),
    input = useRef<HTMLInputElement>(null)
  const [user, set] = useState<Preset[]>(() => {
    try {
      return decode(String(local('presets')))
    } catch {
      return []
    }
  })
  const [id, pick] = useState(-1),
    [name, rename] = useState(''),
    list = [...builtins, ...user],
    selected = list[id],
    custom = id >= builtins.length
  function save(next: Preset[], index = next.length - 1) {
    try {
      if (!store('presets', encode(next))) return
      set(next)
      pick(index < 0 ? -1 : builtins.length + index)
      rename(next[index]?.name ?? '')
    } catch {
      notice(t.ajInvalid)
    }
  }
  const addUser = (items: Filter[]) => save([...user, snapshot(name, items)])
  return (
    <section>
      <h4>{t.ajLooks}</h4>
      <div className="sf-row">
        <select
          aria-label={t.ajLooks}
          value={id}
          onChange={(e) => {
            const i = +e.target.value
            pick(i)
            rename(list[i]?.name ?? '')
          }}
        >
          <option value="-1">{t.ajLooks}</option>
          {list.map((p, i) => (
            <option key={i} value={i}>
              {p.name}
              {p.items.length > 1 ? ' ×' + p.items.length : ''}
            </option>
          ))}
        </select>
        <button
          disabled={!selected}
          title={t.sfPreset}
          onClick={() => selected && add(instantiate(selected))}
        >
          {t.ajAdd}
        </button>
      </div>
      <details>
        <summary>
          {t.ajUser} · {user.length}
        </summary>
        <p>{t.sfSubject}</p>
        <input
          value={name}
          maxLength={80}
          aria-label={t.ajName}
          placeholder={t.ajName}
          onChange={(e) => rename(e.target.value)}
        />
        <div className="sf-grid">
          <button disabled={!name.trim() || !filters[at]} onClick={() => addUser([filters[at]!])}>
            {t.sfSaveOne}
          </button>
          <button disabled={!name.trim() || !filters.length} onClick={() => addUser(filters)}>
            {t.sfSaveAll}
          </button>
          <button
            disabled={!custom || !name.trim()}
            onClick={() =>
              save(
                user.map((p) => (p === selected ? { ...p, name } : p)),
                id - builtins.length,
              )
            }
          >
            {t.ajRename}
          </button>
          <button
            disabled={!selected}
            onClick={() =>
              selected &&
              save([...user, { ...selected, name: selected.name.slice(0, 76) + ' (2)' }])
            }
          >
            {t.ajDuplicate}
          </button>
          <button
            disabled={!custom}
            onClick={() =>
              save(
                user.filter((p) => p !== selected),
                -1,
              )
            }
          >
            {t.ajDelete}
          </button>
          <button onClick={() => input.current?.click()}>{t.ajImport}</button>
          <button
            disabled={!selected && !user.length}
            onClick={() =>
              downloadProject(
                new Blob([encode(selected ? [selected] : user)]),
                selected ? 'BARA.bfilter' : 'BARA.bfilterpack',
              )
            }
          >
            {t.ajExport}
          </button>
          <button
            disabled={!user.length}
            onClick={() => {
              if (confirm(t.ajRestore)) save([])
            }}
          >
            {t.ajDefaults}
          </button>
        </div>
        <input
          hidden
          type="file"
          ref={input}
          accept=".bfilter,.bfilterpack"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            try {
              if (file.size > 1048576) throw Error()
              save([...user, ...decode(await file.text())])
            } catch {
              notice(t.ajInvalid)
            }
          }}
        />
      </details>
    </section>
  )
}
