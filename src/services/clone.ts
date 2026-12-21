import type { Tab } from '../stores/workspace'
import { useWorkspace } from '../stores/workspace'
import { clone, current, editSlot, change, sourceOf } from '../stores/clone'
import { mapping } from '../engines/clone/mapping'
import { capture } from '../engines/clone/source'
import type { Action } from '../core/commands/layers'
import type { Point } from '../core/types/geometry'
import { messages } from '../i18n'
import { plan } from '../core/layer/operations'
import { style } from '../stores/library'
import { profile } from '../stores/drawing'
export function cloneStyle() {
  const v = style('brush')
  if (!v) return
  const b = v.brush,
    m = b.material
  return {
    ...v,
    brush: {
      ...b,
      material: {
        ...m,
        preserve: false,
        colors: { ...m.colors, on: false },
        pattern: { ...m.pattern, preserve: false },
      },
    },
  }
}
export function destination(
  t: Tab,
  config: Pick<ReturnType<typeof clone>, 'destination' | 'transfer' | 'retouch'> = clone(),
  healing = false,
) {
  const { destination, transfer, retouch } = config
  if (transfer !== 'clImage' || destination === 'clActive') return t
  const id = retouch[t.session]
  if (destination === 'clRetouch' && id && t.doc.layers.some((l) => l.id === id))
    return { ...t, doc: { ...t.doc, activeLayerId: id }, selected: [id] }
  const prefix = healing ? messages().hlName : messages().clName
  let i = 1
  const name = () => prefix + ' ' + String(i).padStart(2, '0')
  while (t.doc.layers.some((l) => l.name === name())) i++
  const result = plan(t.doc, t.selected, {
    kind: 'newLayer',
    values: {
      name: destination === 'clRetouch' ? name() : healing ? messages().healing : messages().stamp,
    },
  })
  if (!result) throw Error('brRaster')
  const { selected, ...patch } = result.after
  return { ...t, doc: { ...t.doc, ...patch }, selected }
}
export function prepare(t: Tab, p: Point, straight = false) {
  const state = clone(),
    slot = current(),
    src = sourceOf(slot)
  if (!src) throw Error(slot.source ? 'clUnavailable' : 'clHint')
  const target = destination(t)
  const mask = state.transfer !== 'clImage'
  if (mask && !target.doc.layers.find((l) => l.id === target.doc.activeLayerId)?.pasteMask)
    throw Error('clMaskMissing')
  const start = { x: p.x, y: p.y, session: t.session }
  const transform = mapping(slot, start)
  const snapshot = capture(src.tab.doc, src.layer.id, slot.scope, state.transfer)
  const read = transform.sampler(snapshot.sample(state.quality))
  const isNew = target.doc.layers.length !== t.doc.layers.length
  const label: Action = mask
    ? 'clMaskStroke'
    : state.destination === 'clRetouch'
      ? 'clRetouched'
      : isNew
        ? 'clNew'
        : src.tab.session !== t.session
          ? 'clCrossDoc'
          : straight
            ? 'clLine'
            : 'clStroke'
  const settings = profile('brush')
  return {
    target,
    mask,
    snapshot,
    label,
    settings,
    style: cloneStyle(),
    start,
    transform,
    paint: { read, mode: state.mode },
    compatible() {
      const s = clone()
      return (
        useWorkspace.getState().tool === 'stamp' &&
        s.index === state.index &&
        current() === slot &&
        s.transfer === state.transfer &&
        s.destination === state.destination &&
        sourceOf(slot)?.tab.doc === src.tab.doc
      )
    },
    complete() {
      if (slot.aligned && slot.anchor?.session !== t.session)
        editSlot({ anchor: start }, state.index)
      if (state.destination === 'clRetouch' && !mask)
        change({ retouch: { ...clone().retouch, [t.session]: target.doc.activeLayerId } })
      if (state.destination === 'clNew') change({ destination: 'clActive' })
    },
  }
}
export type ClonePlan = ReturnType<typeof prepare>
