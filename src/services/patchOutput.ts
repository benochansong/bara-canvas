import { plan } from '../core/layer/operations'
import { messages } from '../i18n'
import { defaults } from '../engines/brush/settings'
import { attached } from '../engines/clipboard/mask'
import { at, pixels } from '../engines/selection/mask'
import { index } from '../engines/healing/model'
import { write } from './healingTiles'
import type { Draft, FillResult } from '../engines/patch/model'
import type { Action } from '../core/commands/layers'
import { retouchCopy } from './retouchCopy'
import { useWorkspace, type Tab } from '../stores/workspace'
import { layer } from './layerMask'
import { publish } from './smart'
import { reason } from './brush'
import { resources } from './resources'
import { valid, getTab } from './selection'
const retouch = new Map<string, string>()
useWorkspace.subscribe((w, prev) => {
  if (w.tabs.length >= prev.tabs.length) return
  const open = new Set(w.tabs.map((t) => t.session))
  for (const session of retouch.keys()) if (!open.has(session)) retouch.delete(session)
})
function target(t: Tab, d: Draft) {
  const { o } = d
  if (o.output === 'hlActive') return t
  if (o.output === 'ptDuplicate') return retouchCopy(t)
  const id = retouch.get(t.session)
  if (o.output === 'hlRetouch' && id && t.doc.layers.some((l) => l.id === id))
    return { ...t, selected: [id], doc: { ...t.doc, activeLayerId: id } }
  const prefix = o.auto ? messages().ptFillName : messages().ptName
  let n = 1
  const name = () => prefix + ' ' + String(n).padStart(2, '0')
  while (t.doc.layers.some((l) => l.name === name())) n++
  const op = plan(t.doc, [t.doc.activeLayerId], { kind: 'newLayer', values: { name: name() } })
  if (!op) throw Error('brRaster')
  const { selected, ...patch } = op.after
  return { ...t, selected, doc: { ...t.doc, ...patch } }
}
export function commit(t: Tab, d: Draft, r: FillResult) {
  if (!valid(t) || getTab()?.doc !== t.doc) throw Error('smartStale')
  const { o, protection: p } = d,
    dest = target(t, d),
    issue = reason(dest, false)
  if (issue) throw Error(issue)
  const { box, rgb } = r,
    masked = o.output === 'ptMasked',
    current = o.output === 'hlActive' || o.output === 'ptDuplicate'
  const alpha = r.coverage.map((v, i) =>
    p &&
    o.guard !== 'ptExclude' &&
    at(p, box.x + (i % box.width), box.y + Math.floor(i / box.width))
      ? 0
      : v,
  )
  const coverage = masked ? alpha.map((v) => (v ? 1 : 0)) : alpha
  const painted = write(
    dest,
    box,
    { rgb, coverage },
    { s: defaults },
    { output: current ? 'hlActive' : 'hlNew', transparent: o.protectAlpha },
  )
  if (!painted) throw Error('hlEmpty')
  const l = layer({ ...dest, doc: painted })
  try {
    if (masked) {
      const mask = pixels(painted, box, (x, y) => Math.round(255 * (alpha[index(box, x, y)] ?? 0)))
      painted.layers = painted.layers.map((v) =>
        v === l ? { ...l, pasteMask: attached(l, mask) } : v,
      )
    }
    const action: Action = o.auto
      ? o.intent === 'ptTexture'
        ? 'ptFill'
        : o.intent
      : o.output === 'hlRetouch'
        ? 'ptRetouchAction'
        : o.rotation || o.flipX || o.flipY || o.sx !== 100 || o.sy !== 100
          ? 'ptTransformAction'
          : o.output === 'ptMasked'
            ? 'ptNewAction'
            : o.mode === 'ptSource'
              ? 'ptSourceAction'
              : 'ptDestAction'
    publish(t, action, painted, dest.selected)
    if (o.output === 'hlRetouch') retouch.set(t.session, l.id)
  } catch (e) {
    resources.release(l.resourceId!)
    throw e
  }
}
