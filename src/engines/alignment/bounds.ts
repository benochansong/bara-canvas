import type { Bounds, Point } from '../../core/types/geometry'
import type { EditState } from '../../core/commands/layers'
import type { Layer } from '../../core/layer/model'
import { LayerTree } from '../../core/layer/tree'
import { linkIndex, resolveLinks } from '../../core/layer/links'
import { expand, unionBounds, nonempty } from '../render/regions'
import { coverage, inDocument } from '../clipboard/mask'
import { overflow } from '../styles/model'
import {
  bounds,
  corners,
  rect,
  pt,
  project,
  inverse,
  matrix,
  mapQuad,
  type Quad,
} from '../transform/matrix'
import { sampler } from '../transform/sampling'
import { resources } from '../../services/resources'
export type BoxOptions = {
  visible: boolean
  effects: boolean
  stroke: boolean
  threshold: number
  single: boolean
}
export const plain: BoxOptions = {
  visible: false,
  effects: false,
  stroke: false,
  threshold: 1,
  single: true,
}
export const middle = (b: Bounds) => pt(b.x + b.width / 2, b.y + b.height / 2)
export const span = (k: 'x' | 'y') => (k === 'x' ? 'width' : 'height')
export const edge = (b: Bounds, k: 'x' | 'y', f: number) => b[k] + b[span(k)] * f
export function features(b: Bounds, pivot = middle(b)) {
  return {
    left: b.x,
    top: b.y,
    right: b.x + b.width,
    bottom: b.y + b.height,
    center: middle(b),
    anchor: pivot,
    corners: rect(b, b),
    midpoints: [
      pt(b.x + b.width / 2, b.y),
      pt(b.x + b.width, b.y + b.height / 2),
      pt(b.x + b.width / 2, b.y + b.height),
      pt(b.x, b.y + b.height / 2),
    ],
  }
}
const cache = new WeakMap<object, Map<number, Bounds>>()
export function alphaRect(
  w: number,
  h: number,
  read: (x: number, y: number) => number,
  min: number,
) {
  let x = w,
    y = h,
    r = 0,
    b = 0
  for (let row = 0; row < h; row++)
    for (let col = 0; col < w; col++) {
      if (read(col, row) < min) continue
      x = Math.min(x, col)
      y = Math.min(y, row)
      r = Math.max(r, col + 1)
      b = row + 1
    }
  return { x, y, width: Math.max(0, r - x), height: Math.max(0, b - y) }
}
function pixels(l: Layer) {
  const source = resources.get(l.resourceId!),
    sample = sampler(source)
  const mask = l.pasteMask && l.pasteMask.enabled !== false && coverage(inDocument(l, l.pasteMask)),
    m = matrix(l)
  const alpha = (x: number, y: number) => {
    const a = sample.alpha(x, y)
    if (!mask || !a) return a
    const p = project(m, pt(x + 0.5, y + 0.5))
    return a * mask(p.x, p.y)
  }
  return { source, alpha }
}
export function alphaAt(l: Layer) {
  const { alpha } = pixels(l),
    back = inverse(matrix(l))
  return (p: Point) => {
    const q = project(back, p)
    return q.x >= 0 && q.y >= 0 && q.x < l.width && q.y < l.height
      ? alpha(Math.floor(q.x), Math.floor(q.y)) * l.opacity * l.fillOpacity
      : 0
  }
}
export function layerBox(l: Layer, o: BoxOptions) {
  let quad = corners(l)
  if (o.visible && l.resourceId) {
    const { source, alpha } = pixels(l),
      key = l.pasteMask ? l : source
    const min = o.threshold / (l.opacity * l.fillOpacity)
    if (min > 255) return
    let map = cache.get(key)
    if (!map) cache.set(key, (map = new Map()))
    let box = map.get(min)
    if (!box) {
      box = alphaRect(source.width, source.height, alpha, min)
      if (map.size >= 16) map.clear()
      map.set(min, box)
    }
    if (!nonempty(box)) return
    quad = mapQuad(matrix(l), rect(box, box))
  }
  return styleBox(l, bounds(quad), o)
}
export function styleBox(l: Layer, b: Bounds, o: BoxOptions) {
  if (!(o.effects || o.stroke) || !l.style?.enabled) return b
  const halo = overflow({
    ...l.style,
    effects: l.style.effects.filter((e) => (e.type === 'stroke' ? o.stroke : o.effects)),
  })
  return halo ? expand(b, halo) : b
}
export interface ObjectBounds {
  id: string
  box: Bounds
  quad: Quad
  anchor: Point
  locked: boolean
  group: boolean
  order: number
}
export interface Item extends ObjectBounds {
  roots: Layer[]
  members: Layer[]
  canTransform: boolean
}
export function branchBox(
  tree: LayerTree,
  l: Layer,
  o: BoxOptions,
  visible = false,
): Bounds | undefined {
  if ((visible || o.visible) && (!tree.visible(l) || !l.opacity)) return
  if (l.type !== 'group') return l.resourceId ? layerBox(l, o) : undefined
  const box = unionBounds(
    tree
      .list(l.id)
      .map((c) => branchBox(tree, c, o, visible))
      .filter((b): b is Bounds => !!b),
  )
  return nonempty(box) ? styleBox(l, box, o) : undefined
}
export function objects(
  state: EditState,
  o: BoxOptions = plain,
  transform = false,
  children = false,
) {
  const { doc, selected, independent } = state,
    tree = new LayerTree(doc.layers)
  let ids = selected
  if (children) {
    const group = tree.roots(ids)
    if (group.length !== 1 || group[0]?.type !== 'group') throw Error('alGroupNeeded')
    ids = tree.list(group[0].id).map((l) => l.id)
  } else if (!o.single)
    ids = tree.roots(ids).flatMap((r) =>
      tree
        .branch(r)
        .filter((l) => l.resourceId)
        .map((l) => l.id),
    )
  const links = linkIndex(doc.links)
  const clusters = new Map<string, Layer[]>()
  for (const root of resolveLinks(tree, ids, doc.links, independent, transform)) {
    const link = links.get(root.id)
    const key =
      link?.enabled && !independent?.includes(link.id) && !(transform && link.policy === 'move')
        ? link.id
        : root.id
    if (!clusters.has(key)) clusters.set(key, [])
    clusters.get(key)!.push(root)
  }
  const items: Item[] = []
  for (const roots of clusters.values()) {
    const branch = roots.flatMap((l) => tree.branch(l)),
      members = branch.filter((l) => l.resourceId)
    if (!members.length) continue
    const box = unionBounds(roots.map((l) => branchBox(tree, l, o)).filter((b): b is Bounds => !!b))
    if (!nonempty(box)) continue
    const single = members.length === 1 ? members[0] : undefined
    items.push({
      roots,
      members,
      id: roots[0]!.id,
      order: items.length,
      box,
      quad: single ? corners(single) : rect(box, box),
      anchor: single?.pivot ?? middle(box),
      group: roots.length > 1 || roots[0]!.type === 'group',
      locked: branch.some((l) => !tree.allowed(l, 'position')),
      canTransform: branch.every((l) => tree.allowed(l, 'transform')),
    })
  }
  return { tree, items }
}
export function contains(i: Item, id?: string) {
  return i.members.some((l) => l.id === id) || i.roots.some((l) => l.id === id)
}
