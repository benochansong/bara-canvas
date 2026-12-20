import type { Bounds, Point } from '../../core/types/geometry'
import type { EditState, Action } from '../../core/commands/layers'
import type { Tab } from '../../stores/workspace'
import { plan } from '../../core/layer/operations'
import { printFrames } from '../precision/grid'
import { available, indexed } from '../precision/model'
import { nearest } from '../precision/math'
import { maskBounds } from '../clipboard/mask'
import { alignments, type Alignment } from '../transform/selection'
import {
  pt,
  sub,
  angle,
  translate,
  transformed,
  around,
  rotate,
  scale,
  mul,
  homography,
  decompose,
  guard,
  type Matrix,
} from '../transform/matrix'
import { nonempty, unionBounds } from '../render/regions'
import { scaled } from '../styles/model'
import {
  plain,
  branchBox,
  objects,
  middle,
  contains,
  edge,
  span,
  type Item,
  type BoxOptions,
} from './bounds'
import { collisions, type Axis } from './spatial'
import { curve, distributePath, orbit, type PathSpec, type Orbit } from './path'
export const refs = [
  'alDefault',
  'selectionArea',
  'documentArea',
  'alKey',
  'keyLayer',
  'alParent',
  'precSelection',
  'guideManager',
  'alMargins',
  'precSafe',
  'alCustom',
] as const
export const matches = [
  'alWidth',
  'alHeight',
  'alSize',
  'alRotation',
  'alScale',
  'alPosition',
  'alTransform',
  'alRatio',
] as const
export const actions = [
  'alMove',
  'alRadial',
  'alPath',
  'alAuto',
  'alMatch',
  'alSpace',
  'alDetect',
  'alPixel',
] as const
export type Task = Alignment | (typeof actions)[number]
export type Flow = {
  axis: Axis
  gap: number
  padding: number
  align: 'start' | 'center' | 'end'
  wrap: boolean
  limit: number
}
export type Options = BoxOptions & {
  ref: (typeof refs)[number]
  key?: string
  custom: Bounds
  guide?: string
  inside: boolean
  pixel: boolean
  half: boolean
  direction: 'forward' | 'reverse' | 'center' | 'key'
  gap?: number
  axis: Axis
  copy: boolean
  absolute: boolean
  anchor: number
  position: Point
  orbit: Orbit
  orientation: 'fixed' | 'radial' | 'tangent' | 'normal'
  order: 'stack' | 'angle' | 'spatial'
  path: PathSpec
  start: number
  end: number
  spacing: number
  offset: number
  reverse: boolean
  flow: Flow
  match: (typeof matches)[number]
  proportional: boolean
  local: boolean
  resizeEffects: boolean
  keepAnchor: boolean
  centerAfter: boolean
  clearance: number
  collision: 'box' | 'quad' | 'alpha'
  check: boolean
  unit: 'px' | 'mm' | 'cm' | 'm' | 'in' | 'pt' | 'pc' | '%'
}
export function options(d: { width: number; height: number }): Options {
  const { width: w, height: h } = d,
    center = pt(w / 2, h / 2),
    radius = Math.min(w, h) * 0.35
  return {
    ...plain,
    ref: 'alDefault',
    custom: { x: 0, y: 0, width: w, height: h },
    inside: false,
    pixel: false,
    half: false,
    direction: 'forward',
    axis: 'x',
    absolute: false,
    copy: false,
    position: pt(0, 0),
    anchor: 4,
    unit: 'px',
    orbit: { center, radius, start: 0, end: 360, clockwise: true, distribution: 'equal', step: 15 },
    orientation: 'fixed',
    order: 'stack',
    path: {
      kind: 'bezier',
      points: [
        pt(w * 0.1, h * 0.55),
        pt(w * 0.25, h * 0.05),
        pt(w * 0.75, h * 0.95),
        pt(w * 0.9, h * 0.45),
      ],
      center,
      radius,
      ry: radius * 0.65,
      start: 0,
      end: 360,
      closed: false,
      tolerance: 0.05,
    },
    start: 0,
    end: 0,
    spacing: 0,
    offset: 0,
    reverse: false,
    flow: { axis: 'x', gap: 16, padding: 16, align: 'start', wrap: false, limit: w },
    match: 'alSize',
    proportional: false,
    local: false,
    resizeEffects: false,
    keepAnchor: true,
    centerAfter: false,
    clearance: 0,
    collision: 'box',
    check: true,
  }
}
export function distribute(
  list: Item[],
  axis: Axis,
  f: number,
  gaps: boolean,
  options: Options,
  fixed?: Item,
  frame?: Bounds,
) {
  const width = span(axis),
    sorted = list
      .slice()
      .sort((a, b) => edge(a.box, axis, f) - edge(b.box, axis, f) || a.order - b.order)
  if (sorted.length < (gaps ? 2 : 3)) throw Error('alNeedMore')
  const first = sorted[0]!.box,
    last = sorted.at(-1)!.box,
    n = sorted.length
  const available = frame ?? { ...first, [width]: last[axis] + last[width] - first[axis] }
  const size = sorted.reduce((n, i) => n + i.box[width], 0)
  const start = frame ? frame[axis] + first[width] * f : edge(first, axis, f)
  const end = frame ? frame[axis] + frame[width] - last[width] * (1 - f) : edge(last, axis, f)
  const step = gaps ? (options.gap ?? (available[width] - size) / (n - 1)) : (end - start) / (n - 1)
  const space = available[width] - (size + step * (n - 1))
  const origin =
    available[axis] +
    (options.direction === 'reverse' ? space : options.direction === 'center' ? space / 2 : 0)
  let sum = 0
  const shifts = sorted.map(({ box }, i) => {
    const delta = gaps ? origin + sum + i * step - box[axis] : start + i * step - edge(box, axis, f)
    sum += box[width]
    return delta
  })
  const shift = fixed ? shifts[sorted.indexOf(fixed)]! : 0
  return { step, offsets: new Map(sorted.map((v, i) => [v, shifts[i]! - shift])) }
}
export function flowLayout(items: Item[], o: Flow, box: Bounds) {
  const k = o.axis,
    l = k === 'x' ? 'y' : 'x',
    w = span(k),
    h = span(l)
  guard(o.padding >= 0 && (!o.wrap || o.limit > 2 * o.padding))
  const rows: { items: Item[]; width: number; height: number }[] = []
  for (const item of items) {
    let row = rows.at(-1)
    if (!row || (o.wrap && row.width + o.gap + item.box[w] > o.limit - 2 * o.padding)) {
      row = { items: [], width: 0, height: 0 }
      rows.push(row)
    }
    row.width += item.box[w] + (row.items.length ? o.gap : 0)
    row.height = Math.max(row.height, item.box[h])
    row.items.push(item)
  }
  let y = o.padding
  const targets = new Map<Item, Point>()
  for (const row of rows) {
    let x = o.padding
    for (const item of row.items) {
      const pos = { x: 0, y: 0 }
      pos[k] = box[k] + x
      pos[l] =
        box[l] +
        y +
        (row.height - item.box[h]) * (o.align === 'start' ? 0 : o.align === 'end' ? 1 : 0.5)
      targets.set(item, pos)
      x += item.box[w] + o.gap
    }
    y += row.height + o.gap
  }
  const bounds = {
    ...box,
    [w]: Math.max(...rows.map((v) => v.width)) + 2 * o.padding,
    [h]: y - o.gap + o.padding,
  }
  return { targets, bounds }
}
function matchMatrix(item: Item, key: Item, o: Options) {
  const a = decompose(item.quad),
    b = decompose(key.quad)
  const pivot = o.keepAnchor ? item.anchor : middle(item.box)
  const w = o.local ? a.width : item.box.width,
    h = o.local ? a.height : item.box.height
  const u = o.local ? b.width : key.box.width,
    v = o.local ? b.height : key.box.height
  const dx = key.box.x - item.box.x,
    dy = key.box.y - item.box.y
  if (o.match === 'alPosition') return translate(dx, dy)
  if (o.match === 'alTransform') return homography(item.quad, key.quad)
  if (o.match === 'alRotation') return around(pivot, rotate(b.rotation - a.rotation))
  let x = u / w,
    y = v / h
  if (o.match === 'alWidth') y = o.proportional ? x : 1
  if (o.match === 'alHeight') x = o.proportional ? y : 1
  if (o.match === 'alSize' && o.proportional) x = y = Math.min(x, y)
  if (o.match === 'alRatio') {
    x = (u * h) / v / w
    y = 1
  }
  if (o.match === 'alScale') {
    const src = item.members[0]!,
      dest = key.members[0]!
    guard(key.members.length === 1 && item.members.length === 1)
    x = ((b.width / dest.width) * src.width) / a.width
    y = ((b.height / dest.height) * src.height) / a.height
  }
  guard(Number.isFinite(x + y) && x > 0 && y > 0)
  const local = o.local || o.match === 'alScale'
  const resize = local
    ? mul(rotate(a.rotation), mul(scale(x, y), rotate(-a.rotation)))
    : scale(x, y)
  const m = around(pivot, resize)
  if (!o.centerAfter) return m
  const p = middle(item.box),
    q = middle(key.box)
  return mul(translate(q.x - p.x, q.y - p.y), around(p, resize))
}
export function solve(
  source: EditState & Partial<Pick<Tab, 'selectionMask'>>,
  op: Task,
  o: Options,
) {
  let state: EditState = source
  const { doc } = source,
    s = available(doc)
  const index = alignments.indexOf(op as Alignment),
    regular = index >= 0 && index < 7,
    space = op === 'alSpace' || index >= 13
  const transforms =
    (op === 'alMatch' && o.match !== 'alPosition') ||
    ((op === 'alRadial' || op === 'alPath') && o.orientation !== 'fixed')
  if (op === 'alMove' && o.copy) {
    const after = plan(doc, state.selected, { kind: 'duplicateLayer' })!.after
    state = {
      doc: { ...doc, layers: after.layers, links: after.links, activeLayerId: after.activeLayerId },
      selected: after.selected,
    }
  }
  const { tree, items } = objects(state, o, transforms, op === 'alAuto')
  if (!items.length) throw Error('alNeedMore')
  const all = unionBounds(items.map((i) => i.box)),
    canvas = { x: 0, y: 0, width: doc.width, height: doc.height }
  const active = items.find((i) => contains(i, doc.activeLayerId)),
    key = items.find((i) => contains(i, o.key))
  const ref =
    o.ref === 'alDefault'
      ? key
        ? 'alKey'
        : items.length === 1
          ? 'documentArea'
          : 'selectionArea'
      : o.ref
  const fixed =
    op === 'alMatch' || (o.direction === 'key' && space)
      ? (key ?? active)
      : ref === 'alKey'
        ? key
        : ref === 'keyLayer'
          ? active
          : undefined
  const guide = indexed(s).find((g) => g.id === o.guide) ?? indexed(s).find((g) => g.visible)
  const frames = printFrames(doc, s.print)
  let target: Bounds = all
  if (regular || index >= 7 || space) {
    if (ref === 'documentArea') target = canvas
    if (ref === 'alKey' || ref === 'keyLayer') {
      if (!fixed) throw Error('alSelectKey')
      target = fixed.box
    }
    if (ref === 'alParent') {
      const parents = new Set(items.flatMap((i) => i.roots.map((r) => r.parentId)))
      guard(parents.size === 1)
      const parent = [...parents][0]
      target = parent ? (branchBox(tree, tree.get(parent), o) ?? canvas) : canvas
    }
    if (ref === 'precSelection') {
      if (!source.selectionMask) throw Error('pasteNoSelection')
      target = maskBounds(source.selectionMask)
    }
    if (ref === 'alCustom') target = o.custom
    if (ref === 'alMargins' || ref === 'precSafe') target = frames[ref === 'precSafe' ? 2 : 3]!
    if (ref === 'guideManager' && !guide) throw Error('alNeedGuide')
    guard(nonempty(target))
  }
  const matrices = new Map<Item, Matrix>()
  let type: Action = 'alignLayers',
    negative = false,
    path: Point[] | undefined,
    repeat: Matrix | undefined,
    content: Bounds | undefined
  const unit = o.half ? 0.5 : 1
  function shift(item: Item, d: Point) {
    const b = item.box
    const x = o.pixel ? Math.round((b.x + d.x) / unit) * unit - b.x : d.x
    const y = o.pixel ? Math.round((b.y + d.y) / unit) * unit - b.y : d.y
    if (Math.abs(x) + Math.abs(y) > 1e-10) matrices.set(item, translate(x, y))
  }
  if (regular) {
    for (const item of items) {
      if (item === fixed) continue
      const b = item.box,
        axis = index === 6 ? 'both' : index < 3 ? 'x' : 'y',
        frac = index === 6 ? 0.5 : (index % 3) / 2
      const a = pt(edge(b, 'x', axis === 'x' ? frac : 0.5), edge(b, 'y', axis === 'y' ? frac : 0.5))
      if (ref === 'guideManager') {
        const d = sub(nearest(a, guide!), a)
        if (axis === 'both') shift(item, d)
        else {
          const u = nearest(a, guide!),
            unit = axis === 'x' ? pt(1, 0) : pt(0, 1)
          const along = nearest(pt(a.x + unit.x, a.y + unit.y), guide!)
          const det = 1 - (along[axis] - u[axis])
          if (Math.abs(det) < 1e-9) throw Error('alNeedGuide')
          shift(item, axis === 'x' ? pt(d.x / det, 0) : pt(0, d.y / det))
        }
      } else
        shift(
          item,
          pt(
            axis === 'y' ? 0 : edge(target, 'x', frac) - a.x,
            axis === 'x' ? 0 : edge(target, 'y', frac) - a.y,
          ),
        )
    }
    if (ref === 'guideManager') type = 'alToGuide'
  } else if (space || index >= 7) {
    const k = op === 'alSpace' ? o.axis : [7, 8, 9, 13].includes(index) ? 'x' : 'y'
    const { step, offsets } = distribute(
      items,
      k,
      space ? 0 : ((index - 7) % 3) / 2,
      space,
      o,
      fixed,
      o.inside ? target : undefined,
    )
    negative = space && step < 0
    type = space ? 'alSpace' : 'spaceLayers'
    for (const [item, n] of offsets)
      if (item !== fixed) shift(item, k === 'x' ? pt(n, 0) : pt(0, n))
  } else if (op === 'alMove') {
    const base = pt(
      edge(all, 'x', (o.anchor % 3) / 2),
      edge(all, 'y', Math.floor(o.anchor / 3) / 2),
    )
    const delta = o.absolute ? sub(o.position, base) : o.position
    repeat = translate(delta.x, delta.y)
    type = o.copy ? 'duplicateMove' : 'alMove'
    for (const item of items) shift(item, delta)
  } else if (op === 'alPixel') {
    type = op
    for (const item of items) {
      const a = o.keepAnchor ? item.anchor : item.box
      shift(item, pt(Math.round(a.x / unit) * unit - a.x, Math.round(a.y / unit) * unit - a.y))
    }
  } else if (op === 'alMatch') {
    if (!fixed || items.length < 2) throw Error('alSelectKey')
    type = op
    for (const item of items) if (item !== fixed) matrices.set(item, matchMatrix(item, fixed, o))
  } else if (op === 'alAuto') {
    type = op
    const plan = flowLayout(items, o.flow, all)
    content = plan.bounds
    negative = o.flow.gap < 0
    for (const [i, q] of plan.targets) shift(i, sub(q, i.box))
  } else if (op === 'alRadial' || op === 'alPath') {
    type = op
    const table = op === 'alPath' ? curve(o.path) : undefined
    const point = o.orbit.center
    const order = (v: Item) =>
      o.order === 'angle'
        ? (angle(sub(middle(v.box), point)) + 360) % 360
        : o.order === 'spatial'
          ? v.box.x
          : v.order
    const sorted = items.slice().sort((a, b) => order(a) - order(b) || a.order - b.order)
    const positions = table
      ? distributePath(table, items.length, o.start, o.end, o.spacing, o.offset, o.reverse)
      : orbit(o.orbit, items.length)
    path =
      table?.points ??
      Array.from({ length: 121 }, (_, i) => {
        const a =
          ((o.orbit.start +
            ((o.orbit.clockwise ? 1 : -1) * Math.abs(o.orbit.end - o.orbit.start) * i) / 120) *
            Math.PI) /
          180
        return pt(point.x + o.orbit.radius * Math.cos(a), point.y + o.orbit.radius * Math.sin(a))
      })
    positions.forEach(({ point, degrees }, i) => {
      const item = sorted[i]!,
        c = middle(item.box),
        n = sub(point, c)
      const a =
        o.orientation === 'fixed'
          ? 0
          : degrees +
            (o.orientation === (table ? 'normal' : 'tangent') ? 90 : 0) -
            decompose(item.quad).rotation
      matrices.set(item, mul(translate(n.x, n.y), around(c, rotate(a))))
    })
  }
  const changes = new Map<string, Matrix>()
  for (const [i, m] of matrices) {
    guard(m.every(Number.isFinite))
    if (i.locked || (transforms && !i.canTransform)) throw Error('lockedTransform')
    for (const l of i.members) changes.set(l.id, m)
  }
  const layers = state.doc.layers.map((l) => {
    const m = changes.get(l.id)
    if (!m) return l
    const next = transformed(l, m)
    if (l.style && o.resizeEffects && op === 'alMatch' && tree.allowed(l, 'effects'))
      next.style = scaled(l.style, Math.sqrt(Math.abs(m[0] * m[4] - m[1] * m[3])))
    return next
  })
  const after = { ...state, doc: { ...state.doc, layers } }
  const moved = objects(after, o, transforms, op === 'alAuto').items
  const hits =
    o.check || op === 'alDetect'
      ? collisions(moved, o.clearance, o.collision, o.threshold)
      : { ids: [], count: 0 }
  return {
    after,
    type,
    negative,
    hits,
    items: moved,
    path,
    content,
    repeat,
    changed: changes.size > 0 || layers.length !== doc.layers.length,
  }
}
