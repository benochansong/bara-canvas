import { mapStack } from '../filters/model'
import { pointWeight } from '../vector/raster'
import { mapVector } from '../vector/model'
import { mapMask, coverage, inDocument } from '../clipboard/mask'
import { scaled } from '../styles/model'
import { resolveLinks, motionSets } from '../../core/layer/links'
import type { EditState } from '../../core/commands/layers'
import type { Layer } from '../../core/layer/model'
import { LayerTree } from '../../core/layer/tree'
import type { Bounds, Point } from '../../core/types/geometry'
import { resources } from '../../services/resources'
import { sampler } from './sampling'
import {
  bounds,
  corners,
  guard,
  inverse,
  mapQuad,
  matrix,
  project,
  rect,
  transformed,
  translate,
  type Matrix,
  type Quad,
} from './matrix'
export function hits(
  layers: Layer[],
  p: Point,
  threshold = 1,
  groups = false,
  read = (l: Layer, local: Point) => sampler(resources.get(l.resourceId!)).alpha(local.x, local.y),
) {
  const tree = new LayerTree(layers),
    result = new Set<Layer>()
  const memo = new Map<string, number>()
  const weight = (l: Layer) =>
    pointWeight(l, p) *
    (l.pasteMask && l.pasteMask.enabled !== false
      ? coverage(inDocument(l, l.pasteMask))(p.x, p.y)
      : 1)
  function alpha(l: Layer): number {
    if (!l.visible) return 0
    if (memo.has(l.id)) return memo.get(l.id)!
    let a = 0
    if (l.type === 'group') {
      for (const child of tree.list(l.id)) if (!child.clip) a += alpha(child) * (1 - a)
    } else {
      const local = project(inverse(matrix(l)), p)
      if (local.x >= 0 && local.y >= 0 && local.x < l.width && local.y < l.height)
        a = l.resourceId ? read(l, local) / 255 : l.type === 'background' && l.color ? 1 : 0
    }
    a *= l.fillOpacity * l.opacity * weight(l)
    memo.set(l.id, a)
    return a
  }
  function effective(l: Layer) {
    let a = alpha(l)
    for (const n of [l, ...tree.ancestors(l)]) {
      if (n !== l) a *= n.fillOpacity * n.opacity * weight(n)
      if (n.clip) a *= alpha(tree.get(n.clip.base))
    }
    return a * 255
  }
  for (const l of layers.slice().reverse()) {
    if (
      !l.resourceId ||
      !tree.visible(l) ||
      [l, ...tree.ancestors(l)].some((n) => n.clipView === 'clippedResult') ||
      !l.opacity ||
      !l.fillOpacity ||
      tree.ancestors(l).some((v) => !v.opacity || !v.fillOpacity)
    )
      continue
    const q = bounds(corners(l))
    if (p.x < q.x || p.y < q.y || p.x > q.x + q.width || p.y > q.y + q.height) continue
    try {
      const local = project(inverse(matrix(l)), p)
      if (
        local.x >= 0 &&
        local.y >= 0 &&
        local.x < l.width &&
        local.y < l.height &&
        effective(l) > 0 &&
        effective(l) >= threshold
      )
        result.add(groups ? (tree.ancestors(l).at(-1) ?? l) : l)
    } catch {
      continue
    }
  }
  return Array.from(result)
}
export function targets({ doc, selected, independent }: EditState, transform = false) {
  const tree = new LayerTree(doc.layers)
  const roots = resolveLinks(tree, selected, doc.links, independent, transform)
  const leaves = roots.flatMap((r) => tree.branch(r)).filter((l) => l.resourceId)
  const allowed =
    !!leaves.length &&
    roots.every(
      (r) =>
        tree.branch(r).every((l) => tree.allowed(l, 'position')) &&
        tree.branch(r).some((l) => l.resourceId),
    )
  const ids = new Set(leaves.map((l) => l.id))
  const area = bounds(leaves.flatMap(corners))
  const quad: Quad = leaves.length === 1 ? corners(leaves[0]!) : rect(area, area)
  return {
    tree,
    roots,
    leaves,
    ids,
    allowed,
    canTransform: allowed && leaves.every((l) => tree.allowed(l, 'transform')),
    area,
    quad,
  }
}
export const linkStats = { lastMs: 0 }
export function applyMatrix(
  state: EditState,
  m: Matrix,
  pivot?: Point,
  quality?: Layer['interpolation'],
  transform?: boolean,
): EditState {
  const start = performance.now()
  const changing = !!(
    m[0] !== 1 ||
    m[4] !== 1 ||
    m[8] !== 1 ||
    m[1] ||
    m[3] ||
    m[6] ||
    m[7] ||
    quality ||
    pivot
  )
  const { allowed, ids, leaves, canTransform, roots, tree } = targets(state, transform ?? changing)
  if (
    !canTransform &&
    (m[0] !== 1 || m[4] !== 1 || m[8] !== 1 || m[1] || m[3] || m[6] || m[7] || quality)
  )
    throw Error('lockedTransform')
  if (!allowed) throw Error('lockedTransform')
  const groups = new Set(
    roots
      .flatMap((root) => tree.branch(root))
      .filter(
        (l) =>
          (l.type === 'group' || l.type === 'adjustment') &&
          (l.pasteMask?.linked || l.vectorMask?.linked || !!l.filterStack),
      ),
  )
  const layers = state.doc.layers.map((l) => {
    if (groups.has(l))
      return {
        ...l,
        ...(l.filterStack ? { filterStack: mapStack(l.filterStack, m) } : {}),
        pasteMask: l.pasteMask?.linked ? mapMask(l.pasteMask, m) : l.pasteMask,
        vectorMask: l.vectorMask?.linked ? mapVector(l.vectorMask, m) : l.vectorMask,
        thumbnailRevision: l.thumbnailRevision + 1,
      }
    if (!ids.has(l.id)) return l
    const next = transformed(l, m, leaves.length === 1 ? pivot : undefined)
    if (l.style?.withGeometry && changing)
      next.style = scaled(l.style, Math.sqrt(Math.abs(m[0] * m[4] - m[1] * m[3])))
    if (quality) next.interpolation = quality
    return next
  })
  if (state.doc.links?.length && leaves.length > 1) linkStats.lastMs = performance.now() - start
  return { ...state, doc: { ...state.doc, layers } }
}
export function snapTargets(
  state: EditState,
  extra: { x: number[]; y: number[] } = { x: [], y: [] },
) {
  const { tree, ids } = targets(state),
    x = [0, state.doc.width / 2, state.doc.width, ...extra.x],
    y = [0, state.doc.height / 2, state.doc.height, ...extra.y]
  const boxes: Bounds[] = []
  for (const l of tree.layers) {
    if (!tree.visible(l) || !l.opacity || ids.has(l.id)) continue
    const branch = tree.branch(l).filter((i) => i.resourceId && tree.visible(i))
    if (!branch.length || branch.some((i) => ids.has(i.id))) continue
    const box = bounds(branch.flatMap(corners))
    boxes.push(box)
    for (const axis of ['x', 'y'] as const) {
      const w = axis === 'x' ? box.width : box.height
      ;(axis === 'x' ? x : y).push(box[axis], box[axis] + w / 2, box[axis] + w)
    }
  }
  return { x, y, boxes }
}
export function snap(
  box: Bounds,
  candidates: ReturnType<typeof snapTargets>,
  zoom: number,
  tolerance = 6,
  pixel = false,
) {
  const result = { x: 0, y: 0 },
    guides: Partial<Point> = {}
  for (const axis of ['x', 'y'] as const) {
    const w = axis === 'x' ? box.width : box.height
    let best = Infinity
    for (const v of candidates[axis])
      for (const f of [0, 0.5, 1]) {
        const d = v - box[axis] - f * w
        if (Math.abs(d) * zoom <= tolerance && Math.abs(d) < Math.abs(best)) {
          best = d
          guides[axis] = v
        }
      }
    const round = Math.round(box[axis]) - box[axis]
    result[axis] = isFinite(best) ? best : pixel && Math.abs(round) * zoom <= tolerance ? round : 0
  }
  return { delta: result, guides }
}
export const alignments = [
  'alignLeft',
  'alignCenterX',
  'alignRight',
  'alignTop',
  'alignCenterY',
  'alignBottom',
  'alignBoth',
  'spaceLeft',
  'spaceCenterX',
  'spaceRight',
  'spaceTop',
  'spaceCenterY',
  'spaceBottom',
  'gapX',
  'gapY',
] as const
export type Alignment = (typeof alignments)[number]
export type Relative = 'documentArea' | 'selectionArea' | 'keyLayer'
export function arrange(state: EditState, op: Alignment, relative: Relative, gap?: number) {
  const { tree, roots, area, allowed } = targets(state)
  if (!allowed) throw Error('lockedTransform')
  const index = alignments.indexOf(op)
  const items = motionSets(tree, roots, state.doc.links, state.independent).map((members) => {
    return { members, box: bounds(members.flatMap(corners)), shift: { x: 0, y: 0 } }
  })
  const key =
    items.find(
      (item, i) =>
        item.members.some((l) => l.id === state.doc.activeLayerId) ||
        roots[i]!.id === state.doc.activeLayerId,
    ) ?? items.at(-1)!
  const ref =
    relative === 'documentArea'
      ? { x: 0, y: 0, width: state.doc.width, height: state.doc.height }
      : relative === 'keyLayer'
        ? key.box
        : area
  let overlap = false
  for (const axis of ['x', 'y'] as const) {
    const j = index <= 6 ? index : index - 7
    if (index !== 6 && (index >= 13 ? index === 13 : j < 3) !== (axis === 'x')) continue
    const side = axis === 'x' ? 'width' : 'height'
    const value = (b: Bounds) =>
      b[axis] + b[side] * (index === 6 ? 0.5 : index >= 13 ? 0 : (j % 3) / 2)
    if (index < 7) {
      for (const i of items) i.shift[axis] = value(ref) - value(i.box)
      continue
    }
    guard(items.length >= 3)
    items.sort((a, b) => value(a.box) - value(b.box))
    const first = items[0]!,
      last = items.at(-1)!
    const size = items.reduce((sum, i) => sum + i.box[side], 0)
    const span = value(last.box) - value(first.box)
    const step =
      index < 13
        ? span / (items.length - 1)
        : (gap ?? (span + last.box[side] - size) / (items.length - 1))
    if (index >= 13 && step < 0) overlap = true
    let cursor = value(first.box)
    for (const i of items) {
      i.shift[axis] = cursor - value(i.box)
      cursor += step + (index >= 13 ? i.box[side] : 0)
    }
    if (relative === 'keyLayer') {
      const offset = key.shift[axis]
      for (const i of items) i.shift[axis] -= offset
    }
  }
  const shifts = new Map(items.flatMap((i) => i.members.map((l) => [l, i.shift] as const)))
  const layers = tree.layers.map((l) => {
    const p = shifts.get(l)
    return p && (p.x || p.y) ? transformed(l, translate(p.x, p.y)) : l
  })
  return { state: { ...state, doc: { ...state.doc, layers } }, overlap }
}
export const projectBounds = (m: Matrix, q: Quad) => bounds(mapQuad(m, q))
