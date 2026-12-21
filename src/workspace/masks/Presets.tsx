import { useState } from 'react'
import { z } from 'zod'
import { useText, type TextKey } from '../../i18n'
import type { Tab } from '../../stores/workspace'
import { appearance } from '../../services/maskEditor'
import { maskUI } from '../../services/maskSession'
import { layer } from '../../services/layerMask'
const key = 'bara.mask.presets.v1'
const custom = z
  .array(
    z.object({
      name: z.string().trim().min(1).max(64),
      density: z.number().min(0).max(1),
      feather: z.number().min(0).max(1000),
    }),
  )
  .max(80)
const defaults: [TextKey, number, number][] = [
  ['mxHard', 1, 0],
  ['mxSoft', 1, 4],
  ['mxUltra', 1, 32],
  ['mxPortrait', 0.92, 2],
  ['mxProduct', 1, 0.7],
  ['mxArchitecture', 1, 0.4],
  ['mxGame', 1, 1],
  ['mxBackground', 0.85, 20],
  ['mxSubtle', 0.35, 6],
  ['mxDream', 0.72, 55],
  ['mxDetail', 1, 0.25],
  ['mxWide', 1, 120],
]
function read(): z.infer<typeof custom> {
  try {
    return custom.parse(JSON.parse(localStorage.getItem(key) ?? '[]'))
  } catch {
    return []
  }
}
export function Presets({ tab }: { tab: Tab }) {
  const t = useText(),
    [list, set] = useState(read),
    [n, select] = useState(0),
    [name, edit] = useState('')
  const all = [
    ...defaults.map(([k, density, feather]) => ({ name: t[k], density, feather })),
    ...list,
  ]
  const current = all[n]!,
    j = n - defaults.length
  const valid = !!name.trim() && !all.some((p) => p.name === name.trim())
  function save(next: typeof list, index: number) {
    try {
      const data = custom.parse(next)
      localStorage.setItem(key, JSON.stringify(data))
      set(data)
      edit('')
      select(index)
    } catch {
      maskUI({ failure: 'mxBad' })
    }
  }
  const add = (p: typeof current, title = name.trim()) =>
    save([...list, { name: title, density: p.density, feather: p.feather }], all.length)
  return (
    <details>
      <summary>{t.mxPreset}</summary>
      <select aria-label={t.mxPreset} value={n} onChange={(e) => select(+e.target.value)}>
        {all.map((p, i) => (
          <option key={i} value={i}>
            {p.name} · {Math.round(p.density * 100)}% / {p.feather}px
          </option>
        ))}
      </select>
      <button onClick={() => appearance(tab, current)}>{t.mxApply}</button>
      <input
        aria-label={t.mxName}
        maxLength={64}
        placeholder={t.mxName}
        value={name}
        onChange={(e) => edit(e.target.value)}
      />
      <div className="lm-actions">
        <button
          disabled={!valid}
          onClick={() => {
            const p = layer(tab).pasteMask!
            add({ ...p, name })
          }}
        >
          {t.mxSave}
        </button>
        <button
          disabled={!valid || j < 0}
          onClick={() =>
            save(
              list.map((p, i) => (i === j ? { ...p, name: name.trim() } : p)),
              n,
            )
          }
        >
          {t.mxRename}
        </button>
        <button
          onClick={() => {
            let i = 2
            while (all.some((p) => p.name === current.name.slice(0, 58) + ' ' + i)) i++
            add(current, valid ? name.trim() : current.name.slice(0, 58) + ' ' + i)
          }}
        >
          {t.mxClone}
        </button>
        <button
          disabled={j < 0}
          onClick={() =>
            save(
              list.filter((_, i) => i !== j),
              0,
            )
          }
        >
          {t.mxDelete}
        </button>
      </div>
      <button
        onClick={() => {
          select(0)
          edit('')
          appearance(tab, all[0]!)
        }}
      >
        {t.mxDefaults}
      </button>
    </details>
  )
}
