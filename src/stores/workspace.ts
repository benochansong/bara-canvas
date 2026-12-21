import { adapter } from '../engines/clipboard/mask'
import { clearOpenHandles } from '../engines/smart/links'
import { releaseStyles } from '../engines/styles/renderer'
import type { Style, Light } from '../engines/styles/model'
import { releaseBlends } from '../engines/blend/renderer'
import type { CoverageView, Appearance } from '../engines/blend/settings'
import { clipSelection } from '../core/layer/clipping'
import { releaseClips } from '../engines/render/clipping'
import { duplicateDocument } from '../engines/clipboard/transfer'
import type { LayerComp } from '../core/layer/comps'
import type { Effect } from '../core/layer/effects'
import { create } from 'zustand'
import type { Layer } from '../core/layer/model'
import type { RasterDocument } from '../core/document/model'
import { layerEdit, type Command, type LayerValue } from '../core/commands/layers'
import { historyLimits, useHistoryPrefs } from './history'
import { trimHistory } from '../core/history/memory'
import { jump } from '../core/history/timeline'
import { plan, type Edit, type StackCommand } from '../core/layer/operations'
import { LayerTree, soloLayers } from '../core/layer/tree'
import { begin, execute, travel, type Timeline } from '../core/history/timeline'
import type { Size, Point } from '../core/types/geometry'
import { centered, type View } from '../engines/render/coordinates'
import { constrain, changeView, type ZoomAction } from '../engines/render/viewport'
import { releaseRenderSession } from '../engines/render/engine'
import { resources, ownedIds, imageIds } from '../services/resources'

export interface Tab extends Timeline {
  keyObject?: string
  snapPath?: import('../core/types/geometry').Point[]
  selectionMask?: import('../engines/clipboard/mask').AlphaMask
  repeatMatrix?: import('../engines/transform/matrix').Matrix
  independent?: string[]
  owner?: { parent: string; asset: string; revision: number; path: string[]; source?: Blob }
  smartPreview?: RasterDocument
  styleDraft?: {
    id: string
    style?: Style
    light: Light
    opacity: number
    fillOpacity: number
    blendMode: Layer['blendMode']
  }
  blendDraft?: { ids: string[]; patch: Partial<Appearance>; view?: CoverageView }
  clipPreview?: { id: string; mode: import('../core/layer/clipping').ClipMode }
  isolation?: { ids: string[]; mode: 'hideOthers' | 'dimOthers' }
  previousComp?: LayerComp
  previewFill?: number
  fxDraft?: { layerId: string; stack: Effect[] }
  bypassEffects?: boolean
  solo?: string
  previewOpacity?: number
  session: string
  handle?: FileSystemFileHandle
  fileName?: string
  fileSize?: number
  recovered?: boolean
  saving?: boolean
  failed?: boolean
  view: View
}
type Tool =
  | 'pen'
  | 'eyedropper'
  | 'stamp'
  | 'healing'
  | 'spotHealing'
  | import('../engines/local/model').Tool
  | import('../engines/retouch/model').RetouchTool
  | 'patchTool'
  | 'brush'
  | 'quick'
  | 'wand'
  | 'lasso'
  | 'marquee'
  | 'measureTool'
  | 'hand'
  | 'zoom'
  | 'move'
  | 'crop'
interface Workspace {
  tabs: Tab[]
  activeId?: string
  area: Size
  tool: Tool
  temporaryHand: boolean
  dock: boolean
  add: (
    doc: RasterDocument,
    options?: Partial<
      Pick<Tab, 'handle' | 'fileName' | 'fileSize' | 'view' | 'recovered' | 'session'>
    >,
  ) => void
  duplicate: (suffix: string) => void
  insert: (layer: Layer) => void
  patch: (session: string, fn: (t: Tab) => Tab) => void
  activate: (id: string) => void
  close: (id: string) => void
  selectTool: (tool: Tool) => void
  resize: (area: Size) => void
  zoom: (value: ZoomAction, anchor?: Point) => void
  pan: (point: Point) => void
  selectLayer: (id: string) => void
  selectLayers: (ids: string[], id?: string) => void
  perform: (edit: Edit, ids?: string[], gesture?: string) => void
  record: (session: string, command: Command, pending?: string) => boolean
  jumpTo: (cursor: number) => void
  maintain: (session: string, fn: (tab: Tab) => Tab) => void
  applyStack: (session: string, command: StackCommand) => boolean
  edit: (id: string, value: LayerValue) => void
  history: (direction: 'undo' | 'redo') => void
}

export function reconcile(tab: Tab, next: Tab): Tab {
  if (tab === next) return tab
  if (
    next.keyObject &&
    (!next.selected.includes(next.keyObject) ||
      !next.doc.layers.some((l) => l.id === next.keyObject))
  )
    next = { ...next, keyObject: undefined }
  const kept = ownedIds(next)
  const retained = new Set([...next.past, ...next.future])
  for (const step of [...tab.past, ...tab.future]) if (!retained.has(step)) step.command.dispose()
  for (const id of ownedIds(tab)) if (!kept.has(id)) resources.release(id)
  return next
}
export function commit(tab: Tab, command: Command) {
  return reconcile(tab, {
    ...execute(tab, command),
    solo: undefined,
    previewOpacity: undefined,
    previewFill: undefined,
    fxDraft: undefined,
  })
}
export function isolated(tree: LayerTree, tab: Tab) {
  if (!tab.isolation) return
  const ids = tab.isolation.ids.filter((id) => tree.byId.has(id))
  if (!ids.length) return
  const roots = tree.roots(ids)
  const set = new Set(roots.flatMap((l) => tree.branch(l)).map((l) => l.id))
  const path = new Set(roots.flatMap((l) => tree.ancestors(l)).map((l) => l.id))
  return { set, path, roots }
}
export function displayDoc(tab: Tab, pick = false): RasterDocument {
  if (tab.smartPreview) return tab.smartPreview
  const doc = tab.styleDraft ? { ...tab.doc, globalLight: tab.styleDraft.light } : tab.doc
  const { solo, previewOpacity, previewFill, fxDraft, bypassEffects, isolation } = tab
  if (
    !tab.styleDraft &&
    !tab.blendDraft &&
    !tab.clipPreview &&
    !solo &&
    !isolation &&
    previewOpacity === undefined &&
    previewFill === undefined &&
    !fxDraft &&
    !bypassEffects
  )
    return doc
  const tree = new LayerTree(doc.layers),
    only = isolated(tree, tab)
  const targets = new Set(tree.roots(tab.selected).map((l) => l.id))
  const layers = (solo && !tab.clipPreview ? soloLayers(tree, solo) : doc.layers).map((l) => {
    let next = l
    if (tab.styleDraft?.id === l.id) {
      const { style, opacity, fillOpacity, blendMode } = tab.styleDraft
      next = { ...next, style, opacity, fillOpacity, blendMode }
    }
    const draft = tab.blendDraft
    if (draft?.ids.includes(l.id)) next = { ...l, ...draft.patch, blendView: draft.view }
    if (targets.has(l.id)) {
      if (previewOpacity !== undefined) next = { ...next, opacity: previewOpacity }
      if (previewFill !== undefined) next = { ...next, fillOpacity: previewFill }
    }
    if (fxDraft?.layerId === l.id) next = { ...next, effects: fxDraft.stack }
    if (bypassEffects && next.effects) next = { ...next, effects: undefined }
    if (!tab.clipPreview && !solo && only && !only.set.has(l.id) && !only.path.has(l.id)) {
      if (pick || isolation?.mode === 'hideOthers') return { ...next, visible: false }
      if (!l.parentId || only.path.has(l.parentId))
        return {
          ...next,
          opacity: next.opacity * 0.2,
          composition: l.type === 'group' ? ('isolated' as const) : undefined,
        }
    }
    return next
  })
  const view = tab.clipPreview
  if (view && tree.byId.has(view.id)) {
    const shown = clipSelection(new LayerTree(layers), [view.id], view.mode).layers
    const index = new Map(shown.map((l) => [l.id, l]))
    return {
      ...doc,
      layers: layers.map(
        (l) =>
          index.get(l.id) ?? {
            ...l,
            clip:
              view.mode === 'originalContent' || view.mode === 'alphaPreview' ? undefined : l.clip,
            visible: false,
          },
      ),
    }
  }
  if ((only || solo) && doc.layers.some((l) => l.clip)) {
    const ids = solo ? [solo] : only!.roots.map((l) => l.id)
    const projected = clipSelection(tree, ids, solo ? 'originalContent' : 'clippedResult')
    if (solo) {
      const shown = new Map(projected.layers.map((l) => [l.id, l]))
      return {
        ...doc,
        layers: layers.map((l) =>
          l.clip && !shown.get(l.id)?.clip ? { ...l, clip: undefined } : l,
        ),
      }
    }
    const masks = new Set(projected.layers.filter((l) => l.clipView).map((l) => l.id))
    const reveal = new Set([...masks].flatMap((id) => tree.branch(tree.get(id)).map((l) => l.id)))
    return {
      ...doc,
      layers: layers.map((l) =>
        masks.has(l.id)
          ? { ...tree.get(l.id), clipView: 'clippedResult' }
          : reveal.has(l.id)
            ? tree.get(l.id)
            : l,
      ),
    }
  }
  return { ...doc, layers }
}
export const current = (s: Workspace) => s.tabs.find((tab) => tab.doc.id === s.activeId)
export const useWorkspace = create<Workspace>((set, get) => {
  function reflow(old: Tab, next: Tab, area: Size) {
    if (old.doc.marquee !== next.doc.marquee)
      next = { ...next, selectionMask: adapter(next.doc.marquee?.active) }
    if (old.doc.width === next.doc.width && old.doc.height === next.doc.height) return next
    return {
      ...next,
      view: next.view.autoFit
        ? changeView(next.doc, area, next.view, 'fit')
        : constrain(next.view, next.doc, area),
    }
  }
  function update(fn: (tab: Tab, area: Size) => Tab) {
    set((s) => ({
      tabs: s.tabs.map((tab) =>
        tab.doc.id === s.activeId ? reflow(tab, fn(tab, s.area), s.area) : tab,
      ),
    }))
  }
  return {
    tabs: [],
    area: { width: 0, height: 0 },
    tool: 'hand',
    temporaryHand: false,
    dock: true,
    patch: (session, fn) =>
      set((s) => ({
        tabs: s.tabs.map((t) => (t.session === session ? reflow(t, fn(t), s.area) : t)),
      })),
    add: (doc, options) =>
      set((s) => {
        const opened = s.tabs.some((t) => t.doc.id === doc.id)
          ? { ...doc, id: crypto.randomUUID() }
          : doc
        return {
          tabs: [
            ...s.tabs,
            {
              ...begin(opened, historyLimits()),
              selectionMask: adapter(opened.marquee?.active),
              session: crypto.randomUUID(),
              view: changeView(opened, s.area, centered(), 'fit'),
              ...options,
            },
          ],
          activeId: opened.id,
        }
      }),
    duplicate: (suffix) =>
      set((s) => {
        const source = current(s)
        if (!source) return s
        const doc = duplicateDocument(source.doc, source.doc.name.slice(0, 230) + ' ' + suffix)
        for (const id of imageIds(doc)) resources.retain(id)
        return {
          tabs: [
            ...s.tabs,
            {
              ...begin(doc, historyLimits()),
              selectionMask: adapter(doc.marquee?.active),
              session: crypto.randomUUID(),
              view: structuredClone(source.view),
            },
          ],
          activeId: doc.id,
        }
      }),
    insert: (layer) => get().perform({ kind: 'insert', layer }),
    perform: (edit, ids, gesture) =>
      update((tab) => {
        if (tab.pending) return tab
        const command = plan(tab.doc, tab.selected, edit, ids)
        return command
          ? commit(
              tab,
              layerEdit(tab, command, useHistoryPrefs.getState().coalesce ? gesture : undefined),
            )
          : tab
      }),
    maintain: (session, fn) => get().patch(session, (t) => reconcile(t, fn(t))),
    jumpTo: (cursor) =>
      update((t) =>
        t.pending
          ? t
          : {
              ...jump(t, cursor),
              solo: undefined,
              previewOpacity: undefined,
              previewFill: undefined,
              fxDraft: undefined,
            },
      ),
    record: (session, command, pending) => {
      const tab = current(get())
      if (!tab || tab.session !== session || tab.pending !== pending) return false
      update((t) => commit(t, command))
      return true
    },
    applyStack: (session, command) => {
      const tab = current(get())
      if (
        !tab ||
        tab.session !== session ||
        tab.doc.layers !== command.before.layers ||
        tab.doc.links !== command.before.links
      )
        return false
      return get().record(session, layerEdit(tab, command))
    },
    activate: (id) => set((s) => (s.tabs.some((tab) => tab.doc.id === id) ? { activeId: id } : s)),
    close: (id) =>
      set((s) => {
        const index = s.tabs.findIndex((tab) => tab.doc.id === id)
        if (index === -1) return s
        const closing = s.tabs[index]!
        for (const step of [...closing.past, ...closing.future]) step.command.dispose()
        releaseClips()
        releaseStyles()
        releaseBlends()
        releaseRenderSession(closing.session)
        const tabs = s.tabs.filter((tab) => tab.doc.id !== id)
        if (!tabs.length) clearOpenHandles()
        for (const resource of ownedIds(s.tabs[index]!)) resources.release(resource)
        return {
          tabs,
          activeId: s.activeId === id ? (tabs[index] ?? tabs.at(-1))?.doc.id : s.activeId,
        }
      }),
    selectTool: (tool) => set({ tool }),
    resize: (area) =>
      set((s) => ({
        area,
        tabs: s.tabs.map((tab) => ({
          ...tab,
          view: tab.view.autoFit
            ? changeView(tab.doc, area, tab.view, 'fit')
            : constrain(tab.view, tab.doc, area),
        })),
      })),
    zoom: (value, point) =>
      update((tab, area) => ({ ...tab, view: changeView(tab.doc, area, tab.view, value, point) })),
    pan: (pan) =>
      update((tab, area) => ({
        ...tab,
        view: constrain({ ...tab.view, autoFit: false, pan }, tab.doc, area),
      })),
    selectLayer: (id) => get().selectLayers([id]),
    selectLayers: (ids, id) =>
      update((tab) => {
        const valid = new Set(tab.doc.layers.map((l) => l.id))
        if (ids.some((x) => !valid.has(x))) return tab
        const activeLayerId = id && ids.includes(id) ? id : (ids.at(-1) ?? tab.doc.activeLayerId)
        return {
          ...tab,
          keyObject: tab.keyObject && ids.includes(tab.keyObject) ? tab.keyObject : undefined,
          previewOpacity: undefined,
          previewFill: undefined,
          fxDraft: undefined,
          selected: [...new Set(ids)],
          doc: { ...tab.doc, activeLayerId },
        }
      }),
    edit: (id, value) =>
      get().perform(
        {
          kind: 'attributes',
          values:
            typeof value === 'boolean'
              ? { visible: value }
              : typeof value === 'string'
                ? { name: value }
                : typeof value === 'number'
                  ? { opacity: value }
                  : value,
        },
        [id],
      ),
    history: (direction) =>
      update((tab) =>
        tab.pending
          ? tab
          : {
              ...tab,
              ...travel(tab, direction),
              solo: undefined,
              previewOpacity: undefined,
              previewFill: undefined,
              fxDraft: undefined,
            },
      ),
  }
})

useHistoryPrefs.subscribe((next, prev) => {
  if (next.steps === prev.steps && next.budget === prev.budget) return
  const limits = historyLimits()
  useWorkspace.setState((s) => ({ tabs: s.tabs.map((t) => reconcile(t, trimHistory(t, limits))) }))
})
