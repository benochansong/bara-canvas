import { openLibrary } from '../../stores/library'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Paintbrush, Pencil, Eraser, ScanLine, WandSparkles } from 'lucide-react'
import { useWorkspace } from '../../stores/workspace'
import { useText } from '../../i18n'
import { useDrawing, draw, switchTool } from '../../stores/drawing'
import { tools, type Tool } from '../../engines/brush/drawing'
import { requestEdit } from '../../engines/image/controller'
export const icons = {
  brush: Paintbrush,
  pencil: Pencil,
  eraser: Eraser,
  backgroundEraser: ScanLine,
  magicEraser: WandSparkles,
}
const members = (erase: boolean) => (erase ? tools.slice(2) : tools.slice(0, 2))
export function group(erase = false, cycle = false) {
  const last = erase ? draw().rubber : draw().pen,
    choices = members(erase)
  choose(cycle ? choices[(choices.indexOf(last) + 1) % choices.length]! : last)
}
function choose(k: Tool) {
  requestEdit(() => {
    switchTool(k)
    useWorkspace.getState().selectTool('brush')
  })
}
export function DrawingButton({ erase, binding }: { erase: boolean; binding?: string }) {
  const t = useText(),
    s = useDrawing(),
    type = erase ? s.rubber : s.pen
  const active = useWorkspace((w) => w.tool === 'brush' && !w.temporaryHand) && s.tool === type
  const [menu, open] = useState<{ top: number; left: number }>()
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
  const Icon = icons[type]
  const show = (el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    open({ left: r.right + 4, top: Math.min(innerHeight - 145, r.top) })
  }
  return (
    <>
      <button
        className="dr-button"
        aria-label={t[type]}
        aria-pressed={active}
        title={
          t[type] + ' · ' + (binding ?? (erase ? 'E' : 'B')) + ' · Shift+' + (erase ? 'E' : 'B')
        }
        onClick={(e) => (active ? show(e.currentTarget) : choose(type))}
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
            {members(erase).map((k) => {
              const I = icons[k]
              return (
                <button
                  key={k}
                  onClick={() => {
                    open(undefined)
                    choose(k)
                  }}
                >
                  <I />
                  {t[k]}
                </button>
              )
            })}
            {!erase && (
              <button
                onClick={() => {
                  open(undefined)
                  openLibrary()
                }}
              >
                {t.libWindow}
              </button>
            )}
          </div>,
          document.body,
        )}
    </>
  )
}
