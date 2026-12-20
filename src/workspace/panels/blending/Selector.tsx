import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Star } from 'lucide-react'
import { useText } from '../../../i18n'
import { Dialog } from '../../../components/Dialog'
import { blendRegistry, categories, type BlendMode } from '../../../core/layer/blend'
import { rememberMode, savePrefs, useBlendPrefs } from '../../../engines/blend/presets'
import { setBlending } from '../../../services/advanced'
import { useWorkspace, type Tab } from '../../../stores/workspace'
import { attempt } from '../layers/Effects'
import './blend.css'
export function clearBlend(session: string) {
  useWorkspace
    .getState()
    .patch(session, (t) => (t.blendDraft ? { ...t, blendDraft: undefined } : t))
}
export function chooseMode(tab: Tab, mode: BlendMode) {
  if (attempt(() => setBlending(tab, 'blendMode', (a) => ({ ...a, blendMode: mode }))))
    rememberMode(mode)
}
export function ModeList() {
  const t = useText()
  return categories.map((c) => (
    <optgroup label={t[c]} key={c}>
      {blendRegistry
        .filter((r) => r.category === c)
        .map((r) => (
          <option key={r.id} value={r.id} title={t[r.description]}>
            {t[r.name]}
          </option>
        ))}
    </optgroup>
  ))
}
function Picker({
  tab,
  targets,
  mode,
  close,
}: {
  tab: Tab
  targets: string
  mode: BlendMode | ''
  close: () => void
}) {
  const { favorites, recent, live, error } = useBlendPrefs(),
    t = useText()
  const [filter, setFilter] = useState<'allBlend' | 'blendFavorites' | 'recentBlend'>('allBlend')
  const [query, search] = useState(''),
    [hover, point] = useState<BlendMode | ''>(mode)
  const list = blendRegistry.filter(
    (r) =>
      (filter === 'allBlend' ||
        (filter === 'blendFavorites' ? favorites : recent).includes(r.id)) &&
      (t[r.name] + ' ' + r.id).toLowerCase().includes(query.toLowerCase().trim()),
  )
  if (filter === 'recentBlend') list.sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id))
  const index = list.findIndex((r) => r.id === hover)
  const active = list[Math.max(0, index)]
  const session = tab.session,
    id = active?.id
  const row = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    row.current?.scrollIntoView({ block: 'nearest' })
  }, [id])
  useEffect(() => {
    if (!id || !live || id === mode) {
      clearBlend(session)
      return
    }
    const raf = requestAnimationFrame(() =>
      useWorkspace.getState().patch(session, (v) => ({
        ...v,
        blendDraft: { ids: targets.split(','), patch: { blendMode: id } },
      })),
    )
    return () => cancelAnimationFrame(raf)
  }, [session, targets, mode, live, id])
  useEffect(() => () => clearBlend(session), [session])
  function apply(value: BlendMode) {
    clearBlend(session)
    chooseMode(tab, value)
    close()
  }
  return createPortal(
    <Dialog title={t.pickBlend} className="blend-picker" dismiss={close}>
      <div
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (
            e.key === 'Enter' &&
            e.target instanceof HTMLInputElement &&
            e.target.type === 'search' &&
            id
          ) {
            e.preventDefault()
            apply(id)
          }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            const next =
              list[
                (Math.max(0, index) + (e.key === 'ArrowUp' ? -1 : 1) + list.length) % list.length
              ]
            if (next) point(next.id)
          }
        }}
      >
        <input
          type="search"
          aria-label={t.searchBlend}
          placeholder={t.searchBlend}
          value={query}
          autoFocus
          onChange={(e) => search(e.target.value)}
        />
        <div className="blend-line">
          <select
            aria-label={t.pickBlend}
            value={filter}
            onChange={(e) => setFilter(e.target.value as typeof filter)}
          >
            {(['allBlend', 'blendFavorites', 'recentBlend'] as const).map((k) => (
              <option key={k} value={k}>
                {t[k]}
              </option>
            ))}
          </select>
          <label>
            <input
              type="checkbox"
              checked={live}
              onChange={(e) => savePrefs({ live: e.target.checked })}
            />
            {t.liveBlend}
          </label>
        </div>
        <div className="blend-list">
          {list.map((r, i) => (
            <div key={r.id}>
              {filter === 'allBlend' && list[i - 1]?.category !== r.category && (
                <h3>{t[r.category]}</h3>
              )}
              <div className="blend-item" data-point={id === r.id}>
                <button
                  type="button"
                  ref={r === active ? row : undefined}
                  aria-pressed={mode === r.id}
                  onPointerMove={() => point(r.id)}
                  onFocus={() => point(r.id)}
                  onClick={() => apply(r.id)}
                  title={t[r.description]}
                >
                  {mode === r.id ? '✓ ' : ''}
                  {t[r.name]}
                </button>
                <button
                  type="button"
                  aria-label={t.blendStar + ' · ' + t[r.name]}
                  aria-pressed={favorites.includes(r.id)}
                  onClick={() =>
                    savePrefs({
                      favorites: favorites.includes(r.id)
                        ? favorites.filter((k) => k !== r.id)
                        : favorites.concat(r.id),
                    })
                  }
                >
                  <Star fill={favorites.includes(r.id) ? 'currentColor' : 'none'} />
                </button>
              </div>
            </div>
          ))}
        </div>
        <p>{error ? t.blendStoreError : active ? t[active.description] : '—'}</p>
      </div>
    </Dialog>,
    document.body,
  )
}
export function BlendSelector({
  tab,
  mode,
  disabled,
  targets,
}: {
  tab: Tab
  mode: BlendMode | ''
  disabled: boolean
  targets: string[]
}) {
  const [open, set] = useState(false),
    t = useText()
  return (
    <>
      <select
        aria-label={t.blend}
        value={mode}
        disabled={disabled}
        title={disabled ? t.blendUnavailable : mode ? t[mode] : t.mixed}
        onPointerDown={(e) => {
          if (e.button === 0) {
            e.preventDefault()
            set(true)
          }
        }}
        onKeyDown={(e) => {
          if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
            e.preventDefault()
            set(true)
          }
        }}
        onChange={(e) => chooseMode(tab, e.target.value as BlendMode)}
      >
        {!mode && (
          <option disabled value="">
            {t.mixed}
          </option>
        )}
        <ModeList />
      </select>
      {open && (
        <Picker tab={tab} mode={mode} targets={targets.join(',')} close={() => set(false)} />
      )}
    </>
  )
}
