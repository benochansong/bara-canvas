import { create as createStore } from 'zustand'
import { create, empty, type Kind, type Filter, type Stack } from '../../engines/filters/model'
import type { Tab } from '../../stores/workspace'
import type { Layer } from '../../core/layer/model'
import { editable, selectedMask, commit } from '../../services/filters'
import { messages, type TextKey } from '../../i18n'
import { notice, errorMessage } from '../../services/lifecycle'
import { leave } from '../../services/vectorEditor'
import { target } from '../../services/brush'
import { showPanel } from '../layout/store'

export type Sheet = { tab: Tab; l: Layer; s: Stack; index: number; mask?: boolean }
type Store = { sheet?: Sheet; one?: Filter; stack?: Stack; selected?: string }
export const useFilterUI = createStore<Store>(() => ({}))
export const set = useFilterUI.setState
export const label = (key: string) => messages()[('sf' + key) as TextKey] ?? key
export const close = () => set({ sheet: undefined })
export const row = (tab: Tab) => tab.doc.layers.find((l) => l.id === tab.doc.activeLayerId)!
export function append(tab: Tab, l: Layer, s: Stack, nodes: Filter[]) {
  if (s.filters.length + nodes.length > 64) {
    notice(messages().sfLimit)
    return s
  }
  const filters = s.filters.concat(
    nodes.map((f) => ({ ...f, mask: f.mask ?? selectedMask(tab, l, tab.doc.marquee?.active) })),
  )
  return { ...s, filters, revision: s.revision + 1 }
}
export function open(tab: Tab, kind?: Kind, id?: string, mask = false) {
  const l = row(tab)
  if (!editable(tab, l)) return notice(messages().sfPick)
  let s = l.filterStack ?? empty()
  if (kind) s = append(tab, l, s, [create(kind)])
  const index = id ? s.filters.findIndex((f) => f.id === id) : s.filters.length - 1
  set({ sheet: { tab, l, s, index, mask } })
}
export function select(tab: Tab, id: string) {
  leave()
  target(tab, false)
  set({ selected: id })
  showPanel('properties')
}
export function publish(tab: Tab, l: Layer, s: Stack) {
  try {
    commit(tab, l, s)
  } catch (e) {
    notice(errorMessage(e, 'sfError'))
  }
}
export const local = (key: string) => {
  try {
    return JSON.parse(localStorage.getItem('bara.sf.' + key) ?? '[]') as unknown
  } catch {
    return []
  }
}
export function store(key: string, value: unknown) {
  try {
    localStorage.setItem('bara.sf.' + key, JSON.stringify(value))
    return true
  } catch {
    notice(messages().ajStorage)
    return false
  }
}
export type Tool = 'sfHand' | 'sfDirection' | 'sfPaint' | 'sfGradient' | 'sfVector'
