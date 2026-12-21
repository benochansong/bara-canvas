import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Bandage, WandSparkles, Blend } from 'lucide-react'
import { useText } from '../../i18n'
import { useWorkspace } from '../../stores/workspace'
import { healingTool, type Tool } from '../../stores/healing'
import { requestEdit, selectEditorTool } from '../../engines/image/controller'
export function HealingButton({ binding }: { binding?: string }) {
  const t = useText(),
    tool = useWorkspace((s) => s.tool),
    active = healingTool(tool) || tool === 'patchTool'
  const [menu, open] = useState<{ top: number; left: number }>()
  const [last, remember] = useState<Tool | 'patchTool'>('healing')
  const selected = active ? tool : last
  const Icon = selected === 'healing' ? Bandage : selected === 'patchTool' ? Blend : WandSparkles
  function choose(k: Tool | 'patchTool') {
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
        title={t[selected] + ' · ' + (binding ?? 'J') + ' · Shift+J'}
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
            <button onClick={() => choose('healing')}>
              <Bandage />
              {t.healing}
            </button>
            <button onClick={() => choose('spotHealing')}>
              <WandSparkles />
              {t.spotHealing}
            </button>
            <button onClick={() => choose('patchTool')}>
              <Blend />
              {t.patchTool}
            </button>
          </div>,
          document.body,
        )}
    </>
  )
}
