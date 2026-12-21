import { useState, useRef } from 'react'
import { Star } from 'lucide-react'
import { useText, type TextKey } from '../../i18n'
import { useModify, update } from '../../stores/modify'
import { schedule, store } from '../../services/modify'
import { preset, type Plan } from '../../engines/modify/settings'
import { presets } from '../../engines/modify/presets'
export function Library() {
  const t = useText(),
    { plan, custom, tab } = useModify(),
    [index, pick] = useState(0),
    [name, rename] = useState(''),
    [bad, error] = useState(false)
  const j = index - presets.length,
    item = custom[j],
    value = item?.value ?? presets[index]!,
    last = tab!.doc.marquee?.modification?.plan
  const file = useRef<HTMLInputElement>(null)
  const valid = !!name.trim() && !custom.some((n) => n.name === name.trim())
  function applyPreset(value: Plan) {
    schedule({ plan: value, index: 0, panel: 'moSteps' })
  }
  function save(value: Plan, label = name.trim(), favorite = false) {
    if (!label || custom.some((n) => n.name === label) || custom.length >= 64) {
      error(true)
      return
    }
    store([...custom, { name: label, value, favorite }])
    pick(presets.length + custom.length)
    rename('')
    error(false)
  }
  const label = (i: number) => t[('moPreset' + i) as TextKey]
  function download() {
    const blob = new Blob(
      [
        JSON.stringify({
          version: 1,
          preset: item ?? { name: label(index), value, favorite: false },
        }),
      ],
      { type: 'application/json' },
    )
    const a = document.createElement('a')
    a.download = 'BARA-Selection.json'
    a.href = URL.createObjectURL(blob)
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <>
      <select
        size={9}
        value={index}
        aria-label={t.crPreset}
        onChange={(e) => pick(+e.target.value)}
      >
        {presets.map((_, i) => (
          <option key={i} value={i}>
            {String(i + 1).padStart(2, '0')} · {label(i)}
          </option>
        ))}
        {custom.map((v, i) => (
          <option key={v.name} value={i + presets.length}>
            {v.favorite ? '★ ' : ''}
            {v.name}
          </option>
        ))}
      </select>
      <small>
        {value.steps
          .filter((s) => s.enabled)
          .map((s) => t[s.op])
          .join(' → ')}
      </small>
      <div className="mo-line">
        <button className="primary" onClick={() => applyPreset(value)}>
          {t.lpUse}
        </button>
        <button disabled={!last} onClick={() => last && applyPreset(last)}>
          {t.moLast}
        </button>
      </div>
      <label>
        {t.lpName}
        <input value={name} maxLength={80} onChange={(e) => rename(e.target.value)} />
      </label>
      <div className="mo-line">
        <button disabled={!valid || custom.length >= 64} onClick={() => save(plan)}>
          {t.crSave}
        </button>
        <button disabled={!valid || custom.length >= 64} onClick={() => save(value)}>
          {t.lpCopy}
        </button>
        <button
          disabled={!item || !valid}
          onClick={() => {
            store(custom.map((v, i) => (i === j ? { ...v, name: name.trim() } : v)))
            rename('')
          }}
        >
          {t.lpChange}
        </button>
      </div>
      <div className="mo-line">
        <button
          title={t.moFavorite}
          aria-pressed={!!item?.favorite}
          disabled={!item}
          onClick={() =>
            store(custom.map((v, i) => (i === j ? { ...v, favorite: !v.favorite } : v)))
          }
        >
          <Star />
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
        <button onClick={() => file.current?.click()}>{t.moImport}</button>
        <button onClick={download}>{t.moExport}</button>
        <input
          ref={file}
          hidden
          type="file"
          accept=".json"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try {
              if (f.size > 65536) throw Error()
              const data = JSON.parse(await f.text())
              if (data.version !== 1) throw Error()
              const v = preset.parse(data.preset)
              save(v.value, name.trim() || v.name, v.favorite)
            } catch {
              error(true)
            }
          }}
        />
      </div>
      {bad && <small>{t.moBad}</small>}
      <button onClick={() => update({ panel: 'moSteps' })}>{t.moSteps}</button>
    </>
  )
}
