import { filtering } from '../../engines/local/model'
import { useFilter } from '../../stores/local'
import { FillEntry } from '../patch/Panel'
import { useClone } from '../../stores/clone'
import { toggle } from '../../services/layerMask'
import { useEffect, useRef, useState } from 'react'
import { ScanLine } from 'lucide-react'
import { useDrawing } from '../../stores/drawing'
import { target, onMask } from '../../services/brush'
import { useBrush } from '../../stores/brush'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { useText } from '../../i18n'
import { requestEdit } from '../../engines/image/controller'
import { prefs } from '../../stores/selection'
import { cancel, run } from '../../services/selection'
import { coverage, inDocument } from '../../engines/clipboard/mask'
import type { Layer } from '../../core/layer/model'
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
export function MaskThumb({ tab, l }: { tab: Tab; l: Layer }) {
  useFilter((s) => s.profiles[s.last].output)
  const painting = useWorkspace(
    (s) =>
      filtering(s.tool) ||
      s.tool === 'brush' ||
      s.tool === 'stamp' ||
      s.tool === 'healing' ||
      s.tool === 'spotHealing',
  )
  useClone((s) => s.transfer)
  useDrawing()
  useBrush((s) => s.mask)
  const active = onMask(tab)
  const t = useText(),
    ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!l.pasteMask) return
    const read = coverage(inDocument(l, l.pasteMask)),
      g = ref.current!.getContext('2d')!,
      im = g.createImageData(36, 32)
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 36; x++) {
        const i = (y * 36 + x) * 4
        im.data[i] =
          im.data[i + 1] =
          im.data[i + 2] =
            read(((x + 0.5) * tab.doc.width) / 36, ((y + 0.5) * tab.doc.height) / 32) * 255
        im.data[i + 3] = 255
      }
    g.putImageData(im, 0, 0)
  }, [l, tab.doc.width, tab.doc.height])
  return (
    <canvas
      width={36}
      height={32}
      ref={ref}
      title={painting ? t.brMask : t.smMaskHint}
      aria-label={t.smMask}
      className={
        painting && active && tab.doc.activeLayerId === l.id ? 'sm-thumb br-target' : 'sm-thumb'
      }
      style={{
        position: 'static',
        width: 30,
        height: 24,
        border: l.pasteMask?.enabled === false ? '2px solid #ff637a' : '1px solid #9eb3c4',
        flexShrink: 0,
        opacity: l.pasteMask?.enabled === false ? 0.5 : 1,
      }}
      onClick={(e) => {
        if (l.id !== tab.doc.activeLayerId) {
          if (painting && !e.shiftKey) {
            e.stopPropagation()
            useWorkspace.getState().selectLayer(l.id)
            target({ ...tab, doc: { ...tab.doc, activeLayerId: l.id } }, true)
          }
          return
        }
        e.stopPropagation()
        if (e.shiftKey) run(() => toggle(tab))
        else if (painting) target(tab, true)
        else enter(tab, true)
      }}
    />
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
