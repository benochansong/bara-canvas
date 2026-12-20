import { appearance, appearanceSchema, adjusted, type Appearance } from '../engines/blend/settings'
import { Command, type Action } from '../core/commands/layers'
import { captureComp, changeComp, materialize, type CompEdit } from '../core/layer/comps'
import { editEffects, cloneEffects, type EffectEdit } from '../core/layer/effects'
import type { Layer } from '../core/layer/model'
import { LayerTree, requireLayer } from '../core/layer/tree'
import { assertTransition, capabilities } from '../core/layer/registry'
import { useWorkspace, isolated, type Tab } from '../stores/workspace'
import { resources } from './resources'
export function access(tab: Tab, tree: LayerTree, l: Layer) {
  const only = isolated(tree, tab)
  return capabilities(tree, l, {
    pending: tab.pending,
    available: (id) => resources.has(id),
    blocked: !!only && !only.set.has(l.id),
  })
}
export function preview(
  tab: Tab,
  patch: Partial<
    Pick<Tab, 'isolation' | 'previewFill' | 'fxDraft' | 'bypassEffects' | 'previousComp' | 'solo'>
  >,
) {
  useWorkspace.getState().patch(tab.session, (t) => ({ ...t, ...patch }))
}
function submit(tab: Tab, action: Action, doc: Tab['doc']) {
  requireLayer(
    !tab.pending &&
      useWorkspace
        .getState()
        .record(tab.session, new Command(action, tab, { doc, selected: tab.selected })),
    'historyError',
  )
}
export function comp(tab: Tab, edit: CompEdit | { op: 'restoreComp' }) {
  const doc = tab.doc
  if (edit.op === 'restoreComp') {
    requireLayer(tab.previousComp)
    submit(tab, edit.op, {
      ...materialize(doc, tab.previousComp, true),
      activeComp: doc.comps?.find((c) => c.id === tab.previousComp?.id)?.id,
    })
    preview(tab, { previousComp: undefined })
    return
  }
  const next = changeComp(doc, edit)
  submit(tab, edit.op, next)
  if (edit.op === 'applyComp')
    preview(tab, { previousComp: { ...captureComp(doc, 'Previous'), id: doc.activeComp ?? '' } })
}
function update(
  tab: Tab,
  action: Action,
  fn: (l: Layer, can: ReturnType<typeof access>) => Partial<Layer>,
) {
  const tree = new LayerTree(tab.doc.layers),
    targets = new Set(tree.roots(tab.selected))
  requireLayer(targets.size)
  const layers = tab.doc.layers.map((l) => {
    if (!targets.has(l)) return l
    const patch = fn(l, access(tab, tree, l))
    if (Object.entries(patch).every(([key, value]) => l[key as keyof Layer] === value)) return l
    const next = {
      ...l,
      ...patch,
      modifiedAt: Date.now(),
      thumbnailRevision: l.thumbnailRevision + 1,
    } as Layer
    assertTransition(tree, l, next)
    return next
  })
  if (layers.some((l, i) => l !== tab.doc.layers[i])) submit(tab, action, { ...tab.doc, layers })
}
export function setBlending(tab: Tab, action: Action, change: (a: Appearance) => Appearance) {
  update(tab, action, (l, can) => {
    requireLayer(can.blendMode, 'protectedLayer')
    const current = appearanceSchema.parse(appearance(l))
    const value = appearanceSchema.parse(change(structuredClone(current)))
    if (JSON.stringify(value) === JSON.stringify(current)) return {}
    const { blendMode, blending, opacity, fillOpacity } = adjusted(l, value)
    return { blendMode, blending, opacity, fillOpacity }
  })
}
export function effect(tab: Tab, edit: EffectEdit) {
  update(tab, edit.op, (l, can) => {
    requireLayer(can.effects, 'protectedLayer')
    const stack = editEffects(l.effects ?? [], edit)
    return { effects: stack.length ? stack : undefined }
  })
}
export function togglePass(tab: Tab) {
  update(tab, 'groupComposition', (l, can) => {
    requireLayer(l.type === 'group' && can.edit, 'protectedLayer')
    return { composition: l.composition === 'passThrough' ? 'isolated' : 'passThrough' }
  })
}
export const fields = ['opacity', 'fillOpacity', 'blendMode', 'label', 'effects'] as const
export type Property = (typeof fields)[number]
export type Clipboard = Partial<Pick<Layer, Property>>
export function copy(l: Layer, keys: readonly Property[] = fields): Clipboard {
  return structuredClone(
    Object.fromEntries(keys.map((k) => [k, k === 'effects' ? (l.effects ?? []) : l[k]])),
  )
}
export function paste(
  tab: Tab,
  clip: Clipboard,
  keys: Property[],
  op: 'pasteAppearance' | 'pasteEffects' | 'pasteProperties',
) {
  requireLayer(keys.length && keys.every((k) => Object.hasOwn(clip, k) && fields.includes(k)))
  update(tab, op, (_, can) => {
    requireLayer(can.edit && (!keys.includes('effects') || can.effects), 'protectedLayer')
    return Object.fromEntries(
      keys.map((k) => [k, k === 'effects' ? cloneEffects(clip.effects) : clip[k]]),
    )
  })
}
