import type { PointerEvent as ReactPointerEvent } from 'react'
import { useWorkspace } from '../../stores/workspace'
import { stats } from './store'
import { clamp, fitFrame, relocate, setRatio, type Handle, type Slot } from './docking'
import { locate, type Layout, type Rect, type Side, type PanelId } from './model'

export let gesture: 'drag' | 'resize' | null = null
export function track(
  e: ReactPointerEvent,
  kind: NonNullable<typeof gesture>,
  change: (x: number, y: number, dx: number, dy: number) => void,
  end: (commit: boolean) => void,
) {
  if (e.button !== 0 || gesture) return
  const el = e.currentTarget,
    start = e.pointerId,
    sx = e.clientX,
    sy = e.clientY
  const active = useWorkspace.getState().activeId
  el.setPointerCapture(start)
  const controller = new AbortController(),
    opts = { signal: controller.signal }
  let moved = false,
    frame = 0
  gesture = kind
  stats.listeners += 7
  function finish(ok = false) {
    if (controller.signal.aborted) return
    controller.abort()
    stats.listeners -= 7
    gesture = null
    if (el.hasPointerCapture(start)) el.releasePointerCapture(start)
    cancelAnimationFrame(frame)
    if (moved) end(ok)
  }
  function cancel() {
    finish()
  }
  function update(ev: PointerEvent) {
    if (active !== useWorkspace.getState().activeId) {
      cancel()
      return
    }
    change(ev.clientX, ev.clientY, ev.clientX - sx, ev.clientY - sy)
  }
  window.addEventListener(
    'pointermove',
    (ev) => {
      if (ev.pointerId !== start) return
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < (kind === 'drag' ? 5 : 1)) return
      moved = true
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => update(ev))
    },
    opts,
  )
  window.addEventListener(
    'pointerup',
    (ev) => {
      if (ev.pointerId !== start) return
      if (moved) {
        ev.preventDefault()
        update(ev)
        const block = (event: MouseEvent) => {
          event.stopPropagation()
          event.preventDefault()
        }
        window.addEventListener('click', block, { capture: true, once: true })
        setTimeout(() => window.removeEventListener('click', block, true), 0)
      }
      finish(true)
    },
    opts,
  )
  el.addEventListener('lostpointercapture', cancel, opts)
  window.addEventListener('pointercancel', cancel, opts)
  window.addEventListener('blur', cancel, opts)
  window.addEventListener('resize', cancel, opts)
  window.addEventListener(
    'keydown',
    (ev) => {
      if (ev.key === 'Escape') {
        ev.preventDefault()
        cancel()
      }
    },
    opts,
  )
}
export function resized(l: Layout, h: Handle, delta: number, reset = false) {
  const next = structuredClone(l),
    r = next.root.docks[h.side]
  if (h.split) setRatio(r.child, h.split, reset ? 0.5 : (h.value + delta) / h.span)
  else
    r.size = reset
      ? h.axis === 'x'
        ? 288
        : 210
      : clamp(
          ((h.value + (['left', 'top'].includes(h.side) ? 1 : -1) * delta) * 100) /
            l.appearance.scale,
          100,
          (h.span * 100) / l.appearance.scale,
        )
  return next
}
export interface Preview {
  box: Rect
  next?: Layout
  line?: number
  id: PanelId
}
export const contains = (b: Rect, x: number, y: number) =>
  x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height
export function dropAt(
  layout: Layout,
  p: PanelId,
  source: Slot,
  whole: boolean,
  slots: Slot[],
  area: DOMRect,
  x: number,
  y: number,
  dx: number,
  dy: number,
): Preview {
  const { width, height } = area
  const a = x - area.left,
    b = y - area.top
  const invalid = { id: p, box: { x: a - 45, y: b - 14, width: 90, height: 28 } }
  if (a < 0 || a > width || b < 0 || b > height) return invalid
  const f = locate(layout, p)?.floating
  const target = [...slots]
    .reverse()
    .find(
      (s) =>
        contains(s.box, a, b) &&
        !(s.group.id === source.group.id && (whole || s.group.tabs.length === 1)),
    )
  const edge: Side | undefined =
    a < 25
      ? 'left'
      : a > width - 25
        ? 'right'
        : b < 25
          ? 'top'
          : b > height - 25
            ? 'bottom'
            : undefined
  try {
    if (edge) {
      const size = layout.root.docks[edge].size
      const vertical = edge === 'left' || edge === 'right'
      return {
        id: p,
        box: {
          x: edge === 'right' ? width - size : 0,
          y: edge === 'bottom' ? height - size : 0,
          width: vertical ? size : width,
          height: vertical ? height : size,
        },
        next: relocate(layout, p, { kind: 'edge', side: edge }, whole),
      }
    }
    if (target) {
      const { box: r, group } = target,
        rx = (a - r.x) / r.width,
        ry = (b - r.y) / r.height
      const tab = document
        .elementsFromPoint(x, y)
        .find(
          (el) =>
            el instanceof HTMLElement &&
            el.dataset.tab &&
            el.closest('[data-group]')?.getAttribute('data-group') === group.id,
        ) as HTMLElement | undefined
      const edge: Side | undefined =
        target.floating !== undefined || tab
          ? undefined
          : rx < 0.23
            ? 'left'
            : rx > 0.77
              ? 'right'
              : ry < 0.25
                ? 'top'
                : ry > 0.75
                  ? 'bottom'
                  : undefined
      if (edge) {
        const box = { ...r }
        if (edge === 'left' || edge === 'right') box.width /= 2
        else box.height /= 2
        if (edge === 'right') box.x += box.width
        if (edge === 'bottom') box.y += box.height
        return {
          id: p,
          box,
          next: relocate(layout, p, { kind: 'split', side: edge, id: group.id }, whole),
        }
      }
      const rect = tab?.getBoundingClientRect()
      const after = rect && x > rect.left + rect.width / 2
      const index = tab ? group.tabs.indexOf(tab.dataset.tab as PanelId) + Number(after) : undefined
      const line = rect ? (after ? rect.right : rect.left) - area.left : undefined
      return {
        id: p,
        box: r,
        line,
        next: relocate(layout, p, { kind: 'tab', id: group.id, index }, whole),
      }
    }
    const box = fitFrame(
      f
        ? { ...f.frame, x: source.box.x + dx, y: source.box.y + dy }
        : {
            x: a - 90,
            y: b - 16,
            width: Math.min(365, Math.max(280, source.box.width)),
            height: Math.max(220, Math.min(500, source.box.height)),
          },
      width,
      height,
      layout.appearance.scale / 100,
    )
    return { id: p, box, next: relocate(layout, p, { kind: 'float', frame: box }, whole) }
  } catch {
    return invalid
  }
}
