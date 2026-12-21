import { create } from 'zustand'
import { useWorkspace, type Tab } from './workspace'
import { switchTool, modify } from './drawing'
import { clearStyle } from './library'
import type { Point } from '../core/types/geometry'
import {
  empty,
  transform,
  type Slot,
  type Transfer,
  type Mode,
  type Quality,
  type destinations,
  type previews,
} from '../engines/clone/mapping'
export type Destination = (typeof destinations)[number]
const defaults = () => ({
  index: 0,
  mode: 'normal' as Mode,
  quality: 'clLinear' as Quality,
  destination: 'clActive' as Destination,
  transfer: 'clImage' as Transfer,
  overlay: true,
  clipped: true,
  invert: false,
  opacity: 50,
  previewMode: 'normal' as (typeof previews)[number],
  cross: true,
  outline: true,
  coords: true,
  delta: true,
})
export const useClone = create(() => ({
  ...defaults(),
  slots: Array.from({ length: 5 }, empty),
  retouch: {} as Record<string, string>,
  started: false,
}))
export const clone = useClone.getState,
  change = useClone.setState
export const current = () => clone().slots[clone().index]!
export function editSlot(patch: Partial<Slot>, index = clone().index) {
  change((s) => ({ slots: s.slots.map((v, i) => (i === index ? { ...v, ...patch } : v)) }))
}
export function select(index: number) {
  if (Number.isInteger(index) && index >= 0 && index < 5) change({ index })
}
export function define(t: Tab, p: Point) {
  if (!(p.x >= 0 && p.y >= 0 && p.x < t.doc.width && p.y < t.doc.height))
    throw Error('clUnavailable')
  const layer = t.doc.layers.find((l) => l.id === t.doc.activeLayerId)
  if (!layer || t.pending) throw Error('clUnavailable')
  if (useWorkspace.getState().tool === 'stamp' && clone().transfer === 'clMask' && !layer.pasteMask)
    throw Error('clMaskMissing')
  editSlot({
    source: {
      session: t.session,
      revision: t.stateId,
      layer: layer.id,
      point: { x: p.x, y: p.y },
      createdAt: Date.now(),
    },
    anchor: undefined,
    dx: 0,
    dy: 0,
  })
}
export function sourceOf(s: Slot, tabs = useWorkspace.getState().tabs) {
  const ref = s.source
  if (!ref) return
  const tab = tabs.find((t) => t.session === ref.session)
  const layer = tab?.doc.layers.find((l) => l.id === ref.layer)
  if (tab && !tab.pending && layer) return { tab, layer, ref }
}
export function setup(destination: Destination) {
  change({ destination, transfer: 'clImage' })
  if (destination !== 'clActive' && current().scope === 'clCurrent') editSlot({ scope: 'clBelow' })
}
export function reset() {
  change({ ...defaults(), slots: Array.from({ length: 5 }, empty), started: true })
  switchTool('brush')
  clearStyle()
  modify({
    size: 50,
    hardness: 50,
    opacity: 100,
    flow: 100,
    spacing: 10,
    smoothing: 10,
    roundness: 100,
    angle: 0,
    mode: 'normal',
  })
}
export function resetSlot() {
  editSlot({ ...transform(), anchor: undefined, aligned: true })
}
useWorkspace.subscribe((s, old) => {
  if (s.tool === 'stamp' && old.tool !== 'stamp') {
    switchTool('brush')
    if (!clone().started) {
      change({ started: true })
      modify({
        size: 50,
        hardness: 50,
        opacity: 100,
        flow: 100,
        spacing: 10,
        smoothing: 10,
        roundness: 100,
        angle: 0,
      })
    }
  }
  if (s.tabs.length < old.tabs.length) {
    const open = new Set(s.tabs.map((t) => t.session))
    const { slots, retouch } = clone()
    // Keep only a small invalid reference to explain a closed source. No pixel buffers live in slots.
    change({
      slots: slots.map((v) =>
        v.anchor && !open.has(v.anchor.session) ? { ...v, anchor: undefined } : v,
      ),
      retouch: Object.fromEntries(Object.entries(retouch).filter(([k]) => open.has(k))),
    })
  }
})
