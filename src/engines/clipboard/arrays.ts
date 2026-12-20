import { z } from 'zod'
import type { Bounds } from '../../core/types/geometry'
import {
  translate,
  scale,
  rotate,
  mul,
  around,
  identity,
  inverse,
  type Matrix,
} from '../transform/matrix'
export const types = [
  'advancedDuplicate',
  'stepRepeat',
  'linearArray',
  'gridArray',
  'radialArray',
] as const
export type ArrayType = (typeof types)[number]
const num = z.number().min(-1000000).max(1000000),
  count = z.int().min(1).max(1000)
export const settings = z.strictObject({
  kind: z.enum(types),
  count,
  rows: count,
  columns: count,
  dx: num,
  dy: num,
  gapX: num,
  gapY: num,
  offsetX: num,
  offsetY: num,
  distance: num,
  length: num,
  angle: num,
  scaleX: num,
  scaleY: num,
  centerX: num,
  centerY: num,
  radius: z.number().min(0).max(1e6),
  start: num,
  arc: z.number().min(0).max(360),
  orientation: z.enum(['fixed', 'radial', 'tangent']),
  clockwise: z.boolean(),
  endpoint: z.boolean(),
  distribution: z.enum(['spacing', 'distance', 'gap', 'length', 'total']),
  include: z.boolean(),
  group: z.boolean(),
  links: z.boolean(),
  clipping: z.boolean(),
  local: z.boolean(),
  mode: z.enum(['shared', 'independent', 'regular']),
  names: z.enum(['number', 'prefix', 'cell', 'angle', 'template']),
  prefix: z.string().max(150),
})
export type Settings = z.infer<typeof settings>
export const midpoint = (b: Bounds) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 })
export function defaults(kind: ArrayType, b: Bounds): Settings {
  const p = midpoint(b),
    radius = Math.max(1, Math.round(Math.max(b.width, b.height) * 2.5))
  return {
    kind,
    count:
      kind === 'advancedDuplicate'
        ? 1
        : kind === 'stepRepeat'
          ? 5
          : kind === 'linearArray'
            ? 10
            : 12,
    rows: 3,
    columns: 3,
    dx: kind === 'advancedDuplicate' ? 0 : 100,
    dy: 0,
    gapX: 20,
    gapY: 20,
    offsetX: 0,
    offsetY: 0,
    distance: 150,
    length: 900,
    angle: 0,
    scaleX: 100,
    scaleY: 100,
    centerX: p.x - (kind === 'radialArray' ? radius : 0),
    centerY: p.y,
    radius,
    start: 0,
    arc: 360,
    orientation: 'radial',
    clockwise: true,
    endpoint: true,
    distribution: kind === 'gridArray' ? 'gap' : 'spacing',
    include: true,
    group: false,
    links: true,
    clipping: true,
    local: false,
    mode: 'shared',
    names: 'number',
    prefix: '',
  }
}
export function power(m: Matrix, n: number): Matrix {
  if (!Number.isSafeInteger(n) || n < 0 || n > 1000) throw Error('tooLarge')
  let a = identity
  while (n) {
    if (n % 2) a = mul(a, m)
    m = mul(m, m)
    n = Math.floor(n / 2)
  }
  return a
}
export function angleAt(s: Settings, i: number) {
  const steps = s.arc === 360 || !s.endpoint ? s.count : Math.max(1, s.count - 1)
  return s.start + ((s.clockwise ? 1 : -1) * i * s.arc) / steps
}
export function positions(options: Settings, b: Bounds, basis = identity) {
  const s = settings.parse(options),
    origin = midpoint(b),
    p = { x: s.centerX, y: s.centerY }
  const delta = mul(
    translate(s.dx, s.dy),
    around(
      s.local ? { x: 0, y: 0 } : p,
      mul(rotate(s.angle), scale(s.scaleX / 100, s.scaleY / 100)),
    ),
  )
  const step = s.local ? mul(mul(basis, delta), inverse(basis)) : delta
  const repeat = s.kind === 'stepRepeat' || s.kind === 'advancedDuplicate'
  const n = s.kind === 'gridArray' ? s.rows * s.columns : s.count
  if (n > 1000) throw Error('tooLarge')
  const skip = !repeat && !s.include ? 1 : 0
  const out = Array.from({ length: n }, (_, j) => {
    const i = j + skip,
      row = Math.floor(j / s.columns),
      col = j % s.columns
    let angle = 0,
      m = identity
    if (repeat) {
      m = power(step, j + 1)
      angle = (j + 1) * s.angle
    }
    if (s.kind === 'gridArray') {
      const x =
        s.distribution === 'total'
          ? (s.dx - b.width) / Math.max(1, s.columns - 1)
          : s.distribution === 'gap'
            ? b.width + s.gapX
            : s.dx
      const y =
        s.distribution === 'total'
          ? (s.dy - b.height) / Math.max(1, s.rows - 1)
          : s.distribution === 'gap'
            ? b.height + s.gapY
            : s.dy
      m = translate(col * x + (row % 2) * s.offsetX + skip * x, row * y + (col % 2) * s.offsetY)
    }
    if (s.kind === 'linearArray') {
      const radians = (s.angle * Math.PI) / 180,
        c = Math.cos(radians),
        v = Math.sin(radians)
      const distance =
        s.distribution === 'length'
          ? s.length / Math.max(1, s.count - 1 + skip)
          : s.distribution === 'gap'
            ? Math.abs(c) * b.width + Math.abs(v) * b.height + s.gapX
            : s.distance
      m =
        s.distribution === 'spacing'
          ? translate(i * s.dx, i * s.dy)
          : translate(i * c * distance, i * v * distance)
    }
    if (s.kind === 'radialArray') {
      angle = angleAt(s, j)
      const r = (angle * Math.PI) / 180
      m = mul(
        translate(p.x + s.radius * Math.cos(r) - origin.x, p.y + s.radius * Math.sin(r) - origin.y),
        around(
          origin,
          rotate(s.orientation === 'fixed' ? 0 : angle + (s.orientation === 'tangent' ? 90 : 0)),
        ),
      )
    }
    return { m, angle, row, col, index: j, original: !repeat && s.include && j === 0 }
  })
  return out
}
export type Slot = ReturnType<typeof positions>[number]
export function formatName(s: Settings, slot: Slot, name: string) {
  const num = String(slot.index + 1).padStart(3, '0'),
    r = String(slot.row + 1).padStart(2, '0'),
    c = String(slot.col + 1).padStart(2, '0'),
    angle = String(+slot.angle.toFixed(3))
  const prefix = s.prefix.trim() || name
  if (s.kind === 'advancedDuplicate' && s.count === 1 && s.prefix.trim() && s.names === 'prefix')
    return s.prefix.trim()
  const value =
    s.names === 'cell'
      ? prefix + '_R' + r + '_C' + c
      : s.names === 'angle'
        ? prefix + '_' + angle + '°'
        : s.names === 'template'
          ? prefix
              .replaceAll('{n}', num)
              .replaceAll('{row}', r)
              .replaceAll('{col}', c)
              .replaceAll('{angle}', angle)
              .replaceAll('{name}', () => name)
          : (s.names === 'prefix' ? prefix : name) + '_' + num
  return (value.trim() || name).slice(0, 255)
}
export function presets(b: Bounds) {
  const linear = defaults('linearArray', b),
    grid = defaults('gridArray', b),
    radial = defaults('radialArray', b)
  const list: { name: string; value: Settings }[] = []
  function add(name: string, base: Settings, patch: Partial<Settings>) {
    list.push({ name, value: { ...base, ...patch } })
  }
  add('Horizontal Icons', linear, { dx: b.width + 12 })
  add('Vertical Menu', linear, { dx: 0, dy: b.height + 8, count: 6 })
  add('Equal Spacing', linear, { distribution: 'length', length: b.width * 12 })
  add('Diagonal Steps', linear, { angle: 45, distribution: 'gap' })
  add('Progressive Scale', defaults('stepRepeat', b), {
    scaleX: 110,
    scaleY: 110,
    dx: b.width * 1.25,
  })
  for (const n of [3, 5, 10]) add(n + ' × ' + n + ' Grid', grid, { columns: n, rows: n })
  add('Inventory Grid', grid, { columns: 8, rows: 5, gapX: 6, gapY: 6 })
  add('Brick Pattern', grid, { columns: 8, rows: 6, gapX: 2, gapY: 2, offsetX: b.width / 2 + 1 })
  add('Window Layout', grid, { columns: 10, rows: 8 })
  add('Contact Sheet', grid, { columns: 4, rows: 5, gapY: 36 })
  for (const [name, count] of [
    ['Clock 12', 12],
    ['Compass 8', 8],
    ['Jewelry 24', 24],
    ['Jewelry 36', 36],
    ['Sunburst 32', 32],
    ['Magic Circle 16', 16],
    ['Half Circle', 9],
    ['Circular Logo', 14],
  ] as const) {
    const radius = (Math.max(b.width, b.height) * (count + 1)) / 6
    add(name, radial, {
      count,
      radius,
      centerX: midpoint(b).x - radius,
      arc: name === 'Half Circle' ? 180 : 360,
      orientation: name === 'Circular Logo' ? 'tangent' : 'radial',
    })
  }
  return list
}
