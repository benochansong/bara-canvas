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
  hint?: TextKey
  section?:
    | 'ajNew'
    | 'smMask'
    | 'vxVector'
    | 'libGroup'
    | 'automate'
    | 'exportGroup'
    | 'effects'
    | 'rasterize'
    | 'layerLocks'
    | 'propertyTransfer'
    | 'designStates'
    | 'relations'
    | 'clipPreview'
    | 'cxStack'
    | 'cxGroup'
    | 'blendTools'
    | 'styleTools'
    | 'smartObjects'
    | 'pasteSpecial'
    | 'arrayMenu'
    | 'repeatMenu'
    | 'guideMenu'
    | 'gridMenu'
    | 'drShow'
    | 'measureMenu'
    | 'ptRestoration'
    | 'moMenu'
    | 'moCleanMenu'
    | 'moMatting'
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
  const trigger = () => ref.current?.querySelector<HTMLButtonElement>('button[aria-expanded=true]')
  function focusItem(last = false) {
    requestAnimationFrame(() => {
      const rows = ref.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]:enabled')
      if (rows?.length) rows[last ? rows.length - 1 : 0]?.focus()
    })
  }
  function keyboard(e: React.KeyboardEvent<HTMLElement>) {
    if (e.isDefaultPrevented() || e.nativeEvent.isComposing || e.ctrlKey || e.metaKey || e.altKey)
      return
    const button = (e.target as HTMLElement).closest('button')
    if (!button) return
    const keys = Object.keys(menus) as TextKey[]
    const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('.menu>button'))
    const i = buttons.indexOf(button)
    const items = Array.from(
      e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=menuitem]:enabled'),
    )
    const j = items.indexOf(button)
    const k = e.key
    if (k === 'Escape' && open) {
      if (section) {
        enter(undefined)
        focusItem()
      } else {
        trigger()?.focus()
        setOpen()
      }
    } else if (k === 'ArrowLeft' || k === 'ArrowRight') {
      if (section && k === 'ArrowLeft') {
        enter(undefined)
        focusItem()
      } else if (button.hasAttribute('data-section') && k === 'ArrowRight') button.click()
      else {
        const n =
          ((i >= 0 ? i : keys.indexOf(open!)) + (k === 'ArrowLeft' ? -1 : 1) + keys.length) %
          keys.length
        buttons[n]?.focus()
        if (open) {
          setOpen(keys[n])
          focusItem()
        }
      }
    } else if (['Home', 'End', 'ArrowDown', 'ArrowUp'].includes(k)) {
      if (i >= 0) {
        setOpen(keys[i])
        focusItem(k === 'ArrowUp' || k === 'End')
      } else if (j >= 0) {
        items[
          k === 'Home'
            ? 0
            : k === 'End'
              ? items.length - 1
              : (j + items.length + (k === 'ArrowDown' ? 1 : -1)) % items.length
        ]?.focus()
      }
    } else if ((k === 'Enter' || k === ' ') && !e.repeat) {
      button.click()
      if (i >= 0 && !open) focusItem()
    } else return
    e.stopPropagation()
    e.preventDefault()
  }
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
      <nav
        ref={ref}
        onKeyDown={keyboard}
        onBlur={(e) => {
          if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen()
        }}
      >
        {(Object.keys(menus) as TextKey[]).map((key) => (
          <div className="menu" key={key}>
            <button
              aria-haspopup="menu"
              aria-expanded={open === key}
              onMouseEnter={() => open && setOpen(key)}
              onClick={() => setOpen(open === key ? undefined : key)}
            >
              {t[key]}
            </button>
            {key === open && (
              <div className="dropdown" role="menu">
                {section && (
                  <button
                    role="menuitem"
                    onClick={() => {
                      enter(undefined)
                      focusItem()
                    }}
                  >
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
                    ? [
                        {
                          key: id,
                          title: t[id] + '  ›',
                          run: () => {
                            enter(id)
                            focusItem()
                          },
                        } as MenuItem,
                      ]
                    : []
                }).map((item) => (
                  <button
                    role="menuitem"
                    key={item.key}
                    data-section={
                      menus[key]!.some((m) => m.section === item.key) ? 'true' : undefined
                    }
                    disabled={!item.run || item.disabled}
                    title={
                      item.hint
                        ? t[item.hint]
                        : !item.run
                          ? t.unavailable
                          : item.disabled
                            ? doc
                              ? t.commandContext
                              : t.noDoc
                            : undefined
                    }
                    className={item.divider ? 'divider' : ''}
                    onClick={(e) => {
                      if (!menus[key]!.some((m) => m.section === item.key)) {
                        if (e.detail === 0) trigger()?.focus()
                        setOpen(undefined)
                      }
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
