import { z } from 'zod'
import { guide, units, type Guide, type Grid, type Group, defaults, type Unit } from './model'
import { physicalToDocument as px } from './math'
import type { Size } from '../../core/types/geometry'
const n = z.number().min(0).max(1e6),
  count = z.int().min(0).max(512)
export const layoutSchema = z.strictObject({
  columns: count,
  rows: count,
  gutterX: n,
  gutterY: n,
  width: n,
  height: n,
  top: n,
  left: n,
  bottom: n,
  right: n,
  centerX: z.boolean(),
  centerY: z.boolean(),
  unit: z.enum(units),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  group: z.boolean(),
  clear: z.boolean(),
  special: z.enum(['none', 'cross', 'thirds', 'golden']),
})
export type Layout = z.infer<typeof layoutSchema>
export const layoutBase: Layout = {
  columns: 3,
  rows: 0,
  gutterX: 0,
  gutterY: 0,
  width: 0,
  height: 0,
  top: 0,
  left: 0,
  bottom: 0,
  right: 0,
  centerX: true,
  centerY: true,
  unit: 'px',
  color: '#30ddfb',
  group: true,
  clear: false,
  special: 'none',
}
export function spans(
  length: number,
  start: number,
  end: number,
  count: number,
  gap: number,
  size = 0,
  center = true,
) {
  const free = length - start - end
  if (free <= 0) throw Error('layoutInvalid')
  if (!count) return []
  const width = size || (free - gap * (count - 1)) / count
  const left = free - width * count - gap * (count - 1)
  if (width <= 0 || left < -1e-6) throw Error('layoutInvalid')
  const origin = start + (center ? left / 2 : 0)
  return Array.from({ length: count }, (_, i) => [
    origin + i * (width + gap),
    origin + i * (width + gap) + width,
  ])
}
export function group(name: string, color: string): Group {
  return { id: crypto.randomUUID(), name, color, visible: true, locked: false }
}
export function layout(doc: Size & { resolution: number }, s: Layout, name: string) {
  if (!layoutSchema.safeParse(s).success) throw Error('layoutInvalid')
  const guides: Guide[] = [],
    owner = s.group ? group(name, s.color) : undefined
  const add = (v: number, x: boolean, tag: Guide['tag']) => {
    const g = guide(x ? v : 0, x ? 0 : v, x ? 90 : 0, tag, s.color)
    guides.push({ ...g, group: owner?.id, name: name + ' ' + (guides.length + 1) })
  }
  for (const x of [true, false]) {
    const span = x ? doc.width : doc.height,
      dist = (n: number) => px(n, s.unit, doc.resolution, span)
    if (s.special !== 'none') {
      const ratios =
        s.special === 'cross'
          ? [0.5]
          : s.special === 'thirds'
            ? [1 / 3, 2 / 3]
            : [0.5 * (3 - Math.sqrt(5)), (Math.sqrt(5) - 1) / 2]
      for (const r of ratios) add(r * span, x, 'guide')
      continue
    }
    const start = dist(x ? s.left : s.top),
      end = dist(x ? s.right : s.bottom)
    const list = spans(
      span,
      start,
      end,
      x ? s.columns : s.rows,
      dist(x ? s.gutterX : s.gutterY),
      dist(x ? s.width : s.height),
      x ? s.centerX : s.centerY,
    )
    const lines = new Map<number, number>()
    for (const d of list.flat()) lines.set(Math.round(d * 1e8), d)
    if (start) lines.set(Math.round(start * 1e8), start)
    if (end) lines.set(Math.round((span - end) * 1e8), span - end)
    for (const v of lines.values())
      add(v, x, v === start || v === span - end ? 'margin' : x ? 'column' : 'row')
  }
  if (!guides.length) throw Error('layoutInvalid')
  return { guides, owner }
}
export function layoutPresets() {
  const presets: { name: string; value: Layout }[] = []
  function add(
    name: string,
    columns: number,
    rows = 0,
    margin = 0,
    gutter = 0,
    unit: Unit = '%',
    special: Layout['special'] = 'none',
  ) {
    presets.push({
      name,
      value: {
        ...layoutBase,
        columns,
        rows,
        unit,
        special,
        left: margin,
        right: margin,
        top: margin,
        bottom: margin,
        gutterX: gutter,
        gutterY: gutter,
      },
    })
  }
  add('Center Cross', 0, 0, 0, 0, 'px', 'cross')
  add('Rule of Thirds', 0, 0, 0, 0, 'px', 'thirds')
  add('Golden Ratio', 0, 0, 0, 0, 'px', 'golden')
  ;[2, 3, 4, 6, 12, 16, 24].forEach((n) => add(n + ' Columns', n, 0, 5, 1))
  add('Editorial Layout', 6, 8, 6, 1)
  add('Magazine Layout', 4, 6, 8, 2)
  add('Poster Layout', 3, 5, 4, 1)
  add('Business Card Layout', 2, 2, 3, 1, 'mm')
  add('A4 Print Layout', 3, 0, 15, 5, 'mm')
  add('A3 Print Layout', 4, 0, 20, 5, 'mm')
  add('Presentation 16:9', 16, 9, 4, 0.5)
  add('Mobile UI Layout', 4, 0, 5, 3)
  add('Game HUD Layout', 3, 3, 5, 2)
  add('Square Icon Layout', 8, 8, 10)
  add('Product Catalog', 4, 5, 6, 2)
  add('Architecture Sheet', 12, 8, 3, 1)
  add('Photo Composition', 3, 3)
  add('Social Media Square', 6, 6, 5, 1)
  add('Vertical Video Layout', 3, 6, 8, 2)
  return presets
}
export const polarCounts = [4, 6, 8, 12, 16, 24, 32, 36, 60, 72]
export function gridPresets(doc: Size) {
  const items: { name: string; value: Grid }[] = []
  function add(name: string, x: number, patch: Partial<Grid> = {}) {
    items.push({ name, value: { ...defaults(doc).grid, x, y: x, divisions: 1, ...patch } })
  }
  add('Standard 10px', 10, { major: 5 })
  add('Standard 100px', 100, { divisions: 10 })
  for (const n of [4, 8, 16]) add('UI ' + n + 'px', n, { major: 4 })
  for (const n of [24, 32, 64]) add('Icon ' + n + 'px', n, { type: 'icon', divisions: 4 })
  add('Pixel Art', 1, { type: 'pixel' })
  add('Sprite Sheet', 32, { divisions: 2 })
  for (const n of [1, 5, 10])
    add('Graph Paper ' + n + 'mm', n, { unit: 'mm', type: 'graph', major: 5 })
  add('Engineering 1cm', 1, { unit: 'cm', type: 'engineering', divisions: 10 })
  add('Architecture Grid', 10, { unit: 'mm', type: 'engineering', divisions: 5 })
  add('Isometric 30°', 32, { type: 'isometric' })
  add('Game Isometric 2:1', 32, { type: 'isometric', axis: (Math.atan(0.5) * 180) / Math.PI })
  for (const [name, rays] of [
    ['Jewelry Polar 24', 24],
    ['Clock Polar 12', 12],
    ['Circular Design 36', 36],
  ] as const)
    add(name, Math.max(1, Math.min(doc.width, doc.height) / 16), {
      type: 'polar',
      origin: { x: doc.width / 2, y: doc.height / 2 },
      rays,
    })
  for (const n of [12, 16])
    add('Baseline ' + n + 'pt', n, { type: 'baseline', unit: 'pt', major: 4 })
  add('Dot Grid', 12, { type: 'dot' })
  add('Fine Technical Grid', 1, { unit: 'mm', divisions: 4, type: 'engineering' })
  return items
}
