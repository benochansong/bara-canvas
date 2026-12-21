import { FillEntry } from '../patch/Panel'
import { useEffect, useState } from 'react'
import { ScanLine } from 'lucide-react'
import { type Tab } from '../../stores/workspace'
import { useText } from '../../i18n'
import { requestEdit } from '../../engines/image/controller'
import { prefs } from '../../stores/selection'
import { cancel, run } from '../../services/selection'
export function unavailable(t?: Tab) {
  return (
    !t ||
    !!t.pending ||
    !!prefs().draft ||
    !!prefs().transform ||
    !!prefs().working ||
    !t.doc.layers.some((l) => l.resourceId || (l.type === 'background' && l.color))
  )
}
export function enter(t: Tab, edit = false) {
  if (unavailable(t)) return
  requestEdit(() =>
    run(async () => {
      const { open } = await import('../../services/refine')
      if (prefs().panel) cancel()
      open(t, edit)
    }),
  )
}
export function Entry({ tab, text = false }: { tab: Tab; text?: boolean }) {
  const t = useText(),
    off = unavailable(tab)
  return (
    <button
      className="sm-entry"
      disabled={off}
      title={off ? t.smNone : t.smCommand + ' Ctrl+Alt+R'}
      aria-label={t.smCommand}
      onClick={() => enter(tab)}
    >
      <ScanLine />
      {text && t.smTitle}
    </button>
  )
}
export function Context({ tab }: { tab: Tab }) {
  const [pos, show] = useState<{ x: number; y: number }>()
  useEffect(() => {
    const menu = (e: MouseEvent) => {
      if (
        e.defaultPrevented ||
        !(e.target as Element).closest('.stage') ||
        !tab.doc.marquee?.active ||
        unavailable(tab)
      )
        return
      e.preventDefault()
      show({ x: Math.min(e.clientX, innerWidth - 230), y: Math.min(e.clientY, innerHeight - 104) })
    }
    const hide = () => show(undefined)
    document.addEventListener('contextmenu', menu)
    window.addEventListener('pointerdown', hide)
    window.addEventListener('keydown', hide)
    return () => {
      document.removeEventListener('contextmenu', menu)
      window.removeEventListener('pointerdown', hide)
      window.removeEventListener('keydown', hide)
    }
  }, [tab])
  return pos ? (
    <div
      className="dropdown"
      style={{ position: 'fixed', left: pos.x, top: pos.y, zIndex: 700 }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => show(undefined)}
    >
      <Entry tab={tab} text />
      <FillEntry />
    </div>
  ) : null
}
