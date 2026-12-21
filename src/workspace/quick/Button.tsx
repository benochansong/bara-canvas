import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { WandSparkles, Brush } from 'lucide-react'
import { useWorkspace } from '../../stores/workspace'
import { requestEdit } from '../../engines/image/controller'
import { useText } from '../../i18n'
import './quick.css'
const key = 'bara.lastW'
let selected: 'quick' | 'wand' = 'wand'
try {
  if (localStorage.getItem(key) === 'quick') selected = 'quick'
} catch {
  /* volatile */
}
export function selectGroup(type = selected) {
  selected = type
  try {
    localStorage.setItem(key, type)
  } catch {
    /* volatile */
  }
  requestEdit(() => useWorkspace.getState().selectTool(type))
}
export function cycleGroup() {
  selectGroup(selected === 'quick' ? 'wand' : 'quick')
}
export function GroupButton({ binding }: { binding?: string }) {
  const t = useText(),
    s = useWorkspace(),
    [menu, open] = useState<{ left: number; top: number }>()
  const type = s.tool === 'quick' || s.tool === 'wand' ? s.tool : selected
  useEffect(() => {
    if (!menu) return
    const close = () => open(undefined)
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', close)
    }
  }, [menu])
  const title = t[type] + ' · ' + (binding ?? 'W')
  return (
    <>
      <button
        className="cw-button"
        aria-label={t[type]}
        title={title}
        aria-pressed={s.tool === type && !s.temporaryHand}
        onClick={() => selectGroup(type)}
        onContextMenu={(e) => {
          e.preventDefault()
          const r = e.currentTarget.getBoundingClientRect()
          open({ left: r.right + 4, top: Math.max(0, Math.min(innerHeight - 100, r.top)) })
        }}
      >
        {type === 'wand' ? (
          <WandSparkles />
        ) : (
          <Brush style={{ outline: '1px dashed currentColor', borderRadius: '50%' }} />
        )}
        <span className="tip">{title}</span>
      </button>
      {menu &&
        createPortal(
          <div
            className="lp-flyout qs-flyout"
            style={{ position: 'fixed', ...menu }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {(['quick', 'wand'] as const).map((k) => (
              <button
                key={k}
                onClick={() => {
                  open(undefined)
                  selectGroup(k)
                }}
              >
                {k === 'wand' ? <WandSparkles /> : <Brush />}
                {t[k]}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}
