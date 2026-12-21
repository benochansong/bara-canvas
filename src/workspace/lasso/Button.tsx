import { useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Lasso, LassoSelect, Waypoints } from 'lucide-react'
import { useText } from '../../i18n'
import { useWorkspace } from '../../stores/workspace'
import { configure, lp, update, useLasso } from '../../stores/lasso'
import { requestEdit } from '../../engines/image/controller'
import { tools } from '../../engines/lasso/settings'
import type { MenuItem } from '../menus/MenuBar'
export function choose(type = lp().options.type) {
  requestEdit(() => {
    useWorkspace.getState().selectTool('lasso')
    configure({ type })
    update({ menu: undefined })
  })
}
export function lassoMenu(disabled: boolean): MenuItem[] {
  return [
    { key: 'lasso', shortcut: 'L', disabled, run: () => choose() },
    {
      key: 'lpCycle',
      shortcut: 'Shift+L',
      disabled,
      run: () => choose(tools[(tools.indexOf(lp().options.type) + 1) % tools.length]),
    },
  ]
}
function MagnetIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 5 4 9a7 7 0 0 0 11 9l3-4-3-2.5-3 4a3.1 3.1 0 0 1-5-4L10 7.5Z" />
      <path d="m5 8 3 2.4m5 4 3 2.3M13 4C17 1 23 6 20 11" strokeDasharray="1 3" />
    </svg>
  )
}
const icons = { lpMagnetic: MagnetIcon, lasso: Lasso, lpPolygon: Waypoints, lpHybrid: LassoSelect }
const hints = {
  lpMagnetic: 'mgHint',
  lasso: 'lpFreeHint',
  lpPolygon: 'lpPolyHint',
  lpHybrid: 'lpHybridHint',
} as const
export function LassoButton({ binding }: { binding?: string }) {
  const t = useText(),
    type = useLasso((s) => s.options.type),
    menu = useLasso((s) => s.menu),
    a = useWorkspace(),
    timer = useRef(0)
  const Icon = icons[type],
    tip = t[type] + ' · ' + (binding ?? 'L')
  function clear() {
    clearTimeout(timer.current)
  }
  function open(r: DOMRect) {
    update({ menu: { x: r.right + 4, y: Math.max(0, Math.min(innerHeight - 282, r.top)) } })
  }
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.lp-flyout')) update({ menu: undefined })
    }
    if (menu) window.addEventListener('pointerdown', close, true)
    return () => {
      clear()
      window.removeEventListener('pointerdown', close, true)
    }
  }, [menu])
  return (
    <>
      <button
        className="lp-button"
        title={tip}
        aria-label={t[type]}
        aria-pressed={a.tool === 'lasso' && !a.temporaryHand}
        disabled={!a.activeId}
        onPointerDown={(e) => {
          const b = e.currentTarget.getBoundingClientRect()
          if (!e.button) timer.current = window.setTimeout(() => open(b), 410)
        }}
        onPointerCancel={clear}
        onPointerUp={clear}
        onPointerLeave={clear}
        onContextMenu={(e) => {
          e.preventDefault()
          open(e.currentTarget.getBoundingClientRect())
        }}
        onClick={() => {
          if (!lp().menu) choose()
        }}
      >
        <Icon />
        <span className="tip">{tip}</span>
      </button>
      {menu &&
        createPortal(
          <div role="menu" className="sel-flyout lp-flyout" style={{ left: menu.x, top: menu.y }}>
            {tools.map((k) => {
              const Glyph = icons[k]
              return (
                <button
                  role="menuitemradio"
                  aria-checked={k === type}
                  key={k}
                  onClick={() => choose(k)}
                >
                  <Glyph />
                  <span>
                    {t[k]}
                    <small>{t[hints[k]]}</small>
                  </span>
                  <kbd>{k === type ? 'L' : '⇧ L'}</kbd>
                </button>
              )
            })}
          </div>,
          document.body,
        )}
    </>
  )
}
