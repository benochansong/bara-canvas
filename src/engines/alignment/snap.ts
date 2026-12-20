import type { Bounds, Point } from '../../core/types/geometry'
import type { EditState } from '../../core/commands/layers'
import type { Tab } from '../../stores/workspace'
import { expand, intersects, unionBounds } from '../render/regions'
import { maskBounds } from '../clipboard/mask'
import { targets } from '../transform/selection'
import { pt, add, sub, angle, rect, corners, decompose } from '../transform/matrix'
import { available, indexed, type Precision } from '../precision/model'
import { spacing, printFrames, basis, baseline, polarStep, type Sheet } from '../precision/grid'
import { dist, nearest, intersection, direction, along } from '../precision/math'
import type { Prefs } from '../precision/snap'
import type { SnapConfig } from './config'
import { edge, span, middle, branchBox, type ObjectBounds } from './bounds'
import { SpatialIndex, type Axis } from './spatial'
import { angleDelta } from './path'
export type Kind =
  | 'guide'
  | 'intersection'
  | 'edge'
  | 'center'
  | 'corner'
  | 'anchor'
  | 'key'
  | 'canvas'
  | 'grid'
  | 'pixel'
  | 'gap'
  | 'margin'
  | 'selection'
  | 'measurement'
  | 'path'
export type Hint = { from: Point; to: Point; kind: Kind }
export type Candidate = {
  id: string
  kind: Kind
  axis: Axis | 'both'
  target: Point
  source: Point
  delta: Point
  distance: number
  score: number
  weight: number
  box?: Bounds
  hints?: Hint[]
}
export type Hold = { x?: Candidate; y?: Candidate; both?: Candidate }
export type Feedback = { winners: Candidate[]; hints: Hint[]; box: Bounds }
export interface Registry {
  doc: Sheet
  p: Precision
  index: SpatialIndex
  key?: string
  selected: string[]
  origin?: Point
  lines: ReturnType<typeof indexed>
  aux: { box: Bounds; kind: Kind }[]
  rotations: number[]
  path?: Point[]
  moving?: Bounds
}
export function registry(
  state: EditState & Partial<Pick<Tab, 'selectionMask'>>,
  config: SnapConfig,
  prefs: Prefs,
  key?: string,
  selected: string[] = [],
  visible?: Bounds,
  path?: Point[],
): Registry {
  const { tree, ids, roots } = targets(state),
    doc = state.doc,
    p = available(doc)
  const items: ObjectBounds[] = [],
    rotations: number[] = []
  const mode = { ...config, single: true }
  const omit = new Set<string>()
  for (const id of ids) {
    omit.add(id)
    for (const parent of tree.ancestors(tree.get(id))) omit.add(parent.id)
  }
  for (const l of tree.layers) {
    const group = l.type === 'group'
    if (
      omit.has(l.id) ||
      !tree.visible(l) ||
      !l.opacity ||
      l.type === 'background' ||
      (group && !config.group)
    )
      continue
    const locked = !tree.allowed(l, 'position')
    if (!config.locked && locked) continue
    const box = branchBox(tree, l, mode, true)
    if (!box || (visible && !intersects(box, visible))) continue
    const quad = group ? rect(box, box) : corners(l)
    items.push({
      id: l.id,
      box,
      quad,
      locked,
      group,
      order: items.length,
      anchor: l.pivot ?? middle(box),
    })
    if (!group) rotations.push(decompose(quad).rotation)
  }
  const aux: Registry['aux'] = []
  if (config.selection && state.selectionMask)
    aux.push({ box: maskBounds(state.selectionMask), kind: 'selection' })
  if (p.print.enabled && prefs.extras && prefs.guides) {
    const frames = printFrames(doc, p.print)
    if (config.margin) aux.push({ box: frames[3]!, kind: 'margin' })
    if (config.safe) aux.push({ box: frames[2]!, kind: 'margin' })
  }
  const moving = unionBounds(
    roots.map((l) => branchBox(tree, l, mode)).filter((v): v is Bounds => !!v),
  )
  const lines =
    prefs.extras && prefs.guides && config.guides ? indexed(p).filter((g) => g.visible) : []
  const leaf = ids.size === 1 ? tree.get([...ids][0]!) : undefined
  return {
    doc,
    p,
    index: new SpatialIndex(items),
    key,
    selected,
    lines,
    aux,
    rotations,
    path,
    moving,
    origin: leaf?.pivot,
  }
}
type Line = { point: Point; angle: number }
export function lattice(q: Point, d: Sheet, g: Precision['grid']) {
  const points: Point[] = [],
    lines: Line[] = []
  if (g.type === 'perspective') return { points, lines }
  if (g.type === 'polar') {
    const c = g.origin,
      r = dist(q, c),
      pitch = spacing(g, d).x,
      step = polarStep(g)
    points.push(c)
    if (!step || r < 1e-10) return { points, lines }
    const a = angle(sub(q, c)),
      sweep = (((Math.sign(step) * (a - g.start)) % 360) + 360) % 360
    const i = Math.max(0, Math.min(g.rays, Math.round(sweep / Math.abs(step))))
    const spoke = direction(g.start + step * i),
      dr = sub(q, c),
      t = Math.min(pitch * g.rings, Math.max(0, dr.x * spoke.x + dr.y * spoke.y))
    const ring = Math.min(g.rings, Math.round(r / pitch)) * pitch
    points.push(along(c, spoke, ring), along(c, spoke, t))
    if (sweep <= Math.abs(g.end - g.start)) points.push(along(c, direction(a), ring))
    if (i === g.rays) points.push(along(c, direction(g.start), ring))
  } else {
    const m = basis(g, d),
      v = m.local(q),
      x = Math.round(v.x),
      y = Math.round(v.y)
    if (!baseline(g)) {
      points.push(m.at(x, y))
      if (g.type === 'isometric')
        for (const i of [-1, 0, 1])
          for (const j of [-1, 0, 1]) if (i || j) points.push(m.at(x + i, y + j))
      if (g.type !== 'dot') lines.push({ point: m.at(x, 0), angle: angle(m.v) })
    }
    if (g.type !== 'dot') lines.push({ point: m.at(0, y), angle: angle(m.u) })
    if (g.type === 'isometric' && g.vertical)
      lines.push({ point: m.at(Math.round(v.x - v.y), 0), angle: 90 + g.rotate })
  }
  return { points, lines }
}
const axisPoint = (k: Axis, n: number, v: number) => (k === 'x' ? pt(n, v) : pt(v, n))
function arrow(k: Axis, a: number, b: number, level: number, kind: Kind = 'gap'): Hint {
  return { from: axisPoint(k, a, level), to: axisPoint(k, b, level), kind }
}
export function neighbors(b: Bounds, items: ObjectBounds[], k: Axis) {
  const other = k === 'x' ? 'y' : 'x',
    end = edge(b, k, 1)
  const aligned = items.filter(
    (v) => edge(v.box, other, 1) > b[other] && v.box[other] < edge(b, other, 1),
  )
  const left = aligned
    .filter((v) => edge(v.box, k, 1) <= b[k])
    .sort((a, b) => edge(b.box, k, 1) - edge(a.box, k, 1))
  const right = aligned.filter((v) => v.box[k] >= end).sort((a, b) => a.box[k] - b.box[k])
  return { left, right }
}
export function distances(
  b: Bounds,
  items: ObjectBounds[],
  d: Sheet,
  target?: Bounds,
  lines: Line[] = [],
) {
  const out: Hint[] = []
  for (const k of ['x', 'y'] as const) {
    const { left, right } = neighbors(b, items, k),
      other = k === 'x' ? 'y' : 'x'
    const a = target ?? left[0]?.box,
      z = target ?? right[0]?.box,
      l = middle(b)[other]
    if (a && edge(a, k, 1) <= b[k]) out.push(arrow(k, edge(a, k, 1), b[k], l, 'edge'))
    else if (!target) out.push(arrow(k, 0, b[k], l, 'canvas'))
    if (z && z[k] >= edge(b, k, 1)) out.push(arrow(k, edge(b, k, 1), z[k], l, 'edge'))
    else if (!target) out.push(arrow(k, edge(b, k, 1), d[span(k)], l, 'canvas'))
  }
  const c = middle(b)
  if (target) out.push({ from: c, to: middle(target), kind: 'center' })
  const near = lines.map((g) => nearest(c, g)).sort((a, b) => dist(c, a) - dist(c, b))[0]
  if (near) out.push({ from: c, to: near, kind: 'guide' })
  return out
}
export function choose(list: Candidate[], held: Hold, c: SnapConfig) {
  const ranked = list.filter(
    (v) =>
      v.distance <= c.tolerance + 1e-8 ||
      (c.sticky && held[v.axis]?.id === v.id && v.distance < c.release),
  )
  const best: Hold = {}
  const score = (v: Candidate) =>
    v.score - (c.sticky && held[v.axis]?.id === v.id ? c.release * 0.8 : 0)
  for (const v of ranked) {
    const a = best[v.axis]
    if (!a || score(v) < score(a) || (score(v) === score(a) && v.id < a.id)) best[v.axis] = v
  }
  const axes = [best.x, best.y].filter((v): v is Candidate => !!v)
  const coupled =
    best.both && (!axes.length || score(best.both) <= Math.min(...axes.map(score)) + 0.25)
  const winners = coupled ? [best.both!] : axes
  held.x = coupled ? undefined : best.x
  held.y = coupled ? undefined : best.y
  held.both = coupled ? best.both : undefined
  return winners
}
export function resolve(
  b: Bounds,
  r: Registry,
  z: number,
  c: SnapConfig,
  held: Hold = {},
  pivot?: Point,
) {
  const list: Candidate[] = [],
    reach = (c.sticky ? c.release : c.tolerance) / z + 1e-9
  const near = r.index.query(expand(b, Math.max(240 / z, reach)))
  function addHit(
    kind: Kind,
    k: Candidate['axis'],
    source: Point,
    target: Point,
    id: string,
    weight: number,
    box?: Bounds,
    hints?: Hint[],
  ) {
    const delta = sub(target, source),
      distance = dist(source, target) * z
    if (distance > reach * z) return
    const score =
      distance - weight * 0.22 - (kind === 'intersection' ? Math.min(1.25, c.tolerance / 4) : 0)
    list.push({
      kind,
      axis: k,
      delta,
      source,
      target,
      id: kind + k + id,
      distance,
      weight,
      score,
      box,
      hints,
    })
  }
  const center = middle(b)
  for (const k of ['x', 'y'] as const) {
    const other = k === 'x' ? 'y' : 'x',
      height = center[other],
      side = span(k)
    const axis = (
      a: number,
      v: number,
      kind: Kind,
      id: string,
      priority: number,
      box?: Bounds,
      hints?: Hint[],
    ) => addHit(kind, k, axisPoint(k, a, height), axisPoint(k, v, height), id, priority, box, hints)
    for (const f of b[side] ? [0, 0.5, 1] : [0]) {
      const src = edge(b, k, f)
      if (c.canvas) for (const n of [0, 1]) axis(src, r.doc[side] * n, 'canvas', f + '/' + n, 3)
      if (c.canvasCenter) axis(src, r.doc[side] / 2, 'canvas', f + '/center', 4)
      for (const { box, kind } of r.aux)
        for (const t of [0, 0.5, 1])
          axis(src, edge(box, k, t), kind, f + '/' + t + '/' + box.x + box.y, 6, box)
      if (c.edge || c.centers)
        for (const { target, value, f: t } of r.index.axis(k, src, reach)) {
          if (t === 0.5 ? !c.centers : !c.edge) continue
          const key = target.id === r.key
          axis(
            src,
            value,
            key ? 'key' : t === 0.5 ? 'center' : 'edge',
            target.id + '/' + f + '/' + t,
            key ? 9 : c.objectPriority + (t === 0.5 ? 0.5 : 0),
            target.box,
          )
        }
      if (c.pixel && f === 0) {
        const unit = c.half ? 0.5 : 1
        axis(src, Math.round(src / unit) * unit, 'pixel', String(Math.round(src / unit)), 0)
      }
    }
    if (c.spacing && b[side] > 0) {
      const { left, right } = neighbors(b, near, k)
      const a = left[0]?.box,
        d = right[0]?.box
      const gap = (start: number, end: number, from: number, to: number, first: boolean) => {
        const length = end - start,
          x = first ? from + length : to - length - b[side]
        axis(b[k], x, 'gap', start + '-' + end + '-' + x, 6, undefined, [
          arrow(k, start, end, height),
          arrow(k, first ? from : x + b[side], first ? x : to, height),
        ])
      }
      if (a && d) {
        const l = edge(a, k, 1),
          v = (d[k] - l - b[side]) / 2
        axis(b[k], l + v, 'gap', 'middle' + l + '-' + d[k], 6.5, undefined, [
          arrow(k, l, l + v, height),
          arrow(k, d[k] - v, d[k], height),
        ])
      }
      for (const [sideList, first] of [
        [left, true],
        [right, false],
      ] as const) {
        const nearest = sideList[0]?.box
        if (!nearest) continue
        for (let i = 1; i < Math.min(6, sideList.length); i++) {
          const prev = sideList[i - 1]!.box,
            next = sideList[i]!.box
          const start = edge(first ? next : prev, k, 1),
            end = (first ? prev : next)[k]
          if (end >= start) gap(start, end, edge(nearest, k, 1), nearest[k], first)
        }
        if (c.canvas && a && !d) gap(0, a[k], edge(a, k, 1), 0, true)
        if (c.canvas && d && !a) gap(edge(d, k, 1), r.doc[side], 0, d[k], false)
      }
    }
  }
  const sources =
    b.width || b.height ? [...rect(b, b), center, ...(pivot ? [pivot] : [])] : [center]
  const grid = r.p.grid,
    gridEnabled =
      c.grid && (grid.type !== 'polar' || c.polar) && (grid.type !== 'isometric' || c.iso)
  for (const [i, q] of sources.entries()) {
    const both = (p: Point, kind: Kind, id: string, w: number, box?: Bounds) =>
      addHit(kind, 'both', q, p, i + ':' + id, w, box)
    if (c.corners || c.pivot)
      for (const target of near) {
        if (c.pivot && (i >= 4 || sources.length === 1))
          both(target.anchor, 'anchor', target.id, 8, target.box)
        if (c.corners && i < 4)
          for (const [j, p] of rect(target.box, target.box).entries())
            both(p, 'corner', target.id + '/' + j, c.objectPriority + 1, target.box)
      }
    if (c.marks)
      for (const m of r.p.marks)
        for (const [j, p] of m.points.entries()) both(p, 'measurement', m.id + j, 8)
    const close: { g: Line; id: string; weight: number; kind: 'guide' | 'grid' }[] = []
    function line(g: Line, id: string, kind: 'grid' | 'guide', weight: number) {
      const p = nearest(q, g)
      if (dist(p, q) > reach) return
      const k = Math.abs(g.angle % 180) === 90 ? 'x' : g.angle % 180 === 0 ? 'y' : 'both'
      addHit(kind, k, q, p, i + ':' + id, weight)
      if (c.intersection && close.length < 16) close.push({ g, id, weight, kind })
    }
    if (gridEnabled) {
      const latticePoints = lattice(q, r.doc, grid)
      for (const [j, p] of latticePoints.points.entries())
        both(p, 'grid', p.x + ',' + p.y, c.gridPriority + (j === 0 ? 1 : 0))
      for (const [j, g] of latticePoints.lines.entries())
        line(g, j + ':' + g.point.x + ',' + g.point.y, 'grid', c.gridPriority)
    }
    if (c.guides)
      for (const g of r.lines)
        line(g, g.id, 'guide', r.selected.includes(g.id) ? 10 : c.guidePriority)
    if (c.intersection)
      for (let a = 0; a < close.length; a++)
        for (let j = 0; j < a; j++) {
          const l = close[a]!,
            m = close[j]!,
            p = intersection(l.g, m.g)
          if (p && (l.kind === 'guide' || m.kind === 'guide'))
            both(p, 'intersection', l.id + '/' + m.id, Math.max(l.weight, m.weight) + 2)
        }
    if (c.paths && r.path)
      for (let j = 1; j < r.path.length; j++) {
        const a = r.path[j - 1]!,
          b = r.path[j]!,
          p = nearest(q, { point: a, angle: angle(sub(b, a)) })
        if (dist(p, q) <= reach && dist(a, p) + dist(p, b) <= dist(a, b) + 1e-7)
          both(p, 'path', String(j), 6)
      }
  }
  const winners = choose(list, held, c)
  const delta = c.snap ? winners.reduce((p, v) => add(p, v.delta), pt(0, 0)) : pt(0, 0)
  const box = { ...b, ...add(b, delta) },
    guides: Partial<Point> = {}
  if (c.smart)
    for (const w of winners) {
      if (w.axis !== 'y') guides.x = w.target.x
      if (w.axis !== 'x') guides.y = w.target.y
    }
  const gaps = winners.flatMap((v) => v.hints ?? [])
  const hints = c.labels ? [...gaps, ...distances(box, near, r.doc, undefined, r.lines)] : []
  return { delta, guides, feedback: { box, winners, hints }, count: list.length }
}
export function matchingAngle(degrees: number, values: number[], tolerance = 2) {
  const d = values
    .map((value) => angleDelta(value, degrees))
    .filter((v) => Math.abs(v) <= tolerance)
    .sort((a, b) => Math.abs(a) - Math.abs(b))[0]
  return degrees + (d ?? 0)
}
