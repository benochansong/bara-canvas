import { create } from 'zustand'
import type { RasterDocument } from '../../core/document/model'
import type { Tab } from '../../stores/workspace'
import { schema, type Adjustment } from '../../engines/adjust/model'
import type { AdjustmentLayer, Comparison } from '../../engines/adjust/render'
import { addAdjustments, editAdjustment } from '../../services/adjustments'
import { notice } from '../../services/lifecycle'
import { messages, type TextKey } from '../../i18n'
import { showPanel } from '../layout/store'
import { leave } from '../../services/vectorEditor'
import { target } from '../../services/brush'
export const modes = ['ajAfter', 'ajBefore', 'ajVertical', 'ajHorizontal'] as const
export const scopes = ['ajCurrent', 'ajSession', 'ajAll'] as const
export type Picker = 'black' | 'white' | 'gray' | 'ajTarget' | 'ajSample' | 'ajMore' | 'ajLess'
export interface State {
  session?: string
  id?: string
  initial?: Adjustment
  draft?: { layer: AdjustmentLayer; value: Adjustment }
  pick?: Picker
  sampleSize: number
  channel: number
  mode: (typeof modes)[number]
  scope: (typeof scopes)[number]
  hold: boolean
  cut: number
  copied?: Adjustment
}
export const fresh = {
  channel: 0,
  cut: 0.5,
  mode: 'ajAfter',
  scope: 'ajCurrent',
  hold: false,
  pick: undefined,
  draft: undefined,
} as const
export const useAdjust = create<State>(() => ({ ...fresh, sampleSize: 3 }))
export const patch = useAdjust.setState
export const cancel = () => patch({ draft: undefined, pick: undefined, hold: false })
export function attempt(fn: () => void) {
  try {
    fn()
  } catch (e) {
    const t = messages(),
      key = e instanceof Error ? e.message : 'ajInvalid'
    notice(Object.hasOwn(t, key) ? t[key as TextKey] : t.ajInvalid)
  }
}
export function insert(
  tab: Tab,
  items: Adjustment[],
  name?: string,
  action?: 'ajPreset' | 'ajAuto',
) {
  attempt(() => {
    addAdjustments(tab, items, name, action)
    leave()
    target(tab, false)
    showPanel('properties')
  })
}
export function draft(layer: AdjustmentLayer, value: Adjustment) {
  if (schema.safeParse(value).success) patch({ draft: { layer, value } })
}
export function finish(tab: Tab, layer: AdjustmentLayer) {
  const v = useAdjust.getState().draft
  if (v?.layer !== layer) return
  patch({ draft: undefined })
  attempt(() => editAdjustment(tab, layer, v.value))
}
export function previewDoc(doc: RasterDocument, s?: State) {
  if (!s || s.id !== doc.activeLayerId || !s.initial) return doc
  const mode = s.hold ? 'ajBefore' : s.mode
  if (!s.draft && mode === 'ajAfter') return doc
  const axis = mode === 'ajHorizontal' ? 'y' : 'x'
  const cut = (axis === 'x' ? doc.width : doc.height) * (mode === 'ajBefore' ? 1 : s.cut)
  const compare: Comparison = { axis, cut, before: s.scope === 'ajSession' ? s.initial : undefined }
  return {
    ...doc,
    layers: doc.layers.map((l) => {
      if (l.type !== 'adjustment' || (l.id !== s.id && s.scope !== 'ajAll')) return l
      const adjustment =
        s.draft?.layer.id === l.id && s.draft.layer.adjustment === l.adjustment
          ? s.draft.value
          : l.adjustment
      return { ...l, adjustment, compare: mode === 'ajAfter' ? undefined : compare }
    }),
  }
}
