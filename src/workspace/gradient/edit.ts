import { useRef, useState } from 'react'
import {
  type Definition,
  type Stop,
  field,
  fresh,
  uid,
  schema,
} from '../../core/chroma/gradient/model'
import { sampler, sorted } from '../../core/chroma/gradient/curve'
import { type Color } from '../../core/chroma/math'
import { validMesh } from '../../core/chroma/gradient/mesh'
import type { Point } from '../../core/types/geometry'
export function useEditor(initial: Definition, notice: (s: string) => void) {
  const [g, set] = useState(initial),
    [ids, select] = useState([initial.colorStops[0]!.id])
  const [past, back] = useState<Definition[]>([]),
    [future, forward] = useState<Definition[]>([]),
    draft = useRef<Definition | null>(null)
  const current = useRef(initial)
  const write = (next: Definition) => {
    current.current = next
    set(next)
  }
  function checkpoint(old: Definition) {
    back((s) => [...s.slice(-49), old])
    forward([])
  }
  function apply(next: Definition) {
    const old = current.current
    if (next === old) return
    if (old.mesh !== next.mesh && !validMesh(next.mesh)) {
      notice('Mesh fold · edit rejected')
      return
    }
    if (!draft.current) checkpoint(old)
    write(next)
  }
  function edit(p: Partial<Definition>) {
    apply({ ...current.current, ...p })
  }
  function load(g: Definition) {
    const value = schema.parse(g)
    apply(value)
    select([value.colorStops[0]!.id])
  }
  function begin() {
    draft.current = current.current
  }
  function end(cancel = false) {
    const before = draft.current
    draft.current = null
    if (!before) return
    if (cancel) write(before)
    else if (before !== current.current) checkpoint(before)
  }
  function travel(redo = false) {
    const list = redo ? future : past,
      v = list.at(-1)
    if (!v) return
    if (redo) {
      back([...past, g])
      forward(list.slice(0, -1))
    } else {
      forward([...future, g])
      back(list.slice(0, -1))
    }
    write(v)
    select([])
  }
  const colors = sorted(g.colorStops),
    opacity = sorted(g.opacityStops)
  const selected = (p: { id: string }) => ids.includes(p.id)
  const stop: Stop | undefined = [...colors, ...opacity].find(selected)
  const node = g.mesh.nodes.find(selected),
    point = g.free.find(selected)
  function pick(id: string, multi = false) {
    const group = (id: string) =>
      g.free.some((q) => q.id === id)
        ? 'free'
        : g.mesh.nodes.some((q) => q.id === id)
          ? 'mesh'
          : g.opacityStops.some((q) => q.id === id)
            ? 'opacity'
            : 'color'
    const next =
      multi && ids.length && group(id) === group(ids[0]!)
        ? ids.includes(id)
          ? ids.filter((x) => x !== id)
          : [...ids, id]
        : [id]
    select(next)
    return next
  }
  function update(
    p: Partial<Stop> & Partial<Point> & { locked?: boolean; color?: Color },
    keys = ids,
  ) {
    const old = current.current
    const change = <T extends { id: string; locked: boolean }>(v: T) =>
      keys.includes(v.id) && (!v.locked || p.locked !== undefined) ? { ...v, ...p } : v
    edit({
      colorStops: old.colorStops.map(change),
      opacityStops: old.opacityStops.map(change),
      free: old.free.map(change),
      mesh: old.mesh.nodes.some((n) => keys.includes(n.id))
        ? { ...old.mesh, nodes: old.mesh.nodes.map(change) }
        : old.mesh,
    })
  }
  function alpha(a: number) {
    const change = <T extends { id: string; locked: boolean; color: Color }>(p: T) =>
      selected(p) && !p.locked ? { ...p, color: { ...p.color, a } } : p
    edit({
      colorStops: g.colorStops.map(change),
      free: g.free.map(change),
      mesh: node ? { ...g.mesh, nodes: g.mesh.nodes.map(change) } : g.mesh,
    })
  }
  function add(t: number, alpha = false) {
    const old = current.current
    if ((alpha ? old.opacityStops : old.colorStops).length >= 256) return
    const s = fresh(
      t,
      Math.max(...[...old.opacityStops, ...old.colorStops].map((s) => s.order)) + 1,
    )
    if (alpha)
      edit({
        opacityStops: [
          ...old.opacityStops,
          {
            ...s,
            opacity: sampler({
              ...old,
              colorStops: old.colorStops.map((q) => ({ ...q, color: { ...q.color, a: 1 } })),
              transparency: true,
            })(t).a,
          },
        ],
      })
    else
      edit({
        colorStops: [
          ...old.colorStops,
          {
            ...s,
            color: sampler({
              ...old,
              transparency: true,
              opacityStops: old.opacityStops.map((p) => ({ ...p, opacity: 1 })),
            })(t),
            role: '',
          },
        ],
      })
    select([s.id])
  }
  function addField(p: Point, path = false) {
    if (g.free.length >= 128) return
    const c = sampler(g)(p.x),
      v = field(p.x, p.y, c)
    if (path)
      v.path = {
        end: { x: p.x + 0.4, y: p.y },
        c1: { x: p.x + 0.1, y: p.y - 0.22 },
        c2: { x: p.x + 0.3, y: p.y + 0.22 },
        straight: false,
        closed: false,
        endColor: sampler(g)(1),
      }
    edit({ free: [...g.free, v] })
    select([v.id])
  }
  function remove() {
    const keep = (s: { id: string; locked: boolean }) => s.locked || !selected(s)
    const colorStops = g.colorStops.filter(keep),
      opacityStops = g.opacityStops.filter(keep),
      free = g.free.filter(keep)
    if (colorStops.length < 2 || opacityStops.length < 2 || (!free.length && g.type === 'Freeform'))
      return
    edit({ colorStops, opacityStops, free })
    select([])
  }
  function duplicate(id = ids[0]) {
    const old = current.current
    const copyId = uid()
    for (const k of ['colorStops', 'opacityStops', 'free'] as const) {
      const p = old[k].find((p) => p.id === id)
      if (!p || p.locked || old[k].length >= (k === 'free' ? 128 : 256)) continue
      const sorted = [...old.colorStops, ...old.opacityStops]
      const q = {
        ...p,
        id: copyId,
        ...('position' in p
          ? { order: Math.max(...sorted.map((p) => p.order)) + 1 }
          : { x: p.x + 0.02, y: p.y + 0.02 }),
      }
      edit({ [k]: [...old[k], q] })
      select([copyId])
      return copyId
    }
    return id
  }
  function distribute(align = false) {
    function arrange<T extends Stop>(list: T[]) {
      const chosen = list.filter((s) => !s.locked && (ids.length < 2 || selected(s)))
      return list.map((s) =>
        chosen.includes(s) && chosen.length > 1
          ? {
              ...s,
              position: align ? chosen[0]!.position : chosen.indexOf(s) / (chosen.length - 1),
            }
          : s,
      )
    }
    if (stop && 'opacity' in stop) edit({ opacityStops: arrange(opacity) })
    else edit({ colorStops: arrange(colors) })
  }
  return {
    g,
    ids,
    current,
    selected,
    select,
    node,
    point,
    stop,
    colors,
    opacity,
    edit,
    update,
    alpha,
    pick,
    load,
    begin,
    end,
    travel,
    past,
    future,
    add,
    addField,
    remove,
    duplicate,
    distribute,
  }
}
export type Edit = ReturnType<typeof useEditor>
