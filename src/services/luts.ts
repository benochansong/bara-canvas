import { create } from 'zustand'
import { type Tab } from '../stores/workspace'
import { target } from './grading'
import { getTab } from './selection'
import { addAdjustments, editAdjustment } from './adjustments'
import { type Stack, lutSchema, requireValue } from '../core/chroma/lut/model'
export const useLut = create(() => ({ open: false, id: '' }))
export function openLut(id = '') {
  useLut.setState({ open: true, id })
}
export function closeLut() {
  useLut.setState({ open: false })
}
export function applyLut(t: Tab, id: string, value: Stack, duplicate = false) {
  const v = lutSchema.parse(value),
    l = target(t, id)
  requireValue(getTab()?.doc === t.doc)
  if (!duplicate && l?.type === 'adjustment' && l.adjustment.kind === 'lut') editAdjustment(t, l, v)
  else addAdjustments(t, [v])
}
