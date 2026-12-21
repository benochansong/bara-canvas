import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Bandage, WandSparkles, Blend, SunMedium, Moon, Droplets } from 'lucide-react'
import { useText } from '../../i18n'
import { useWorkspace } from '../../stores/workspace'
import { healingTool } from '../../stores/healing'
import { isRetouch, tools } from '../../engines/retouch/model'
import { useRetouch } from '../../stores/retouch'
const healing = ['healing', 'spotHealing', 'patchTool'] as const
const icons = {
  healing: Bandage,
  spotHealing: WandSparkles,
  patchTool: Blend,
  rtDodge: SunMedium,
  rtBurn: Moon,
  rtSponge: Droplets,
}
type Key = keyof typeof icons
import { requestEdit, selectEditorTool } from '../../engines/image/controller'
export function HealingButton({
  binding,
  retouch = false,
}: {
  binding?: string
  retouch?: boolean
}) {
  const t = useText(),
    tool = useWorkspace((s) => s.tool),
    lastRT = useRetouch((s) => s.last),
    active = retouch ? isRetouch(tool) : healingTool(tool) || tool === 'patchTool'
  const [menu, open] = useState<{ top: number; left: number }>()
  const [last, remember] = useState<Key>('healing')
  const selected = active ? (tool as Key) : retouch ? lastRT : last
  const Icon = icons[selected]
  function choose(k: Key) {
    remember(k)
    open(undefined)
    requestEdit(() => selectEditorTool(k))
  }
  useEffect(() => {
    if (!menu) return
    const hide = () => open(undefined)
    window.addEventListener('pointerdown', hide)
    window.addEventListener('keydown', hide)
    return () => {
      window.removeEventListener('pointerdown', hide)
      window.removeEventListener('keydown', hide)
    }
  }, [menu])
  function show(el: HTMLElement) {
    const r = el.getBoundingClientRect()
    open({ left: r.right + 4, top: Math.min(innerHeight - 144, r.top) })
  }
  return (
    <>
      <button
        className="dr-button"
        aria-pressed={active}
        title={
          t[selected] +
          ' · ' +
          (binding ?? (retouch ? 'O' : 'J')) +
          (retouch ? ' · Shift+O' : ' · Shift+J')
        }
        aria-label={t[selected]}
        onClick={(e) => (active ? show(e.currentTarget) : choose(selected))}
        onContextMenu={(e) => {
          e.preventDefault()
          show(e.currentTarget)
        }}
      >
        <Icon />
      </button>
      {menu &&
        createPortal(
          <div
            className="lp-flyout dr-flyout"
            style={{ position: 'fixed', ...menu }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {(retouch ? tools : healing).map((k) => {
              const Glyph = icons[k]
              return (
                <button key={k} onClick={() => choose(k)}>
                  <Glyph />
                  {t[k]}
                </button>
              )
            })}
          </div>,
          document.body,
        )}
    </>
  )
}
