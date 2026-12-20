import { create } from 'zustand'
import type { RasterDocument } from '../core/document/model'
import { layerCommand } from '../core/commands/layers'
import { begin, execute, travel, type Timeline } from '../core/history/timeline'
import type { Size, Point } from '../core/types/geometry'
import { centered, fit, zoomAt, type View } from '../engines/render/coordinates'
import { resources } from '../services/resources'

export interface Tab extends Timeline {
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
  add: (doc: RasterDocument) => void
  activate: (id: string) => void
  close: (id: string) => void
  selectTool: (tool: Tool) => void
  resize: (area: Size) => void
  zoom: (value: number | 'fit' | 'actual', anchor?: Point) => void
  pan: (point: Point) => void
  selectLayer: (id: string) => void
  edit: (id: string, value: string | boolean) => void
  history: (direction: 'undo' | 'redo') => void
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
    add: (doc) =>
      set((s) => ({
        tabs: [...s.tabs, { ...begin(doc), view: fit(doc, s.area) }],
        activeId: doc.id,
      })),
    activate: (id) => set((s) => (s.tabs.some((tab) => tab.doc.id === id) ? { activeId: id } : s)),
    close: (id) =>
      set((s) => {
        const index = s.tabs.findIndex((tab) => tab.doc.id === id)
        if (index === -1) return s
        const tabs = s.tabs.filter((tab) => tab.doc.id !== id)
        for (const layer of s.tabs[index]!.doc.layers) {
          if (
            layer.resourceId &&
            !tabs.some((tab) => tab.doc.layers.some((l) => l.resourceId === layer.resourceId))
          )
            resources.release(layer.resourceId)
        }
        return {
          tabs,
          activeId: s.activeId === id ? (tabs[index] ?? tabs.at(-1))?.doc.id : s.activeId,
        }
      }),
    selectTool: (tool) => set({ tool }),
    resize: (area) =>
      set((s) => ({
        area,
        tabs: s.tabs.map((tab) => (tab.view.autoFit ? { ...tab, view: fit(tab.doc, area) } : tab)),
      })),
    zoom: (value, point) =>
      update((tab, area) => ({
        ...tab,
        view:
          value === 'fit'
            ? fit(tab.doc, area)
            : value === 'actual'
              ? centered()
              : zoomAt(tab.view, area, value, point),
      })),
    pan: (pan) => update((tab) => ({ ...tab, view: { ...tab.view, autoFit: false, pan } })),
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
        return command ? { ...tab, ...execute(tab, command) } : tab
      }),
    history: (direction) => update((tab) => ({ ...tab, ...travel(tab, direction) })),
  }
})
