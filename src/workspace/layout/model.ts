import { z } from 'zod'
export const panelIds = [
  'vxPaths',
  'channels',
  'luPanel',
  'layers',
  'history',
  'navigator',
  'properties',
  'color',
  'swatches',
  'diagnostics',
  'historyDiagnostics',
  'layerComps',
  'layerDiagnostics',
  'alPanel',
  'precInfo',
  'guideManager',
  'clPanel',
  'hlPanel',
  'ptPanel',
  'rtPanel',
  'fbPanel',
  'ajPanel',
] as const
export type PanelId = (typeof panelIds)[number]
export const sides = ['left', 'right', 'top', 'bottom'] as const
export type Side = (typeof sides)[number]
export const presets = [
  'essentials',
  'photography',
  'painting',
  'design',
  'gameArt',
  'minimal',
] as const
export type Preset = (typeof presets)[number]
export const scales = [80, 90, 100, 110, 125, 150, 175, 200]
export const themes = ['darkest', 'dark', 'mediumGray', 'light'] as const
export const toolIds = [
  'move',
  'marquee',
  'lasso',
  'object',
  'crop',
  'eyedropper',
  'healing',
  'brush',
  'stamp',
  'eraser',
  'gradient',
  'blur',
  'dodge',
  'pen',
  'type',
  'shape',
  'hand',
  'zoom',
] as const
export type ToolId = (typeof toolIds)[number]
export const toolbarDefaults = () =>
  toolIds.map((id) => ({
    id,
    visible: true,
    breakBefore: id === 'healing' || id === 'pen' || id === 'hand',
  }))
const uuid = z.uuid(),
  panel = z.enum(panelIds),
  bool = z.boolean(),
  positive = z.number().min(32).max(8192)
const hex = z.string().regex(/^#[a-f0-9]{6}$/i)
export const groups = z.strictObject({
  id: uuid,
  kind: z.literal('tabs'),
  tabs: z.array(panel).min(1).max(panelIds.length),
  active: panel,
  collapsed: bool,
})
export type Group = z.infer<typeof groups>
export type Split = { id: string; kind: 'row' | 'column'; ratio: number; first: Node; second: Node }
export type Node = Group | Split
const node: z.ZodType<Node> = z.lazy(() =>
  z.union([
    groups,
    z.strictObject({
      id: uuid,
      kind: z.enum(['row', 'column']),
      ratio: z.number().min(0.05).max(0.95),
      first: node,
      second: node,
    }),
  ]),
)
const region = z.strictObject({ id: uuid, child: node.nullable(), size: positive, compact: bool })
const frame = z.strictObject({
  x: z.number().min(-16384).max(16384),
  y: z.number().min(-16384).max(16384),
  width: positive,
  height: positive,
})
const floating = z.strictObject({ group: groups, frame, maximized: bool, previous: z.enum(sides) })
export type Floating = z.infer<typeof floating>
export type Rect = z.infer<typeof frame>
export const nameRule = z
  .string()
  .trim()
  .min(1)
  .max(54)
  .regex(/^[^<>\\/\p{Cc}]+$/u)
const appearance = z.strictObject({
  scale: z.number().refine((n) => scales.includes(n)),
  theme: z.enum(themes),
  accent: hex,
  panelColor: hex.nullable(),
  borders: bool,
  icons: bool,
  compact: bool,
  font: z.int().min(11).max(16),
})
const tool = z.strictObject({ id: z.enum(toolIds), visible: bool, breakBefore: bool })
const config = z.strictObject({
  id: z.union([uuid, z.enum(presets)]),
  name: nameRule,
  preset: z.enum(presets),
  type: z.enum(['preset', 'custom']),
  schemaVersion: z.literal('1.0.0'),
  createdAt: z.int().nonnegative(),
  modifiedAt: z.int().nonnegative(),
  root: z.strictObject({
    id: uuid,
    kind: z.literal('root'),
    document: z.strictObject({ id: uuid, kind: z.literal('document') }),
    docks: z.strictObject({ left: region, right: region, top: region, bottom: region }),
  }),
  floats: z.array(floating).max(panelIds.length),
  last: z.partialRecord(panel, z.enum(sides)),
  chrome: z.strictObject({ tools: bool, optionsBar: bool, statusBar: bool, documentTabs: bool }),
  toolbar: z.array(tool).length(toolIds.length),
  columns: z.enum(['single', 'double', 'compact']),
  appearance,
})
export type Layout = z.infer<typeof config>
export type Region = Layout['root']['docks'][Side]
export type Appearance = Layout['appearance']
export const newId = () => crypto.randomUUID()
export function group(...tabs: PanelId[]): Group {
  return { id: newId(), kind: 'tabs', tabs, active: tabs[0]!, collapsed: false }
}
export function split(first: Node, second: Node, kind: Split['kind'], ratio = 0.5): Split {
  return { id: newId(), first, second, kind, ratio }
}
export function groupsOf(node: Node | null): Group[] {
  return !node
    ? []
    : node.kind === 'tabs'
      ? [node]
      : [...groupsOf(node.first), ...groupsOf(node.second)]
}
export function locations(l: Layout) {
  const items: { group: Group; side: Side; floating?: Floating }[] = []
  for (const side of sides)
    for (const group of groupsOf(l.root.docks[side].child)) items.push({ group, side })
  for (const f of l.floats) items.push({ group: f.group, side: f.previous, floating: f })
  return items
}
export function locate(l: Layout, p: PanelId) {
  return locations(l).find((i) => i.group.tabs.includes(p))
}
export function ensure(v: unknown): asserts v {
  if (!v) throw new Error('invalidWorkspace')
}
export function validate(value: unknown): Layout {
  const seen = new Set<object>()
  function checkDepth(v: unknown, depth = 0) {
    if (!v || typeof v !== 'object') return
    ensure(depth <= 14 && seen.size < 140 && !seen.has(v))
    seen.add(v)
    for (const child of Object.values(v)) checkDepth(child, depth + 1)
  }
  checkDepth(value)
  const l = config.parse(value)
  ensure(l.type === 'custom' ? z.uuid().safeParse(l.id).success : l.id === l.preset)
  const ids = new Set<string>(),
    panels = new Set<string>()
  const register = (id: string) => {
    ensure(!ids.has(id))
    ids.add(id)
    ensure(ids.size <= 40)
  }
  register(l.root.id)
  register(l.root.document.id)
  function walk(n: Node) {
    register(n.id)
    if (n.kind === 'tabs') {
      ensure(n.tabs.includes(n.active))
      for (const p of n.tabs) {
        ensure(!panels.has(p))
        panels.add(p)
      }
    } else {
      walk(n.first)
      walk(n.second)
    }
  }
  for (const r of Object.values(l.root.docks)) {
    register(r.id)
    if (r.child) walk(r.child)
  }
  for (const f of l.floats) walk(f.group)
  ensure(
    new Set(l.toolbar.map((t) => t.id)).size === toolIds.length &&
      l.toolbar.some((t) => t.visible && (t.id === 'zoom' || t.id === 'hand')),
  )
  return l
}
export function preset(key: Preset = 'essentials'): Layout {
  const region = (size: number): Region => ({ id: newId(), size, compact: false, child: null })
  const docks = { left: region(270), right: region(288), top: region(180), bottom: region(220) }
  const right = docks.right
  right.child = split(
    group('navigator', 'color', 'swatches'),
    group('layers', 'history', 'properties', 'channels', 'vxPaths', 'luPanel'),
    'column',
    0.34,
  )
  switch (key) {
    case 'photography':
      right.child = split(
        group('navigator', 'properties', 'color'),
        group('layers', 'history'),
        'column',
        0.42,
      )
      right.size = 264
      break
    case 'painting':
      right.child = split(
        group('color', 'swatches'),
        group('layers', 'navigator', 'history'),
        'column',
        0.32,
      )
      break
    case 'design':
      right.child = split(
        group('properties', 'color', 'swatches'),
        group('layers', 'history'),
        'column',
        0.39,
      )
      break
    case 'gameArt':
      right.child = split(
        group('navigator', 'properties'),
        group('layers', 'color', 'history'),
        'column',
        0.3,
      )
      right.size = 268
      break
    case 'minimal':
      right.compact = true
      break
  }
  const minimal = key === 'minimal',
    now = Date.now()
  return {
    id: key,
    preset: key,
    type: 'preset',
    name: key,
    schemaVersion: '1.0.0',
    createdAt: now,
    modifiedAt: now,
    root: { id: newId(), kind: 'root', document: { id: newId(), kind: 'document' }, docks },
    floats: [],
    last: {},
    chrome: { optionsBar: !minimal, tools: true, statusBar: true, documentTabs: true },
    columns: minimal ? 'compact' : 'single',
    toolbar: toolbarDefaults().map((t) => ({
      ...t,
      visible: !minimal || t.id === 'hand' || t.id === 'zoom',
    })),
    appearance: {
      scale: 100,
      theme: 'dark',
      accent: '#62b9ff',
      panelColor: null,
      borders: false,
      icons: false,
      compact: false,
      font: 13,
    },
  }
}
