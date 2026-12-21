import { type Tab } from '../stores/workspace'
import type { Point } from '../core/types/geometry'
import { type Action } from '../core/commands/layers'
import { type Path, type Part, type Anchor, copyPart, mapPath } from '../engines/vector/model'
import {
  translate,
  bounds,
  identity,
  pt,
  add,
  mapQuad,
  rect,
  reference,
  mul,
  type Matrix,
  project,
} from '../engines/transform/matrix'
import { remove, reverse, convert, handle, outline } from '../engines/vector/bezier'
import {
  cancel,
  commit,
  documentPath,
  edit,
  nudge,
  setVector,
  vx,
  transform,
  preview,
  problem,
  vectorTarget,
  vector,
  local,
} from './vectorEditor'
import { world } from '../engines/vector/model'
import { layer } from './layerMask'
export const chosen = (p: Path) => p.parts.find((s) => s.id === vx().parts.at(-1)) ?? p.parts.at(-1)
export function patch(p: Path, s: Part) {
  return { ...p, parts: p.parts.map((a) => (a.id === s.id ? s : a)) }
}
export function changePart(t: Tab, update: (s: Part) => Part, action: Action) {
  const p = documentPath(t),
    s = p && chosen(p)
  if (!p || !s) return
  const next = update(s)
  if (next.closed && new Set(next.anchors.map((a) => a.x + ',' + a.y)).size < 3)
    return problem('vxNeed')
  edit(t, patch(p, next), action, { drawing: undefined, parts: [s.id] })
}
export function anchors(t: Tab, fn: (a: Anchor) => Anchor, action: Action) {
  const p = documentPath(t),
    ids = new Set(vx().points)
  if (!p || !ids.size) return
  edit(
    t,
    {
      ...p,
      parts: p.parts.map((s) => ({
        ...s,
        anchors: s.anchors.map((a) => (ids.has(a.id) ? fn(a) : a)),
      })),
    },
    action,
  )
}
export const typePoint = (t: Tab, k: Anchor['kind']) =>
  anchors(t, (a) => convert(a, k), 'vxConvert')
export const unlink = (t: Tab, k: 'in' | 'out') => anchors(t, (a) => handle(a, k, null), 'vxHandle')
export function align(t: Tab, axis: 'x' | 'y') {
  const p = documentPath(t),
    s = vx()
  if (!p) return
  const parts = p.parts.filter((a) => s.parts.includes(a.id))
  const points = p.parts.flatMap((a) => a.anchors.filter((b) => s.points.includes(b.id)))
  if (points.length) {
    const center = points.reduce((n, a) => n + a[axis], 0) / points.length
    anchors(
      t,
      (a) => {
        const d = pt(0, 0)
        d[axis] = center - a[axis]
        return { ...a, ...add(a, d), in: a.in && add(a.in, d), out: a.out && add(a.out, d) }
      },
      'vxDrag',
    )
  } else if (parts.length) {
    const center = (axis === 'x' ? t.doc.width : t.doc.height) / 2
    edit(
      t,
      {
        ...p,
        parts: p.parts.map((a) => {
          if (!parts.includes(a)) return a
          const b = bounds(outline(a, identity)),
            d = center - b[axis] - (axis === 'x' ? b.width : b.height) / 2
          return mapPath({ ...p, parts: [a] }, axis === 'x' ? translate(d, 0) : translate(0, d))
            .parts[0]!
        }),
      },
      'vxTransform',
    )
  }
}
export function selectedBox(p: Path) {
  const { parts, points } = vx(),
    ids = new Set(points)
  const list = p.parts.flatMap((s) =>
    ids.size
      ? s.anchors.filter((a) => ids.has(a.id))
      : !parts.length || parts.includes(s.id)
        ? outline(s, identity)
        : [],
  )
  const b = bounds(list.length ? list : p.parts.flatMap((s) => s.anchors))
  return { ...b, width: Math.max(b.width, 0.01), height: Math.max(b.height, 0.01) }
}
export function beginTransform(t: Tab) {
  const p = documentPath(t)
  if (!p?.parts.length) return
  const v = vectorTarget(t) ? vector(t) : undefined
  const pivot = v?.origin
    ? project(world(layer(t), v), v.origin)
    : reference(rect(selectedBox(p), selectedBox(p)))
  setVector({ transform: { delta: identity, pivot }, drawing: undefined })
}
export function delta(t: Tab, m: Matrix, pivot?: Point) {
  const prev = vx().transform
  if (!prev) return
  const next = mul(m, prev.delta),
    origin = pivot ?? project(m, prev.pivot)
  transform(t, next, origin)
  if (!vx().error) setVector({ transform: { delta: next, pivot: origin } })
}
export function transformBox(t: Tab) {
  const s = vx(),
    p = documentPath(t, { ...s, draft: undefined })
  if (!p?.parts.length || !s.transform) return
  const b = selectedBox(p)
  return mapQuad(s.transform.delta, rect(b, b))
}
export function erase(t: Tab, ids = vx().points, confirm = false) {
  const p = documentPath(t),
    s = vx()
  if (!p) return
  const set = new Set(ids)
  const parts = p.parts
    .map((a) => (set.size ? remove(a, set, s.preserve) : a))
    .filter((a) => a.anchors.length && (set.size || !s.parts.includes(a.id)))
  if (!set.size && !s.parts.length) return
  const next = { ...p, parts }
  if (confirm || (vectorTarget(t) && !parts.some((a) => a.closed))) {
    preview(t, next, 'vxDeletePoint')
    return
  }
  edit(t, next, 'vxDeletePoint', { points: [], parts: [], drawing: undefined })
}
export function duplicateParts(t: Tab) {
  const p = documentPath(t)
  if (!p) return
  const copies = p.parts.filter((s) => vx().parts.includes(s.id)).map(copyPart)
  if (!copies.length) return
  const offset = mapPath({ ...p, parts: copies }, translate(10, 10))
  edit(t, { ...p, parts: [...p.parts, ...offset.parts] }, 'vxDuplicate', {
    points: [],
    parts: copies.map((s) => s.id),
  })
}
export function reversePart(t: Tab) {
  changePart(t, reverse, 'vxReverse')
}
export function reorder(t: Tab, dir: number) {
  const p = documentPath(t),
    s = p && chosen(p)
  if (!p || !s) return
  const parts = p.parts.slice(),
    i = parts.indexOf(s)
  if (!parts[i + dir]) return
  parts.splice(i, 1)
  parts.splice(i + dir, 0, s)
  edit(t, { ...p, parts }, 'vxReorder', { parts: [s.id] })
}
export function vectorKey(t: Tab, e: KeyboardEvent) {
  const s = vx(),
    mod = e.ctrlKey || e.metaKey
  if (e.key === 'Escape') {
    if (s.transform || s.draft || s.busy) cancel()
    else setVector({ drawing: undefined, points: [], parts: [] })
  } else if (e.key === 'Enter') {
    if (s.transform || s.draft) commit({ drawing: undefined, points: [] })
    else if (mod) return false
    else setVector({ drawing: undefined, points: [] })
  } else if (mod && e.key.toLowerCase() === 't') beginTransform(t)
  else if (e.key === 'Delete' || e.key === 'Backspace') {
    const p = local(t),
      a = p?.parts.find((s) => s.id === vx().drawing)
    if (a && e.key === 'Backspace') {
      const next = remove(a, new Set([a.anchors.at(-1)!.id]))
      const doc = documentPath(t)!
      const parts = doc.parts
        .map((q) => (q.id === a.id ? { ...q, anchors: q.anchors.slice(0, -1) } : q))
        .filter((q) => q.anchors.length)
      edit(t, { ...doc, parts }, 'vxDeletePoint', {
        points: [],
        drawing: next.anchors.length ? a.id : undefined,
      })
    } else erase(t)
  } else if (e.key.startsWith('Arrow') && !mod) {
    const n = e.shiftKey ? 10 : 1,
      x = e.key === 'ArrowLeft' ? -n : e.key === 'ArrowRight' ? n : 0,
      y = e.key === 'ArrowUp' ? -n : e.key === 'ArrowDown' ? n : 0
    if (s.transform) delta(t, translate(x, y))
    else nudge(t, x, y)
  } else return false
  return true
}
