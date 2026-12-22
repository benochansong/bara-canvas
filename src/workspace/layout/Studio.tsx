import { Boundary } from '../../components/Boundary'
import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { createPortal } from 'react-dom'
import {
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  GripVertical,
  Maximize2,
  Minimize2,
  Minus,
  X,
  Pin,
} from 'lucide-react'
import { useText } from '../../i18n'
import { useSize } from '../../hooks/useSize'
import { useWorkspace } from '../../stores/workspace'
import { PanelContent, registry, type PanelProps } from '../panels/Dock'
import { groupsOf, locations, sides, type Layout, type PanelId, type Rect } from './model'
import { fitFrame, solve, reveal, relocate, type Slot } from './docking'
import { updateLayout, useStudio, showPanel, dockAt, studio, stats } from './store'
import { dropAt, track, resized, type Preview } from './gesture'
import './studio.css'

function position(r: Rect) {
  return { left: r.x, top: r.y, width: r.width, height: r.height }
}
type Drag = (e: ReactPointerEvent, p: PanelId, slot: Slot, whole: boolean) => void
function Pane({
  slot,
  drag,
  props,
  resize,
}: {
  slot: Slot
  drag: Drag
  props: PanelProps
  resize: (e: ReactPointerEvent) => void
}) {
  const t = useText(),
    { group: g, box, floating } = slot
  const l = studio().data.active,
    f = floating !== undefined ? l.floats[floating] : undefined
  const [menu, open] = useState<Rect>()
  const ref = useRef<HTMLDivElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const p = g.active
  const change = (fn: (l: Layout) => Layout | void) => {
    open(undefined)
    updateLayout(fn)
  }
  const modify = (fn: (group: typeof g) => void) =>
    change((l) => fn(locations(l).find((v) => v.group.id === g.id)!.group))
  const collapse = () =>
    modify((n) => {
      n.collapsed = !n.collapsed
    })
  const close = () => {
    change((l) => relocate(l, p, { kind: 'close' }))
    requestAnimationFrame(() =>
      document.querySelector<HTMLButtonElement>('.titlebar .settings')?.focus(),
    )
  }
  const maximize = () =>
    change((l) => {
      if (floating !== undefined) {
        const f = l.floats[floating]!
        f.maximized = !f.maximized
        f.group.collapsed = false
      }
    })
  function show(element: HTMLElement) {
    const r = element.getBoundingClientRect()
    open(
      menu
        ? undefined
        : {
            x: Math.min(innerWidth - 244, Math.max(4, r.right - 220)),
            y: Math.max(5, Math.min(innerHeight - 450, r.bottom + 3)),
            width: 232,
            height: 440,
          },
    )
  }
  useEffect(() => {
    if (!menu) return
    const out = (e: PointerEvent) => {
      if (!popup.current?.contains(e.target as Node)) open(undefined)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') open(undefined)
    }
    window.addEventListener('pointerdown', out)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('pointerdown', out)
      window.removeEventListener('keydown', escape)
    }
  }, [menu])
  useLayoutEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>('[aria-pressed=true]')
    const bar = ref.current
    if (!el || !bar) return
    const update = () => {
      bar.classList.toggle('more-before', bar.scrollLeft > 1)
      bar.classList.toggle('more-after', bar.scrollWidth - bar.clientWidth - bar.scrollLeft > 1)
    }
    if (
      el.offsetLeft < bar.scrollLeft + 10 ||
      el.offsetLeft + el.offsetWidth > bar.scrollLeft + bar.clientWidth - 10
    )
      bar.scrollLeft = el.offsetLeft - 10
    update()
    const observer = new ResizeObserver(update)
    observer.observe(bar)
    for (const child of bar.children) observer.observe(child)
    bar.addEventListener('scroll', update)
    return () => {
      observer.disconnect()
      bar.removeEventListener('scroll', update)
    }
  }, [p, box.width])
  return (
    <aside
      data-group={g.id}
      data-active={p}
      className={'dock pane ' + (f ? 'float ' : '') + (g.collapsed ? 'folded' : '')}
      aria-label={t[p]}
      style={{ ...position(box), zIndex: f ? 10 + floating! : 1 }}
      onPointerDownCapture={() => {
        if (f && floating !== l.floats.length - 1)
          updateLayout((l) => {
            l.floats.push(...l.floats.splice(floating!, 1))
          })
      }}
    >
      <div className="pane-inner">
        <div
          className="pane-head"
          onContextMenu={(e) => {
            e.preventDefault()
            show(e.currentTarget)
          }}
        >
          <button
            className="pane-grip"
            title={t.movePanel}
            aria-label={t.movePanel}
            onPointerDown={(e) => drag(e, p, slot, true)}
            onKeyDown={(e) => {
              if (!f || !e.key.startsWith('Arrow')) return
              e.preventDefault()
              change((l) => {
                const frame = l.floats.find((n) => n.group.id === g.id)!.frame
                frame.x += e.key === 'ArrowLeft' ? -10 : e.key === 'ArrowRight' ? 10 : 0
                frame.y += e.key === 'ArrowUp' ? -10 : e.key === 'ArrowDown' ? 10 : 0
              })
            }}
          >
            <GripVertical />
          </button>
          <div
            className="pane-tabs"
            ref={ref}
            onWheel={(e) => {
              e.currentTarget.scrollLeft += e.deltaY
            }}
          >
            {g.tabs.map((id) => (
              <button
                key={id}
                data-tab={id}
                title={t[id]}
                aria-pressed={id === p}
                onPointerDown={(e) => drag(e, id, slot, false)}
                onClick={() => {
                  if (g.collapsed || id !== p) showPanel(id)
                }}
                onDoubleClick={collapse}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                    e.preventDefault()
                    const next =
                      g.tabs[
                        (g.tabs.indexOf(id) + (e.key === 'ArrowRight' ? 1 : -1) + g.tabs.length) %
                          g.tabs.length
                      ]!
                    showPanel(next)
                    ref.current
                      ?.querySelector<HTMLButtonElement>('[data-tab="' + next + '"]')
                      ?.focus({ preventScroll: true })
                  }
                }}
              >
                {t[id]}
              </button>
            ))}
          </div>
          <button
            title={t[g.collapsed ? 'expandPanel' : 'collapsePanel']}
            aria-label={t[g.collapsed ? 'expandPanel' : 'collapsePanel']}
            onClick={collapse}
          >
            {g.collapsed ? <ChevronsLeft /> : <Minus />}
          </button>
          {f && (
            <button
              title={f.maximized ? t.restorePanel : t.maximizePanel}
              aria-label={f.maximized ? t.restorePanel : t.maximizePanel}
              onClick={maximize}
            >
              {f.maximized ? <Minimize2 /> : <Maximize2 />}
            </button>
          )}
          <button
            title={
              g.tabs.length > 1
                ? t.switchPane + ' · ' + g.tabs.map((id) => t[id]).join(' / ')
                : t.panelActions
            }
            aria-label={t.panelActions}
            aria-expanded={!!menu}
            onClick={(e) => show(e.currentTarget)}
          >
            <ChevronDown />
          </button>
          <button title={t.closePanel} aria-label={t.closePanel} onClick={close}>
            <X />
          </button>
        </div>
        {!g.collapsed && (
          <div className={'pane-body ' + p + '-body'}>
            <Boundary key={p} module={p}>
              <PanelContent id={p} {...props} />
            </Boundary>
          </div>
        )}
      </div>
      {f && !f.maximized && !g.collapsed && (
        <div
          role="separator"
          className="corner"
          tabIndex={0}
          aria-label={t.resizePanel}
          onPointerDown={resize}
          onDoubleClick={() =>
            change((l) => {
              const n = l.floats.find((n) => n.group.id === g.id)!
              n.frame.width = 300
              n.frame.height = 360
            })
          }
          onKeyDown={(e) => {
            if (e.key.startsWith('Arrow')) {
              e.preventDefault()
              change((l) => {
                const r = l.floats.find((n) => n.group.id === g.id)!.frame
                r.width = Math.max(
                  260,
                  r.width + (e.key === 'ArrowLeft' ? -10 : e.key === 'ArrowRight' ? 10 : 0),
                )
                r.height = Math.max(
                  148,
                  r.height + (e.key === 'ArrowUp' ? -10 : e.key === 'ArrowDown' ? 10 : 0),
                )
              })
            }
          }}
        />
      )}
      {menu &&
        createPortal(
          <div className="dropdown pane-menu" style={{ left: menu.x, top: menu.y }} ref={popup}>
            {g.tabs.map((id) => (
              <button
                key={id}
                aria-pressed={id === p}
                onClick={() => {
                  open(undefined)
                  showPanel(id)
                }}
              >
                {t[id]}
              </button>
            ))}
            <button
              className="divider"
              onClick={() =>
                f
                  ? change((l) => relocate(l, p, { kind: 'edge', side: f.previous }))
                  : change((l) =>
                      relocate(l, p, {
                        kind: 'float',
                        frame: {
                          x: Math.max(0, box.x - 80),
                          y: box.y + 12,
                          width: Math.max(294, Math.min(420, box.width)),
                          height: Math.max(260, box.height),
                        },
                      }),
                    )
              }
            >
              {f ? t.returnDock : t.floatPanel}
            </button>
            {sides.map((side) => (
              <button
                key={side}
                onClick={() => {
                  open(undefined)
                  dockAt(p, side)
                }}
              >
                {t[side]}
              </button>
            ))}
            {locations(l)
              .filter((n) => n.group.id !== g.id)
              .map((n) => (
                <button
                  key={n.group.id}
                  onClick={() => change((l) => relocate(l, p, { kind: 'tab', id: n.group.id }))}
                >
                  {t.joinGroup} · {t[n.group.active]}
                </button>
              ))}
            {!f && (
              <button
                onClick={() =>
                  change((l) => {
                    l.root.docks[slot.side].compact = true
                  })
                }
              >
                {t.collapseDock}
              </button>
            )}
            <button onClick={close}>{t.closePanel}</button>
          </div>,
          document.body,
        )}
    </aside>
  )
}
export function Studio({ children, ...props }: PanelProps & { children: ReactNode }) {
  const t = useText(),
    { data, mode, hidden, sidesHidden } = useStudio(),
    dock = useWorkspace((s) => s.dock)
  const root = useRef<HTMLDivElement>(null),
    size = useSize(root)
  const [draft, setDraft] = useState<Layout>(),
    [preview, show] = useState<Preview>(),
    [peek, inspect] = useState<PanelId>()
  const layout = draft ?? data.active
  const off = hidden || mode === 'focusMode' || mode === 'fullCanvas' || !dock
  const { slots, rails, handles, center, ms } = solve(
    layout,
    size.width,
    size.height,
    off,
    sidesHidden,
  )
  stats.lastSolve = ms
  const drag: Drag = (e, p, slot, whole) => {
    const area = root.current!.getBoundingClientRect()
    let last: Preview | undefined
    track(
      e,
      'drag',
      (x, y, dx, dy) => {
        last = dropAt(layout, p, slot, whole, slots, area, x, y, dx, dy)
        show(last)
      },
      (ok) => {
        if (ok && last?.next) {
          stats.drags++
          updateLayout(() => last!.next!)
        }
        show(undefined)
      },
    )
  }
  function resize(e: ReactPointerEvent, calc: (dx: number, dy: number) => Layout) {
    let next: Layout | undefined
    track(
      e,
      'resize',
      (_x, _y, x, y) => {
        next = calc(x, y)
        setDraft(next)
      },
      (ok) => {
        if (ok && next) {
          stats.resizes++
          updateLayout(() => next)
        }
        setDraft(undefined)
      },
    )
  }
  const rail = rails.find((r) => r.groups.some((g) => g.tabs.includes(peek!)))
  useEffect(() => {
    if (!peek) return
    const close = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.peek,.rail')) inspect(undefined)
    }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [peek])
  return (
    <div className="studio" ref={root}>
      <div className="document-area" style={position(center)}>
        {children}
      </div>
      {slots.map((slot) => (
        <Pane
          key={slot.group.id}
          slot={slot}
          props={props}
          drag={drag}
          resize={(e) =>
            resize(e, (dx, dy) => {
              const l = structuredClone(studio().data.active),
                f = l.floats.find((n) => n.group.id === slot.group.id)!
              f.frame = fitFrame(
                { ...slot.box, width: slot.box.width + dx, height: slot.box.height + dy },
                size.width,
                size.height,
                l.appearance.scale / 100,
              )
              return l
            })
          }
        />
      ))}
      {handles.map((h) => (
        <div
          key={h.split ?? h.side}
          data-resize={h.split ?? h.side}
          className={'sash ' + h.axis}
          style={position(h.box)}
          role="separator"
          aria-label={t.resizePanel}
          tabIndex={0}
          aria-orientation={h.axis === 'x' ? 'vertical' : 'horizontal'}
          onPointerDown={(e) => resize(e, (x, y) => resized(layout, h, h.axis === 'x' ? x : y))}
          onDoubleClick={() => updateLayout(() => resized(layout, h, 0, true))}
          onKeyDown={(e) => {
            if (e.key.startsWith('Arrow')) {
              e.preventDefault()
              updateLayout(() =>
                resized(layout, h, ['ArrowRight', 'ArrowDown'].includes(e.key) ? 12 : -12),
              )
            }
          }}
        />
      ))}
      {rails.map(({ side, box }) => (
        <div key={side} className={'rail ' + side} style={position(box)}>
          <button
            title={t.expandDock}
            aria-label={t.expandDock}
            onClick={() =>
              updateLayout((l) => {
                l.root.docks[side].compact = false
              })
            }
          >
            <ChevronsRight />
          </button>
          {groupsOf(layout.root.docks[side].child)
            .flatMap((g) => g.tabs)
            .map((p) => {
              const { Icon } = registry(p)
              return (
                <button
                  key={p}
                  title={t[p]}
                  aria-label={t[p]}
                  aria-pressed={peek === p}
                  onClick={() => inspect(peek === p ? undefined : p)}
                >
                  <Icon />
                </button>
              )
            })}
        </div>
      ))}
      {rail && peek && (
        <aside
          className="dock pane peek"
          style={{
            width: 300,
            top: 0,
            left: rail.side === 'right' ? Math.max(0, rail.box.x - 300) : 36,
            height: '100%',
          }}
        >
          <div className="pane-head">
            {t[peek]}
            <div className="spacer" />
            <button
              title={t.expandDock}
              aria-label={t.expandDock}
              onClick={() => {
                updateLayout((l) => reveal(l, peek))
                inspect(undefined)
              }}
            >
              <Pin />
            </button>
          </div>
          <div className={'pane-body ' + peek + '-body'}>
            <Boundary key={peek} module={peek}>
              <PanelContent id={peek} {...props} />
            </Boundary>
          </div>
        </aside>
      )}
      {preview && (
        <>
          <div
            className={'dock-preview ' + (!preview.next ? 'bad' : '')}
            style={position(preview.box)}
          >
            {t[preview.id]}
          </div>
          {preview.line !== undefined && (
            <div className="tab-line" style={{ left: preview.line, top: preview.box.y }} />
          )}
        </>
      )}
    </div>
  )
}
