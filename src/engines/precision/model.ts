import { geometry } from './math'
import { z } from 'zod'
import type { Size } from '../../core/types/geometry'
export const units = ['px', 'mm', 'cm', 'm', 'in', 'pt', 'pc', '%'] as const
export type Unit = (typeof units)[number]
export const types = [
  'rect',
  'pixel',
  'isometric',
  'polar',
  'perspective',
  'baseline',
  'dot',
  'graph',
  'engineering',
  'icon',
  'typography',
] as const
export const dimensions = [
  'aligned',
  'horizontal',
  'vertical',
  'angular',
  'radius',
  'diameter',
] as const
const num = z.number().min(-1e8).max(1e8),
  positive = z.number().positive().max(1e8),
  point = z.strictObject({ x: num, y: num }),
  id = z.uuid(),
  color = z.string().regex(/^#[0-9a-f]{6}$/i),
  name = z.string().max(128),
  flag = z.boolean(),
  alpha = z.number().min(0).max(1),
  count = z.int().min(1).max(720)
const common = { id, name, color, visible: flag, locked: flag }
export const groupSchema = z.strictObject(common)
export const guideSchema = z.strictObject({
  ...common,
  point,
  angle: z.number().min(0).max(360),
  group: id.optional(),
  tag: z.enum(['guide', 'margin', 'row', 'column', 'bleed', 'safe', 'baseline']),
  reference: name,
  revision: z.int().nonnegative(),
})
export const gridSchema = z.strictObject({
  type: z.enum(types),
  origin: point,
  x: positive.min(0.000001),
  y: positive.min(0.000001),
  unit: z.enum(units),
  major: count,
  divisions: count,
  rotate: num,
  opacity: alpha,
  minorOpacity: alpha,
  color,
  minor: color,
  axisColor: color,
  pattern: z.enum(['solid', 'dashed', 'dotted', 'cross']),
  threshold: z.number().min(1).max(200),
  back: flag,
  axis: positive.min(0.01).max(89.99),
  vertical: flag,
  stretch: positive.min(0.001).max(1000),
  rays: count,
  rings: count,
  start: num,
  end: num,
  labels: flag,
  center: flag,
  angleMajor: count,
  horizon: num,
  left: num,
  right: num,
  points: z.int().min(1).max(3),
  third: point,
})
const dimension = z.strictObject({
  kind: z.enum(dimensions),
  color,
  width: positive.max(32),
  arrow: z.enum(['closed', 'open', 'tick', 'dot']),
  size: positive.max(80),
  font: positive.max(120),
  textColor: color,
  offset: num,
  precision: z.int().min(0).max(8),
  extensions: flag,
  prefix: name,
  suffix: name,
  unit: z.enum(units),
})
const measure = z
  .strictObject({
    id,
    kind: z.enum(['distance', 'angle', 'area']),
    points: z.array(point).min(2).max(256),
    dimension: dimension.optional(),
    direction: z.enum(['interior', 'exterior', 'directed']),
  })
  .refine((m) =>
    m.kind === 'distance'
      ? m.points.length === 2
      : m.kind === 'angle'
        ? m.points.length === 3
        : m.points.length >= 3,
  )
  .refine((m) => {
    if (
      m.dimension &&
      (m.kind === 'area' || (m.kind === 'angle') !== (m.dimension.kind === 'angular'))
    )
      return false
    try {
      geometry(m)
      return true
    } catch {
      return false
    }
  })
const inset = num.min(0)
const print = z.strictObject({
  enabled: flag,
  unit: z.enum(units),
  left: inset,
  right: inset,
  top: inset,
  bottom: inset,
  bleed: inset,
  safe: inset,
  spine: inset,
})
export const precisionSchema = z
  .strictObject({
    version: z.literal(1),
    origin: point,
    unit: z.enum(units),
    guides: z.array(guideSchema).max(4096),
    groups: z.array(groupSchema).max(256),
    grid: gridSchema,
    print,
    mode: z.enum(['pixel', 'print', 'drawing', 'calibrated']),
    numerator: positive,
    denominator: positive,
    mmPerPixel: positive.optional(),
    marks: z.array(measure).max(1024),
  })
  .refine((v) => {
    const ids = [...v.groups, ...v.guides, ...v.marks].map((x) => x.id),
      groups = new Set(v.groups.map((g) => g.id))
    return (
      new Set(ids).size === ids.length &&
      v.guides.every((g) => !g.group || groups.has(g.group)) &&
      (v.mode !== 'calibrated' || !!v.mmPerPixel)
    )
  })
export type Precision = z.infer<typeof precisionSchema>
export type Guide = z.infer<typeof guideSchema>
export type Group = z.infer<typeof groupSchema>
export type Grid = z.infer<typeof gridSchema>
export type Mark = z.infer<typeof measure>
export type Dimension = z.infer<typeof dimension>
export type Print = z.infer<typeof print>
export function defaults({ width: w, height: h }: Size): Precision {
  return {
    version: 1,
    origin: { x: 0, y: 0 },
    unit: 'px',
    guides: [],
    groups: [],
    marks: [],
    mode: 'print',
    numerator: 1,
    denominator: 1,
    print: {
      enabled: false,
      unit: 'mm',
      top: 15,
      left: 15,
      right: 15,
      bottom: 15,
      bleed: 3,
      safe: 3,
      spine: 0,
    },
    grid: {
      type: 'rect',
      origin: { x: 0, y: 0 },
      x: 100,
      y: 100,
      unit: 'px',
      major: 1,
      divisions: 10,
      rotate: 0,
      opacity: 0.35,
      minorOpacity: 0.15,
      color: '#48acf4',
      minor: '#539dd2',
      axisColor: '#ba80ff',
      pattern: 'solid',
      threshold: 4,
      back: false,
      axis: 30,
      vertical: true,
      stretch: 1,
      rays: 24,
      rings: 8,
      start: 0,
      end: 360,
      labels: true,
      center: true,
      angleMajor: 6,
      horizon: h / 3,
      left: -w / 2,
      right: 1.5 * w,
      points: 2,
      third: { x: w / 2, y: -h },
    },
  }
}
export function annotation(kind: Dimension['kind'], unit: Unit): Dimension {
  return {
    kind,
    unit,
    color: '#ffbe55',
    width: 1.5,
    arrow: 'closed',
    size: 8,
    font: 12,
    textColor: '#ffdf9a',
    offset: 24,
    precision: 2,
    extensions: true,
    prefix: kind === 'radius' ? 'R ' : kind === 'diameter' ? 'Ø ' : '',
    suffix: '',
  }
}
export function guide(
  x: number,
  y: number,
  angle: number,
  tag: Guide['tag'] = 'guide',
  color = '#20cbfa',
): Guide {
  return {
    id: crypto.randomUUID(),
    point: { x, y },
    angle,
    tag,
    name: '',
    visible: true,
    locked: false,
    color,
    reference: 'document',
    revision: 1,
  }
}
const cache = new WeakMap<Precision, Guide[]>()
export function indexed(p: Precision) {
  const list = cache.get(p)
  if (list) return list
  const groups = new Map(p.groups.map((g) => [g.id, g]))
  const result = p.guides.map((g) => {
    const owner = g.group && groups.get(g.group)
    return owner
      ? {
          ...g,
          locked: owner.locked || g.locked,
          visible: owner.visible && g.visible,
          color: owner.color,
        }
      : g
  })
  cache.set(p, result)
  return result
}
export const available = (doc: Size & { precision?: Precision }) => doc.precision ?? defaults(doc)
