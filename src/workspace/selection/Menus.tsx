import { openLibrary } from '../../stores/library'
import { maskCommand } from '../../services/layerMask'
import { LayerTree } from '../../core/layer/tree'
import { enter, unavailable } from '../refine/Entry'
import { useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { SquareDashed, CircleDashed, SeparatorHorizontal, SeparatorVertical } from 'lucide-react'
import { useText } from '../../i18n'
import { useWorkspace, type Tab } from '../../stores/workspace'
import {
  beginTransform,
  prefs,
  setTool,
  ui,
  useSelection,
  type Panel,
} from '../../stores/selection'
import { active, base, command, run, soften, cancel } from '../../services/selection'
import { paintSelection, transparency } from '../../services/selectedPixels'
import { shapes, type Shape } from '../../engines/selection/shapes'
import { requestEdit } from '../../engines/image/controller'
import type { MenuItem } from '../menus/MenuBar'
const icons = {
  selRect: SquareDashed,
  selEllipse: CircleDashed,
  selRow: SeparatorHorizontal,
  selColumn: SeparatorVertical,
}
export function choose(shape: Shape = prefs().tool.shape) {
  requestEdit(() => {
    useWorkspace.getState().selectTool('marquee')
    setTool({ shape })
    ui({ menu: undefined })
  })
}
export function MarqueeButton({ binding }: { binding?: string }) {
  const t = useText(),
    a = useWorkspace(),
    shape = useSelection((s) => s.tool.shape),
    menu = useSelection((s) => s.menu)
  const timer = useRef(0),
    Icon = icons[shape]
  const clear = () => clearTimeout(timer.current)
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.sel-flyout')) ui({ menu: undefined })
    }
    if (menu) window.addEventListener('pointerdown', close, true)
    return () => {
      clear()
      window.removeEventListener('pointerdown', close, true)
    }
  }, [menu])
  function open(b: DOMRect) {
    ui({ menu: { x: b.right + 3, y: Math.max(2, Math.min(innerHeight - 230, b.top)) } })
  }
  const tip = t[shape] + ' · ' + (binding ?? 'M')
  return (
    <>
      <button
        aria-label={t[shape]}
        title={tip}
        aria-pressed={a.tool === 'marquee' && !a.temporaryHand}
        disabled={!a.activeId}
        className="sel-group"
        onPointerDown={(e) => {
          if (e.button === 0) {
            const b = e.currentTarget.getBoundingClientRect()
            timer.current = window.setTimeout(() => open(b), 410)
          }
        }}
        onPointerLeave={clear}
        onPointerUp={clear}
        onPointerCancel={clear}
        onContextMenu={(e) => {
          e.preventDefault()
          open(e.currentTarget.getBoundingClientRect())
        }}
        onClick={() => {
          if (!prefs().menu) choose()
        }}
      >
        <Icon />
        <span className="tip">{tip}</span>
      </button>
      {menu &&
        createPortal(
          <div className="sel-flyout" role="menu" style={{ left: menu.x, top: menu.y }}>
            {shapes.map((key, i) => {
              const Glyph = icons[key]
              return (
                <button
                  role="menuitemradio"
                  aria-checked={key === shape}
                  key={key}
                  onClick={() => choose(key)}
                >
                  <Glyph />
                  <span>
                    {t[key]}
                    <small>{i < 2 ? t.selHint : t.selLineHint}</small>
                  </span>
                  <kbd>{shape === key ? 'M' : '⇧ M'}</kbd>
                </button>
              )
            })}
            {!!a.tabs.find((tab) => tab.doc.id === a.activeId)?.doc.marquee?.active?.count && (
              <button
                role="menuitem"
                onClick={() => {
                  ui({ menu: undefined })
                  openLibrary('selection')
                }}
              >
                {t.libDefine}
              </button>
            )}
          </div>,
          document.body,
        )}
    </>
  )
}
export const show = (panel: Panel) => {
  cancel()
  ui({ panel })
}
export function startTransform(t: Tab) {
  if (active(t)?.count) {
    useWorkspace.getState().selectTool('marquee')
    cancel()
    beginTransform()
  }
}
export function startFeather(t: Tab) {
  useWorkspace.getState().selectTool('marquee')
  cancel()
  run(() => soften(t, 0))
}
export const quick = () => ui({ quick: !prefs().quick, hidden: false })
export function selectionMenus(tab: Tab | undefined, busy: boolean) {
  const off = busy || !tab || !!tab.pending,
    m = tab && active(tab),
    no = off || !m?.count,
    current = tab?.doc.layers.find((l) => l.id === tab.doc.activeLayerId),
    maskLocked = !!(
      tab &&
      current?.pasteMask &&
      !new LayerTree(tab.doc.layers).allowed(current, 'alpha')
    )
  function item(
    key: MenuItem['key'],
    f: (t: Tab) => unknown,
    disabled = off,
    shortcut?: string,
  ): MenuItem {
    return {
      key,
      disabled,
      shortcut,
      run: () => {
        if (tab && !disabled) run(() => f(tab))
      },
    }
  }
  const beginWand = async (kind: 'cwSimilar' | 'cwGrow' | 'cwBackground') => {
    const { beginWand: open } = await import('../../services/wand')
    if (
      tab?.session ===
      useWorkspace.getState().tabs.find((t) => t.doc.id === useWorkspace.getState().activeId)
        ?.session
    )
      open(kind)
  }
  const modify = (
    key: import('../../engines/modify/settings').Command,
    section?: MenuItem['section'],
  ): MenuItem => ({
    ...item(
      key,
      (t) =>
        requestEdit(async () => {
          const { open } = await import('../../services/modify')
          open(t, key)
        }),
      (section === 'moMatting'
        ? off || tab?.doc.layers.find((l) => l.id === tab.doc.activeLayerId)?.type === 'group'
        : no) ||
        !!prefs().draft ||
        !!prefs().transform ||
        !!prefs().working,
    ),
    section,
  })
  const select = [
    item('selAll', (t) => command(t, 'selAll'), off, 'Ctrl+A'),
    item('selClear', (t) => command(t, 'selClear'), off || !tab?.selectionMask, 'Ctrl+D'),
    item(
      'selBack',
      (t) => command(t, 'selBack'),
      off || !tab || !base(tab).previous,
      'Ctrl+Shift+D',
    ),
    item('selInvert', (t) => command(t, 'selInvert'), off || !m, 'Ctrl+Shift+I'),
    {
      ...item('smCommand', (t) => enter(t), off || unavailable(tab), 'Ctrl+Alt+R'),
      hint: unavailable(tab) ? ('smNone' as const) : undefined,
    },
    modify('moTitle'),
    modify('moExpand', 'moMenu'),
    modify('moContract', 'moMenu'),
    modify('moSmooth', 'moMenu'),
    modify('moBorder', 'moMenu'),
    modify('moDilate', 'moMenu'),
    modify('moErode', 'moMenu'),
    modify('moOpen', 'moMenu'),
    modify('moClose', 'moMenu'),
    modify('moGradient', 'moMenu'),
    modify('moBand', 'moMenu'),
    modify('moFeather', 'moMenu'),
    modify('moContrast', 'moMenu'),
    modify('moShift', 'moMenu'),
    modify('moThreshold', 'moMenu'),
    modify('moCleanup'),
    modify('moIslands', 'moCleanMenu'),
    modify('moHoles', 'moCleanMenu'),
    item('selFeather', startFeather, no, 'Shift+F6'),
    item('selTransform', startTransform, no),
    item(
      'crTitle',
      (t) =>
        requestEdit(async () => {
          const { openRange } = await import('../../services/range')
          openRange(t)
        }),
      off || !!prefs().draft || !!prefs().transform || !!prefs().working,
    ),
    item('cwSimilar', () => beginWand('cwSimilar'), no),
    item('cwGrow', () => beginWand('cwGrow'), no),
    item('cwBackground', () => beginWand('cwBackground')),
    item('selAlpha', (t) => transparency(t)),
    item('selAlphaFx', (t) => transparency(t, undefined, true)),
    item('selSave', () => show('selSave'), no),
    item('selLoad', () => show('selLoad')),
    item('selQuick', quick, off || !m, 'Q'),
    item('selHide', () => ui({ hidden: !prefs().hidden }), off || !m),
    item('selView', () => show('selMore')),
  ]
  const edit = [
    item('selFill', () => show('selFill'), no),
    item('selEdit', () => show('selEdit'), no),
    item('selDelete', (t) => paintSelection(t, 'selDelete'), no),
    item('selOutside', (t) => paintSelection(t, 'selOutside'), no),
  ]
  return {
    select,
    edit,
    refine: [
      item('smTitle', (t) => enter(t), off || unavailable(tab)),
      item(
        'smEdit',
        (t) => enter(t, true),
        off || !tab?.doc.layers.find((l) => l.id === tab.doc.activeLayerId)?.pasteMask,
      ),
      ...(['smLoadMask', 'smToggle', 'smInvertMask', 'smRemoveMask'] as const).map((action) => {
        const locked = maskLocked && action !== 'smLoadMask'
        return {
          ...item(action, (t) => maskCommand(t, action), off || !current?.pasteMask || locked),
          hint: locked ? ('smLocked' as const) : undefined,
        }
      }),
    ],
    matting: [
      modify('moDefringe', 'moMatting'),
      modify('moWhite', 'moMatting'),
      modify('moBlack', 'moMatting'),
    ],
    window: item('selManage', () => show('selManage')),
    image: item('selCrop', () => show('selCrop'), no),
    tools: [
      item('marquee', () => choose(), off, 'M'),
      item(
        'selCycle',
        () => choose(shapes[(shapes.indexOf(prefs().tool.shape) + 1) % 4]),
        off,
        'Shift+M',
      ),
    ],
  }
}
