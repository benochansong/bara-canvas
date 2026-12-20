import { create } from 'zustand'
import type { Layer } from '../core/layer/model'
import type { RasterDocument } from '../core/document/model'
import { layerCommand, type LayerValue } from '../core/commands/layers'
import { begin, execute, travel, type Timeline } from '../core/history/timeline'
import type { Size, Point } from '../core/types/geometry'
import { centered, type View } from '../engines/render/coordinates'
import { constrain, changeView, type ZoomAction } from '../engines/render/viewport'
import { releaseRenderSession } from '../engines/render/engine'
import { resources, ownedIds, imageIds } from '../services/resources'

export interface Tab extends Timeline {
  session: string
  handle?: FileSystemFileHandle
  fileName?: string
  fileSize?: number
  recovered?: boolean
  saving?: boolean
  failed?: boolean
  view: View
}
type Tool = 'hand' | 'zoom'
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
  edit: (id: string, value: LayerValue) => void
  history: (direction: 'undo' | 'redo') => void
}

function commit(tab: Tab, command: Parameters<typeof execute>[1]): Tab {
  const next = { ...tab, ...execute(tab, command) }
  const kept = ownedIds(next)
  for (const id of ownedIds(tab)) if (!kept.has(id)) resources.release(id)
  return next
}
export const current = (s: Workspace) => s.tabs.find((tab) => tab.doc.id === s.activeId)
export const useWorkspace = create<Workspace>((set) => {
  function update(fn: (tab: Tab, area: Size) => Tab) {
    set((s) => ({ tabs: s.tabs.map((tab) => (tab.doc.id === s.activeId ? fn(tab, s.area) : tab)) }))
  }
  return {
    tabs: [],
    area: { width: 0, height: 0 },
    tool: 'hand',
    temporaryHand: false,
    dock: true,
    patch: (session, fn) =>
      set((s) => ({ tabs: s.tabs.map((t) => (t.session === session ? fn(t) : t)) })),
    add: (doc, options) =>
      set((s) => {
        const opened = s.tabs.some((t) => t.doc.id === doc.id)
          ? { ...doc, id: crypto.randomUUID() }
          : doc
        return {
          tabs: [
            ...s.tabs,
            {
              ...begin(opened),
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
        const now = Date.now()
        const doc: RasterDocument = {
          ...structuredClone(source.doc),
          id: crypto.randomUUID(),
          projectId: crypto.randomUUID(),
          name: source.doc.name.slice(0, 230) + ' ' + suffix,
          createdAt: now,
          modifiedAt: now,
          dirty: true,
          lastSavedAt: null,
          revision: 1,
          savedRevision: null,
        }
        for (const id of imageIds(doc)) resources.retain(id)
        return {
          tabs: [
            ...s.tabs,
            { ...begin(doc), session: crypto.randomUUID(), view: structuredClone(source.view) },
          ],
          activeId: doc.id,
        }
      }),
    insert: (layer) =>
      update((tab) => commit(tab, { key: 'insert', layer, previous: tab.doc.activeLayerId })),
    activate: (id) => set((s) => (s.tabs.some((tab) => tab.doc.id === id) ? { activeId: id } : s)),
    close: (id) =>
      set((s) => {
        const index = s.tabs.findIndex((tab) => tab.doc.id === id)
        if (index === -1) return s
        releaseRenderSession(s.tabs[index]!.session)
        const tabs = s.tabs.filter((tab) => tab.doc.id !== id)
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
    selectLayer: (id) =>
      update((tab) =>
        tab.doc.layers.some((l) => l.id === id)
          ? { ...tab, doc: { ...tab.doc, activeLayerId: id } }
          : tab,
      ),
    edit: (id, value) =>
      update((tab) => {
        const layer = tab.doc.layers.find((l) => l.id === id)
        const command = layer && layerCommand(layer, value)
        return command ? commit(tab, command) : tab
      }),
    history: (direction) => update((tab) => ({ ...tab, ...travel(tab, direction) })),
  }
})
