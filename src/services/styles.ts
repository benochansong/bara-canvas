import { type Action, Command } from '../core/commands/layers'
import { LayerTree, requireLayer } from '../core/layer/tree'
import { assertTransition } from '../core/layer/registry'
import { type Tab, useWorkspace } from '../stores/workspace'
import { styleSchema, lightSchema, sunlight, type Style } from '../engines/styles/model'
import { access } from './advanced'
import type { Layer } from '../core/layer/model'
export type Draft = NonNullable<Tab['styleDraft']>
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
export function changeStyle(
  tab: Tab,
  op: Action,
  change: (l: Layer) => Style | undefined,
  draft?: Draft,
) {
  const tree = new LayerTree(tab.doc.layers),
    targets = new Set(tree.roots(tab.selected))
  requireLayer(!tab.pending && targets.size > 0, 'protectedLayer')
  const light = draft?.light ?? tab.doc.globalLight
  const globalLight = equal(light, tab.doc.globalLight ?? sunlight)
    ? tab.doc.globalLight
    : lightSchema.parse(light)
  const layers = tab.doc.layers.map((l) => {
    if (!targets.has(l)) return l
    requireLayer(access(tab, tree, l).effects && (!draft || draft.id === l.id), 'protectedLayer')
    const value = change(l)
    const style = equal(l.style, value) ? l.style : styleSchema.optional().parse(value)
    const { opacity, fillOpacity, blendMode } = draft ?? l
    if (
      style === l.style &&
      opacity === l.opacity &&
      fillOpacity === l.fillOpacity &&
      blendMode === l.blendMode
    )
      return l
    const next = {
      ...l,
      style,
      opacity,
      fillOpacity,
      blendMode,
      modifiedAt: Date.now(),
      thumbnailRevision: l.thumbnailRevision + 1,
    }
    assertTransition(tree, l, next)
    return next
  })
  if (globalLight === tab.doc.globalLight && layers.every((l, i) => l === tab.doc.layers[i])) return
  const doc = { ...tab.doc, globalLight, layers }
  requireLayer(
    useWorkspace
      .getState()
      .record(tab.session, new Command(op, tab, { doc, selected: tab.selected })),
    'historyError',
  )
}
