import { useRef, useState } from 'react'
import { create } from 'zustand'
import { builtins, decode, encode, type Preset } from '../../engines/adjust/presets'
import type { AdjustmentLayer } from '../../engines/adjust/render'
import { useText } from '../../i18n'
import type { Tab } from '../../stores/workspace'
import { notice } from '../../services/lifecycle'
import { downloadProject } from '../../services/files'
import { editAdjustment } from '../../services/adjustments'
import { attempt, insert } from './session'

const storage = 'bara.adjustments.1'
const useLibrary = create<{ user: Preset[] }>(() => {
  try {
    return { user: decode(localStorage.getItem(storage) ?? '') }
  } catch {
    return { user: [] }
  }
})
export function Looks({ tab, layer }: { tab: Tab; layer?: AdjustmentLayer }) {
  const t = useText(),
    user = useLibrary((s) => s.user),
    file = useRef<HTMLInputElement>(null)
  const [index, choose] = useState(-1),
    [name, rename] = useState('')
  const list = [...builtins, ...user],
    selected = list[index],
    custom = index >= builtins.length
  function store(next: Preset[], i = next.length - 1) {
    try {
      localStorage.setItem(storage, encode(next))
      useLibrary.setState({ user: next })
      choose(i < 0 ? -1 : builtins.length + i)
      rename(next[i]?.name ?? '')
    } catch {
      notice(t.ajStorage)
    }
  }
  function apply(p: Preset) {
    const a = p.items[0]!
    if (layer && a.kind === layer.adjustment.kind && p.items.length === 1)
      attempt(() => editAdjustment(tab, layer, a, 'ajPreset'))
    else insert(tab, p.items, p.name, 'ajPreset')
  }
  async function load(f: File) {
    try {
      if (f.size > 1048576) throw Error()
      const imported = decode(await f.text())
      store([...useLibrary.getState().user, ...imported])
    } catch {
      notice(t.ajInvalid)
    }
  }
  return (
    <section>
      <div className="aj-row">
        <select
          aria-label={t.ajLooks}
          value={index}
          onChange={(e) => {
            const i = +e.target.value
            choose(i)
            rename(list[i]?.name ?? '')
          }}
        >
          <option value="-1">{t.ajLooks}</option>
          {[t.ajTone, t.ajColor, 'Cinematic', 'BARA Signature', t.ajUser].map((label, i) => (
            <optgroup label={label} key={label}>
              {list.slice(i === 4 ? 30 : i * 8, [8, 16, 24, 30, list.length][i]).map((p, j) => {
                const id = (i === 4 ? 30 : i * 8) + j
                return (
                  <option key={id} value={id}>
                    {p.name}
                    {p.items.length > 1 ? ' ×' + p.items.length : ''}
                  </option>
                )
              })}
            </optgroup>
          ))}
        </select>
        <button disabled={!selected} onClick={() => selected && apply(selected)}>
          {t.ajApply}
        </button>
      </div>
      <details>
        <summary>
          {t.ajUser} · {user.length}
        </summary>
        <input
          value={name}
          maxLength={80}
          placeholder={t.ajName}
          aria-label={t.ajName}
          onChange={(e) => rename(e.target.value)}
        />
        <div className="aj-grid">
          {layer && (
            <button
              disabled={!name.trim()}
              onClick={() => store([...user, { name: name.trim(), items: [layer.adjustment] }])}
            >
              {t.ajSave}
            </button>
          )}
          <button
            disabled={!custom || !selected || !name.trim()}
            onClick={() =>
              store(
                user.map((p) => (p === selected ? { ...p, name: name.trim() } : p)),
                index - 30,
              )
            }
          >
            {t.ajRename}
          </button>
          <button
            disabled={!selected}
            onClick={() =>
              selected &&
              store([...user, { ...selected, name: selected.name.slice(0, 75) + ' (2)' }])
            }
          >
            {t.ajDuplicate}
          </button>
          <button
            disabled={!selected || !custom}
            onClick={() =>
              store(
                user.filter((p) => p !== selected),
                -1,
              )
            }
          >
            {t.ajDelete}
          </button>
          <button onClick={() => file.current?.click()}>{t.ajImport}</button>
          <button
            disabled={!selected && !user.length}
            onClick={() =>
              attempt(() =>
                downloadProject(
                  new Blob([encode(selected ? [selected] : user)], { type: 'application/json' }),
                  selected ? 'BARA.badjust' : 'BARA.badjustpack',
                ),
              )
            }
          >
            {t.ajExport}
          </button>
          <button
            disabled={!user.length}
            onClick={() => {
              if (confirm(t.ajRestore)) store([])
            }}
          >
            {t.ajDefaults}
          </button>
        </div>
        <input
          type="file"
          hidden
          ref={file}
          accept=".badjust,.badjustpack"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void load(f)
            e.target.value = ''
          }}
        />
      </details>
    </section>
  )
}
