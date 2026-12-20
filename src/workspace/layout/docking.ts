import {
  ensure,
  group,
  groupsOf,
  locate,
  locations,
  sides,
  split,
  validate,
  type Group,
  type Layout,
  type Node,
  type PanelId,
  type Rect,
  type Side,
} from './model'
export type Destination =
  | { kind: 'edge'; side: Side }
  | { kind: 'float'; frame: Rect }
  | { kind: 'tab'; id: string; index?: number }
  | { kind: 'split'; id: string; side: Side }
  | { kind: 'close' }
function rewrite(n: Node | null, fn: (n: Node) => Node | null): Node | null {
  if (!n) return null
  if (n.kind === 'tabs') return fn(n)
  const first = rewrite(n.first, fn),
    second = rewrite(n.second, fn)
  return first && second ? fn({ ...n, first, second }) : (first ?? second)
}
function remove(g: Group, ids: PanelId[]) {
  g.tabs = g.tabs.filter((p) => !ids.includes(p))
  if (!g.tabs.includes(g.active) && g.tabs.length) g.active = g.tabs[0]!
  return g.tabs.length ? g : null
}
export function relocate(layout: Layout, p: PanelId, target: Destination, whole = false) {
  const l = structuredClone(layout)
  const src = locate(l, p),
    previous = src?.side ?? l.last[p] ?? 'right'
  const moving = whole && src ? structuredClone(src.group) : group(p)
  moving.collapsed = false
  if (target.kind === 'tab' && target.id === src?.group.id) {
    if (whole || target.index === undefined) return layout
    const g = src.group
    const old = g.tabs.indexOf(p)
    g.tabs.splice(old, 1)
    g.tabs.splice(target.index - Number(old < target.index), 0, p)
    g.active = p
    return validate(l)
  }
  for (const id of moving.tabs) l.last[id] = previous
  for (const r of Object.values(l.root.docks))
    r.child = rewrite(r.child, (n) => (n.kind === 'tabs' ? remove(n, moving.tabs) : n))
  l.floats = l.floats.filter((f) => remove(f.group, moving.tabs))
  if (target.kind === 'float')
    l.floats.push({ group: moving, frame: { ...target.frame }, maximized: false, previous })
  if (target.kind === 'edge') {
    const r = l.root.docks[target.side]
    const vertical = target.side === 'left' || target.side === 'right'
    r.compact = false
    r.child = r.child ? split(r.child, moving, vertical ? 'column' : 'row') : moving
  }
  if (target.kind === 'tab' || target.kind === 'split') {
    const dest = locations(l).find((i) => i.group.id === target.id)
    ensure(dest)
    const r = l.root.docks[dest.side]
    if (!dest.floating) r.compact = false
    if (target.kind === 'tab') {
      dest.group.tabs.splice(target.index ?? dest.group.tabs.length, 0, ...moving.tabs)
      dest.group.active = moving.active
      dest.group.collapsed = false
    } else {
      ensure(!dest.floating)
      const side = target.side
      r.child = rewrite(r.child, (n) => {
        if (n.id !== target.id) return n
        const first = side === 'top' || side === 'left',
          axis = side === 'left' || side === 'right' ? 'row' : 'column'
        return first ? split(moving, n, axis) : split(n, moving, axis)
      })
    }
  }
  return validate(l)
}
export function reveal(l: Layout, p: PanelId) {
  const found = locate(l, p)
  if (!found) {
    const side = l.last[p] ?? 'right'
    const g = groupsOf(l.root.docks[side].child).at(-1)
    return relocate(l, p, g ? { kind: 'tab', id: g.id } : { kind: 'edge', side })
  }
  found.group.active = p
  found.group.collapsed = false
  if (!found.floating) l.root.docks[found.side].compact = false
  else l.floats.push(...l.floats.splice(l.floats.indexOf(found.floating), 1))
  return l
}
export function setRatio(n: Node | null, id: string, ratio: number) {
  if (!n || n.kind === 'tabs') return
  if (n.id === id) n.ratio = Math.min(0.95, Math.max(0.05, ratio))
  else {
    setRatio(n.first, id, ratio)
    setRatio(n.second, id, ratio)
  }
}
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(v, b))
export function fitFrame(r: Rect, width: number, height: number, scale = 1) {
  const w = Math.min(width, clamp(r.width, 260 * scale, 1200 * scale))
  const h = Math.min(height, clamp(r.height, 148 * scale, 1600 * scale))
  return { width: w, height: h, x: clamp(r.x, 0, width - w), y: clamp(r.y, 0, height - h) }
}
export interface Slot {
  group: Group
  box: Rect
  side: Side
  floating?: number
}
export interface Handle {
  box: Rect
  axis: 'x' | 'y'
  side: Side
  split?: string
  span: number
  value: number
}
export interface Rail {
  side: Side
  box: Rect
  groups: Group[]
}
export function solve(
  l: Layout,
  width: number,
  height: number,
  hidden = false,
  sideHidden = false,
) {
  const start = performance.now()
  const slots: Slot[] = [],
    handles: Handle[] = [],
    rails: Rail[] = []
  const center = { x: 0, y: 0, width, height }
  const scale = l.appearance.scale / 100
  const gap = Math.ceil(5 * scale),
    bar = Math.round(34 * scale)
  function minimum(n: Node, x: boolean): number {
    if (n.kind === 'tabs') return x ? 252 * scale : n.collapsed ? bar : 100 * scale
    const a = minimum(n.first, x),
      b = minimum(n.second, x)
    return (n.kind === 'row') === x ? a + b + gap : Math.max(a, b)
  }
  function arrange(n: Node, b: Rect, side: Side) {
    if (n.kind === 'tabs') {
      slots.push({ group: n, box: b, side })
      return
    }
    const x = n.kind === 'row',
      axis = x ? 'x' : 'y',
      dimension = x ? 'width' : 'height'
    const span = b[dimension] - gap
    const a = minimum(n.first, x),
      c = minimum(n.second, x)
    const size = Math.round(
      !x && a === bar ? bar : !x && c === bar ? span - bar : clamp(span * n.ratio, a, span - c),
    )
    arrange(n.first, { ...b, [dimension]: size }, side)
    handles.push({
      box: { ...b, [axis]: b[axis] + size, [dimension]: gap },
      side,
      axis,
      split: n.id,
      span,
      value: size,
    })
    arrange(n.second, { ...b, [axis]: b[axis] + size + gap, [dimension]: span - size }, side)
  }
  if (!hidden) {
    for (const side of sides) {
      const x = side === 'left' || side === 'right',
        axis = x ? 'x' : 'y',
        dim = x ? 'width' : 'height'
      const region = l.root.docks[side],
        node = region.child
      if (!node || (x && sideHidden)) continue
      const max =
        center[dim] - (x ? Math.min(430, width * 0.42) : Math.min(300, height * 0.45)) - gap
      const min = minimum(node, x)
      const compact =
        region.compact || max < min || minimum(node, !x) > center[x ? 'height' : 'width']
      const size = compact
        ? Math.min(bar, Math.max(0, max))
        : clamp(Math.round(region.size * scale), min, max)
      if (!size) continue
      const before = side === 'left' || side === 'top'
      const box = { ...center, [dim]: size }
      if (!before) box[axis] += center[dim] - size
      if (compact) rails.push({ box, side, groups: groupsOf(node) })
      else {
        arrange(node, box, side)
        handles.push({
          axis,
          side,
          box: { ...box, [axis]: box[axis] + (before ? size : -gap), [dim]: gap },
          span: max,
          value: size,
        })
      }
      const taken = size + (compact ? 0 : gap)
      center[dim] -= taken
      if (before) center[axis] += taken
    }
    l.floats.forEach((f, i) => {
      const box = f.maximized
        ? { x: 0, y: 0, width, height }
        : fitFrame(f.frame, width, height, scale)
      if (f.group.collapsed) box.height = bar
      slots.push({ group: f.group, side: f.previous, box, floating: i })
    })
  }
  return { slots, rails, handles, center, ms: performance.now() - start }
}
