import type { Menus, MenuItem } from '../menus/MenuBar'
import type { TextKey } from '../../i18n'
import { ensure } from './model'
import { shortcuts, type Bindings } from './storage'
export type Definition = {
  id: string
  key: TextKey
  category: TextKey
  defaultKey: string
  run?: MenuItem['run']
  disabled?: boolean
}
export function chord(
  e: Pick<KeyboardEvent, 'key' | 'code' | 'shiftKey' | 'metaKey' | 'ctrlKey' | 'altKey'>,
) {
  if (
    e.shiftKey &&
    !e.altKey &&
    !e.metaKey &&
    !e.ctrlKey &&
    (e.code === 'Equal' || e.code === 'Minus')
  )
    return e.code === 'Equal' ? 'Shift++' : 'Shift+-'
  // Option+R may produce ® on macOS.
  if (e.code === 'KeyR' && e.altKey && (e.ctrlKey || e.metaKey))
    return e.shiftKey ? 'Ctrl+Alt+Shift+R' : 'Ctrl+Alt+R'
  const key =
    e.code === 'Semicolon'
      ? ';'
      : e.code === 'Quote'
        ? "'"
        : e.code === 'BracketLeft'
          ? '['
          : e.code === 'BracketRight'
            ? ']'
            : e.code === 'Space'
              ? 'Space'
              : e.key === '='
                ? '+'
                : e.key.length === 1
                  ? e.key.toUpperCase()
                  : e.key
  const prefix =
    (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') +
    (e.altKey ? 'Alt+' : '') +
    (e.shiftKey && key !== '+' ? 'Shift+' : '')
  return prefix + key
}
export function reserved(key: string) {
  return (
    !!key &&
    (!shortcuts.safeParse({ key }).success ||
      [
        'Ctrl+W',
        'Ctrl+T',
        'Ctrl+R',
        'Ctrl+L',
        'Ctrl+Y',
        'Ctrl+Shift+T',
        'Ctrl+Shift+W',
        'Alt+F4',
        'F5',
        'F11',
        'F12',
        'Ctrl+Alt+Delete',
        'Alt+Tab',
        'Space',
      ].includes(key))
  )
}
export const itemId = (item: MenuItem) => (item.key === 'mergeSelected' ? 'mergeDown' : item.key)
export function definitions(menus: Menus): Definition[] {
  const defs = new Map<string, Definition>()
  for (const [category, items] of Object.entries(menus))
    for (const item of items) {
      if (!item.run) continue
      const id = itemId(item)
      if (defs.has(id) && (!item.shortcut || item.disabled)) continue
      defs.set(id, {
        id,
        key: item.key,
        category: category as TextKey,
        defaultKey: item.shortcut ?? '',
        run: item.run,
        disabled: item.disabled,
      })
    }
  return [...defs.values()]
}
// A pre-vector workspace may already assign one of the new defaults.
function binding(id: string, keys: Bindings, fallback?: string) {
  if (keys[id] !== undefined) return keys[id]
  if (
    fallback &&
    ['pen', 'vxCycle', 'vxPick', 'vxDirect', 'vxSelect'].includes(id) &&
    Object.values(keys).includes(fallback)
  )
    return ''
  return fallback
}
export function keyFor(d: Definition, keys: Bindings) {
  return binding(d.id, keys, d.defaultKey) ?? ''
}
export function verifyKeys(keys: Bindings, defs: Definition[]) {
  const result = shortcuts.parse(keys)
  const used = new Set<string>()
  for (const id of Object.keys(result)) ensure(defs.some((d) => id === d.id))
  for (const d of defs) {
    const k = keyFor(d, result)
    if (!k) continue
    ensure((!reserved(k) || (d.id === 'againTransform' && k === 'Ctrl+Shift+T')) && !used.has(k))
    used.add(k)
  }
  return result
}
export function bindMenus(menus: Menus, keys: Bindings): Menus {
  return Object.fromEntries(
    Object.entries(menus).map(([k, items]) => [
      k,
      items.map((item) => ({ ...item, shortcut: binding(itemId(item), keys, item.shortcut) })),
    ]),
  )
}
