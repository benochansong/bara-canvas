import { useEffect, useRef, useState } from 'react'
import { WorkspacePicker } from '../layout/menus'
import { Check, Settings } from 'lucide-react'
import { status } from '../../services/lifecycle'
import { Wordmark } from '../../assets/brand/Wordmark'
import { Language } from '../../components/Language'
import { useText, type TextKey } from '../../i18n'
import { useWorkspace, current } from '../../stores/workspace'

export interface MenuItem {
  title?: string
  section?: 'automate' | 'exportGroup'
  key: TextKey
  run?: (gesture?: string) => void
  shortcut?: string
  disabled?: boolean
  checked?: boolean
  divider?: boolean
}
export type Menus = Partial<Record<TextKey, MenuItem[]>>
export function MenuBar({ menus, preferences }: { menus: Menus; preferences: () => void }) {
  const t = useText()
  const [section, enter] = useState<MenuItem['section']>()
  const [open, change] = useState<TextKey>()
  function setOpen(key?: TextKey) {
    change(key)
    enter(undefined)
  }
  const ref = useRef<HTMLElement>(null)
  const tab = useWorkspace(current)
  const doc = tab?.doc
  useEffect(() => {
    function outside(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(undefined)
    }
    function keys(e: KeyboardEvent) {
      if (e.key === 'Escape' || e.ctrlKey || e.metaKey) setOpen(undefined)
    }
    window.addEventListener('pointerdown', outside)
    window.addEventListener('keydown', keys)
    return () => {
      window.removeEventListener('pointerdown', outside)
      window.removeEventListener('keydown', keys)
    }
  }, [])
  return (
    <header className="titlebar">
      <Wordmark compact />
      <nav ref={ref}>
        {(Object.keys(menus) as TextKey[]).map((key) => (
          <div className="menu" key={key}>
            <button
              aria-expanded={open === key}
              onMouseEnter={() => open && setOpen(key)}
              onClick={() => setOpen(open === key ? undefined : key)}
            >
              {t[key]}
            </button>
            {key === open && (
              <div className="dropdown" role="menu">
                {section && (
                  <button role="menuitem" onClick={() => enter(undefined)}>
                    ‹ {t[key]} · {t[section]}
                  </button>
                )}
                {menus[key]!.flatMap((item, i, all) => {
                  if (section)
                    return item.section === section ||
                      (section === 'automate' && item.key === 'batchResize')
                      ? [item]
                      : []
                  if (!item.section) return [item]
                  const id = item.section
                  return i === all.findIndex((row) => row.section === id)
                    ? [{ key: id, title: t[id] + '  ›', run: () => enter(id) } as MenuItem]
                    : []
                }).map((item) => (
                  <button
                    role="menuitem"
                    key={item.key}
                    disabled={!item.run || item.disabled}
                    className={item.divider ? 'divider' : ''}
                    onClick={() => {
                      if (item.key !== 'automate' && item.key !== 'exportGroup') setOpen(undefined)
                      item.run?.()
                    }}
                  >
                    <span>{item.checked && <Check />}</span>
                    {item.title ?? t[item.key]}
                    <small>{item.run ? item.shortcut : t.planned}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </nav>
      {doc && (
        <div className="current-title">
          <span>{doc.name}</span>
          <small>{t[status(tab)]}</small>
        </div>
      )}
      <div className="spacer" />
      <WorkspacePicker />
      <Language />
      <button
        className="settings"
        title={t.preferences}
        aria-label={t.preferences}
        onClick={preferences}
      >
        <Settings />
      </button>
    </header>
  )
}
