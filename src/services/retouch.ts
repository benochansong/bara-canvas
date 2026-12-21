import { layer } from './layerMask'
import { publish } from './smart'
import { valid } from './selection'
import { plan } from '../core/layer/operations'
import { LayerTree } from '../core/layer/tree'
import { messages } from '../i18n'
import { useWorkspace, type Tab } from '../stores/workspace'
import { attached } from '../engines/clipboard/mask'
import { build } from '../engines/selection/mask'
import { profile } from '../stores/drawing'
import { rt, beforeStroke, currentRT, activateRT } from '../stores/retouch'
import { operator } from '../engines/retouch/color'
import { direction, amount, labels, type Adjustment } from '../engines/retouch/model'
import { cloneStyle } from './clone'
import type { Action } from '../core/commands/layers'

export function createRetouch(t: Tab, settings: Adjustment, gray: boolean) {
  if (!valid(t) || t.pending || t.selected.length !== 1 || t.solo) throw Error('brSelect')
  const base = layer(t)
  if (!new LayerTree(t.doc.layers).visible(base)) throw Error('brHidden')
  const m = messages()
  const title = gray
    ? m.rtGrayTitle
    : settings.tool === 'rtSponge'
      ? m.rtColorTitle
      : m.rtLightTitle
  let i = 1
  const name = () => title + ' ' + String(i).padStart(2, '0')
  while (t.doc.layers.some((l) => l.name === name())) i++
  const result = plan(t.doc, t.selected, { kind: 'newLayer', values: { name: name() } })
  if (!result) throw Error('brRaster')
  const { selected, ...patch } = result.after
  const doc = { ...t.doc, ...patch }
  doc.layers = doc.layers.map((l) =>
    l.id !== doc.activeLayerId
      ? l
      : {
          ...l,
          blendMode: gray ? 'softLight' : 'normal',
          pasteMask: attached(l, build(doc)),
          retouch: { target: base.id, settings, gray },
        },
  )
  return { ...t, doc, selected }
}
export function editRetouch(t: Tab, command: 'rtCreate' | 'rtEdit' | 'rtChange' | 'rtLoad') {
  const l = layer(t),
    r = l.retouch,
    p = currentRT()
  if (command === 'rtCreate') {
    const next = createRetouch(t, p.settings, p.output === 'rtGray')
    publish(t, command, next.doc, next.selected)
    return
  }
  if (!r || !valid(t) || t.selected.length !== 1) return
  if (command === 'rtLoad') {
    activateRT({
      ...rt().profiles[r.settings.tool],
      settings: r.settings,
      output: r.gray ? 'rtGray' : 'rtMask',
    })
    return
  }
  if (!new LayerTree(t.doc.layers).allowed(l, 'pixels')) throw Error('brLocked')
  if (
    command === 'rtChange' &&
    (r.settings.tool !== p.settings.tool ||
      JSON.stringify(r.settings) === JSON.stringify(p.settings))
  )
    return
  if (command === 'rtEdit' && !l.pasteMask?.inverted && l.pasteMask?.pixels?.count === 0) return
  const change =
    command === 'rtEdit'
      ? { pasteMask: attached(l, build(t.doc)) }
      : { retouch: { ...r, settings: p.settings } }
  const layers = t.doc.layers.map((v) =>
    v !== l
      ? v
      : {
          ...l,
          ...change,
          contentRevision: l.contentRevision + 1,
          thumbnailRevision: l.thumbnailRevision + 1,
          modifiedAt: Date.now(),
        },
  )
  publish(t, command, { ...t.doc, layers })
}

export function prepareRT(t: Tab, alt = false) {
  const p = currentRT(),
    tool = p.settings.tool,
    settings = { ...p.settings, tool: direction(tool, alt) }
  const active = layer(t),
    old = active.retouch,
    mask = p.output !== 'rtDirect',
    gray = p.output === 'rtGray',
    erase = mask && rt().erase
  if (!valid(t) || t.pending || t.selected.length !== 1) throw Error('brSelect')
  if (!mask && old) throw Error('rtUseMask')
  if (erase && !old) throw Error('rtUseMask')
  const same = old && old.gray === gray && JSON.stringify(old.settings) === JSON.stringify(settings)
  const paint = erase || !!amount(settings)
  const target = mask && paint && !erase && !same ? createRetouch(t, settings, gray) : t
  if (!paint) return
  const tip = { ...profile('brush'), mode: 'normal' as const }
  const style = cloneStyle()
  if (style) style.brush.material.scatter = { ...style.brush.material.scatter, on: false }
  const key = labels(settings)
  const label: Action = mask
    ? erase
      ? 'rtMaskErase'
      : 'rtLocal'
    : key === 'rtDodge'
      ? 'rtDodgeStroke'
      : key === 'rtBurn'
        ? 'rtBurnStroke'
        : key
  beforeStroke(t.doc)
  return {
    target,
    mask,
    style,
    settings: tip,
    label,
    pressure: p.pressure,
    ink: { hex: erase ? '#000000' : '#ffffff', alpha: 100 },
    compose: mask ? undefined : operator(settings, tip.opacity / 100),
    compatible: () =>
      useWorkspace.getState().tool === tool && currentRT() === p && rt().erase === erase,
  }
}
export type RetouchPlan = NonNullable<ReturnType<typeof prepareRT>>
