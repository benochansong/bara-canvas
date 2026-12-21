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
import { ink } from '../stores/brush'
import { fb, currentFB, activateFB } from '../stores/local'
import { beforeStroke } from '../stores/retouch'
import { direction, inert, finger, type Settings } from '../engines/local/model'
import { StaticFilter } from '../engines/local/stroke'
import { Smudge } from '../engines/local/smudge'
import { capture } from '../engines/clone/source'
import { cloneStyle } from './clone'
import type { Action } from '../core/commands/layers'

function create(t: Tab, s: Settings, copy = false, local = true) {
  const base = layer(t)
  if (t.solo || t.pending || !valid(t) || t.selected.length !== 1) throw Error('brSelect')
  if (!new LayerTree(t.doc.layers).visible(base)) throw Error('brHidden')
  if (
    copy &&
    (base.clip ||
      t.doc.layers.some((l) => l.clip?.base === base.id) ||
      base.smart ||
      base.retouch ||
      base.localFilter ||
      base.type === 'group' ||
      base.type === 'background')
  )
    throw Error('brRaster')
  if (local && s.tool === 'fbSmudge') throw Error('fbInvalid')
  const m = messages(),
    title =
      s.tool === 'fbBlur'
        ? m.fbBlurTitle
        : s.tool === 'fbSharpen'
          ? m.fbSharpTitle
          : m.fbSmudgeTitle
  let i = 1
  const name = () => title + ' ' + String(i).padStart(2, '0')
  while (t.doc.layers.some((l) => l.name === name())) i++
  const r = plan(
    t.doc,
    t.selected,
    copy ? { kind: 'duplicateLayer' } : { kind: 'newLayer', values: { name: name() } },
  )
  if (!r) throw Error('brRaster')
  const { selected, ...patch } = r.after,
    doc = { ...t.doc, ...patch }
  doc.layers = doc.layers.map((l) =>
    l.id === doc.activeLayerId
      ? {
          ...l,
          name: name(),
          ...(local
            ? { pasteMask: attached(l, build(doc)), localFilter: { target: base.id, settings: s } }
            : {}),
        }
      : copy && l.id === base.id
        ? { ...l, visible: false }
        : l,
  )
  return { ...t, doc, selected }
}
function live(s: Settings): Settings {
  return { ...s, follow: false, scope: 'clBelow' }
}
export function editFB(t: Tab, command: 'fbCreate' | 'fbLoad' | 'fbChange' | 'fbReset') {
  const l = layer(t),
    r = l.localFilter,
    s = live(currentFB().settings)
  if (command === 'fbCreate') {
    const next = create(t, s)
    publish(t, command, next.doc, next.selected)
    return
  }
  if (!r || !valid(t) || t.selected.length !== 1) return
  if (command === 'fbLoad') {
    activateFB({ ...fb().profiles[r.settings.tool], settings: r.settings, output: 'fbLocal' })
    return
  }
  if (!new LayerTree(t.doc.layers).allowed(l, 'pixels')) throw Error('brLocked')
  if (
    command === 'fbChange' &&
    (s.tool !== r.settings.tool || JSON.stringify(r.settings) === JSON.stringify(s))
  )
    return
  if (command === 'fbReset' && !l.pasteMask?.inverted && l.pasteMask?.pixels?.count === 0) return
  const patch =
    command === 'fbReset'
      ? { pasteMask: attached(l, build(t.doc)) }
      : { localFilter: { ...r, settings: s } }
  const layers = t.doc.layers.map((v) =>
    v === l
      ? {
          ...l,
          ...patch,
          contentRevision: l.contentRevision + 1,
          thumbnailRevision: l.thumbnailRevision + 1,
          modifiedAt: Date.now(),
        }
      : v,
  )
  publish(t, command, { ...t.doc, layers })
}
function label(s: Settings, mask: boolean): Action {
  switch (s.tool) {
    case 'fbBlur':
      return mask
        ? 'fbMaskBlur'
        : s.blur === 'fbGaussian'
          ? 'fbGaussianStroke'
          : s.blur === 'fbSurface'
            ? 'fbSurfaceStroke'
            : 'fbBlurStroke'
    case 'fbSharpen':
      return mask ? 'fbMaskSharp' : s.sharpen === 'fbPass' ? 'fbPassStroke' : 'fbSharpStroke'
    case 'fbSmudge':
      return mask ? 'fbMaskSmudge' : finger(s) ? 'fbPaintStroke' : 'fbSmearStroke'
  }
}
export function prepareFB(t: Tab, alt = false) {
  if (!valid(t) || t.pending || t.selected.length !== 1) throw Error('brSelect')
  const p = currentFB(),
    tool = p.settings.tool,
    active = layer(t),
    old = active.localFilter
  let s = fb().profiles[direction(tool, alt)].settings
  const local = p.output === 'fbLocal',
    mask = p.output === 'fbMask',
    copy = p.output === 'fbCopy',
    separate = p.output === 'fbRetouch',
    erase = local && fb().erase
  if (tool === 'fbSmudge' && alt) s = { ...s, smudge: 'fbNormal', finger: !finger(s) }
  if (mask && !active.pasteMask) throw Error('drMissing')
  if (local) s = live(s)
  if (erase && !old) throw Error('rtUseMask')
  if (!erase && inert(s)) return
  const tree = new LayerTree(t.doc.layers)
  if (!tree.visible(active)) throw Error('brHidden')
  if (!local && !separate && !tree.allowed(active, 'pixels')) throw Error('brLocked')
  if (!local && !mask && !separate && !tree.allowed(active, 'alpha')) s = { ...s, preserve: true }
  const same = old && JSON.stringify(old.settings) === JSON.stringify(s)
  const target = copy || separate || (local && !same && !erase) ? create(t, s, copy, local) : t
  const settings = { ...profile('brush'), mode: 'normal' as const }
  const style = cloneStyle()
  const color = ink()
  const source = !local
    ? capture(t.doc, active.id, s.scope, mask ? 'clMask' : 'clImage', 64)
    : undefined
  const effect = source
    ? s.tool === 'fbSmudge'
      ? new Smudge(source, s, color, settings.opacity / 100, mask, t.doc.marquee?.active)
      : new StaticFilter(source, s, settings.opacity / 100, mask, separate)
    : undefined
  beforeStroke(t.doc)
  return {
    target,
    mask: mask || local,
    settings,
    style,
    compose: undefined,
    effect,
    label: local
      ? ((erase ? 'rtMaskErase' : same ? 'fbChange' : 'fbCreate') as Action)
      : label(s, mask),
    ink: local ? { hex: erase ? '#000000' : '#ffffff', alpha: 100 } : color,
    pressure: s.pressure,
    minimum: s.minimum,
    compatible: () =>
      useWorkspace.getState().tool === tool &&
      currentFB() === p &&
      (!local || fb().erase === erase),
  }
}
export type LocalPlan = NonNullable<ReturnType<typeof prepareFB>>
