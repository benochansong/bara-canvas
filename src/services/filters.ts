import type { Tab } from '../stores/workspace'
import { current, useWorkspace } from '../stores/workspace'
import { LayerTree, requireLayer } from '../core/layer/tree'
import type { Layer } from '../core/layer/model'
import { siblingIndex } from '../core/layer/clipping'
import { painted } from '../engines/render/effects'
import { composite } from '../engines/render/compositor'
import { stamp } from '../engines/render/clipping'
import { resources } from './resources'
import { publish } from './smart'
import { maskBytes } from '../engines/masks/raster'
import { compute } from '../engines/filters/jobs'
import { sourceKey, keyFor, remember } from '../engines/filters/cache'
import { usable, stackSchema, type Stack } from '../engines/filters/model'
import { surface } from '../engines/blend/renderer'
import { attached } from '../engines/clipboard/mask'
import { type Mask } from '../engines/selection/mask'
import { type Action } from '../core/commands/layers'

export function editable(tab: Tab, l: Layer) {
  return (
    !tab.pending &&
    !tab.solo &&
    tab.selected.length === 1 &&
    tab.doc.activeLayerId === l.id &&
    usable(l) &&
    new LayerTree(tab.doc.layers).allowed(l, 'effects')
  )
}
export function selectedMask(_tab: Tab, l: Layer, m?: Mask) {
  if (!m) return
  return { ...attached(l, m), linked: true }
}
export function source(tab: Tab, l: Layer, limit = Infinity) {
  const scale = Math.min(1, limit / Math.max(l.width, l.height))
  const g = surface(
    Math.max(1, Math.round(l.width * scale)),
    Math.max(1, Math.round(l.height * scale)),
  )
  let key = sourceKey(l)
  try {
    if (l.type === 'group') {
      const tree = new LayerTree(tab.doc.layers),
        children = siblingIndex(tab.doc.layers)
      const layers = tree
        .branch(l)
        .slice(0, -1)
        .map((row) => (row.parentId === l.id ? { ...row, parentId: null } : row))
      g.scale(scale, scale)
      composite(g, { ...tab.doc, layers })
      key =
        'group/' +
        tab.doc.id +
        '/' +
        tree
          .list(l.id)
          .map((c) => stamp(c, children))
          .join(',')
    } else if (l.resourceId) {
      const image = painted(resources.get(l.resourceId, true), {
        ...l,
        effects: undefined,
        filterStack: undefined,
      })
      g.drawImage(image, 0, 0, g.canvas.width, g.canvas.height)
    }
    if (g.isContextLost?.()) throw Error('canvasError')
    return { key, scale, image: g.getImageData(0, 0, g.canvas.width, g.canvas.height) }
  } finally {
    g.canvas.width = 0
  }
}
export function fresh(tab: Tab, l: Layer) {
  const live = current(useWorkspace.getState())
  return (
    !!live &&
    live.session === tab.session &&
    live.stateId === tab.stateId &&
    live.doc.layers === tab.doc.layers &&
    live.doc.activeLayerId === l.id &&
    editable(live, l)
  )
}
function maskRef(key: string, v: unknown) {
  if (key === 'revision') return undefined
  return (key === 'pixels' && (v as Mask | undefined)?.id) || v
}
export function commit(tab: Tab, l: Layer, s: Stack, action: Action = 'smartFilters') {
  requireLayer(fresh(tab, l), 'protectedLayer')
  if (l.filterStack === s || (!l.filterStack && !s.filters.length && !s.mask && !s.vector)) return
  if (l.filterStack && JSON.stringify(s, maskRef) === JSON.stringify(l.filterStack, maskRef)) return
  requireLayer(stackSchema.safeParse(s).success, 'sfError')
  const filterStack =
    s.filters.length || s.mask || s.vector || s.unavailable?.length ? s : undefined
  const next = {
    ...l,
    filterStack,
    contentRevision: l.contentRevision + 1,
    thumbnailRevision: l.thumbnailRevision + 1,
    modifiedAt: Date.now(),
  }
  const layers = tab.doc.layers.map((v) => (v === l ? next : v))
  requireLayer(maskBytes(layers, tab.doc.marquee) <= 192 * 1024 ** 2, 'tooLarge')
  publish(tab, action, { ...tab.doc, layers })
}
export async function applyStack(
  tab: Tab,
  l: Layer,
  s: Stack,
  signal: AbortSignal,
  progress?: (v: number) => void,
  action?: Action,
) {
  requireLayer(fresh(tab, l) && stackSchema.safeParse(s).success, 'sfError')
  signal.throwIfAborted()
  if (s.enabled && s.filters.some((f) => f.enabled && f.opacity)) {
    const { key, image } = source(tab, l)
    const data = await compute(tab.doc.id, l.id, tab.session, s, image, 1, signal, progress)
    signal.throwIfAborted()
    requireLayer(fresh(tab, l), 'smartStale')
    remember(keyFor(key, s), data)
  }
  commit(tab, l, s, action)
}
