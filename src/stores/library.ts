import { create } from 'zustand'
import { vault } from '../engines/library/vault'
import { catalog, initial, numbered, recent, type Catalog } from '../engines/library/catalog'
import {
  blank,
  definition,
  slots,
  type Loaded,
  type Asset,
  type Assets,
  type Brush,
} from '../engines/library/definition'
import { builtins } from '../engines/library/collection'
import { type Options } from '../engines/brush/dynamics'
import { configure, current } from './dynamics'
import { activeTool, profile, modify, switchTool, useDrawing } from './drawing'
import { ink, useBrush } from './brush'
import { useWorkspace } from './workspace'
export type Page = 'browse' | 'create' | 'pattern' | 'import' | 'layer' | 'selection'
export const useLibrary = create(() => ({
  data: initial(),
  ready: false,
  working: false,
  error: '',
  page: undefined as Page | undefined,
  active: undefined as Loaded | undefined,
}))
export const library = useLibrary.getState,
  patch = useLibrary.setState
let loading: Promise<void> | undefined
export function initialize() {
  if (!loading)
    loading = vault
      .load()
      .then((data) => {
        patch({ data, ready: true, ...(vault.recovered ? { error: 'recovered' } : {}) })
      })
      .catch(() => {
        patch({ error: 'storage', ready: false })
        loading = undefined
      })
  return loading
}
export function openLibrary(page: Page = 'browse') {
  patch({ page, error: '' })
  void initialize()
}
export async function persist(
  changes: Partial<Catalog>,
  added: Asset[] = [],
  signal?: AbortSignal,
) {
  const { working, ready, data, active } = library()
  if (!ready || working) return false
  patch({ working: true, error: '' })
  try {
    const v = catalog.parse({ ...data, ...changes })
    // Preserve stable brush identities when only a filter or recent list changed.
    if (!changes.items) v.items = data.items
    await vault.write(data, v, added, signal)
    const b = v.items.find((b) => b.id === active?.brush.id)
    patch({
      data: v,
      active: b && active && b.revision === active.brush.revision ? active : undefined,
    })
    return true
  } catch (e) {
    if (!signal?.aborted) patch({ error: e instanceof DOMException ? 'storage' : 'invalid' })
    return false
  } finally {
    patch({ working: false })
  }
}
export function style(tool = activeTool()) {
  const a = library().active
  if (!a || a.brush.tool !== tool) return
  return { ...a, background: ink('background') }
}
export function strokeOptions(opts: Options) {
  const a = style()
  if (!a || !a.brush.useCurve) return opts
  const { points, curve } = a.brush.pressure
  return { ...opts, pressure: { ...opts.pressure, points, curve } }
}
export function draft(): Loaded {
  const o = style(),
    tool = activeTool()
  const brush = o
    ? { ...o.brush }
    : { ...blank(), tool: tool === 'pencil' || tool === 'eraser' ? tool : ('brush' as const) }
  brush.settings = profile(brush.tool)
  brush.dynamics = current().tools[brush.tool]
  if (!brush.useCurve) brush.pressure = current().pressure
  return { brush, assets: o?.assets ?? {} }
}
export async function activate(b: Brush, close = true) {
  if (library().working) return
  const page = library().page
  try {
    const assets = await vault.assets(b)
    const { data } = library()
    if (
      library().page !== page ||
      !data.items.some((v) => v.id === b.id && v.revision === b.revision)
    )
      return
    switchTool(b.tool)
    modify(b.settings, b.tool)
    configure(b.dynamics, b.tool)
    if (
      ![
        'stamp',
        'healing',
        'spotHealing',
        'rtDodge',
        'rtBurn',
        'rtSponge',
        'fbBlur',
        'fbSharpen',
        'fbSmudge',
      ].includes(useWorkspace.getState().tool) ||
      b.tool !== 'brush'
    )
      useWorkspace.getState().selectTool('brush')
    patch({ active: { brush: b, assets }, error: '', page: close ? undefined : page })
    await persist({ recent: recent(data, b.id) })
  } catch {
    patch({ error: 'missing' })
  }
}
export async function saveBrush(b: Brush, assets: Assets, use = false) {
  const { items } = library().data,
    old = items.find((v) => v.id === b.id)
  if (old?.builtIn) return false
  const next = definition.parse({
    ...b,
    name: numbered(
      items.filter((v) => v.id !== b.id),
      b.name,
    ),
    revision: (old?.revision ?? 0) + 1,
    updatedAt: Date.now(),
    assets: Object.fromEntries(slots.filter((k) => assets[k]).map((k) => [k, assets[k]!.id])),
  })
  if (
    !(await persist(
      { items: old ? items.map((v) => (v === old ? next : v)) : [next, ...items] },
      Object.values(assets),
    ))
  )
    return false
  if (use) await activate(next)
  return true
}
export function restore(b: Brush) {
  const original = builtins.find((v) => v.id === b.id)
  if (original)
    return persist({
      items: library().data.items.map((v) =>
        v.id === b.id ? { ...original, revision: b.revision + 1 } : v,
      ),
    })
}
export function clearStyle() {
  if (library().active) patch({ active: undefined })
}
useBrush.subscribe((s, p) => {
  if (s.current && s.settings !== p.settings) clearStyle()
})
useDrawing.subscribe((s, p) => {
  if (s.selected && s.selected !== p.selected) clearStyle()
})
