import type { Action } from '../core/commands/layers'
import type { Tab } from '../stores/workspace'
import {
  available,
  indexed,
  precisionSchema,
  type Precision,
  type Mark,
  type Guide,
} from '../engines/precision/model'
import { settings, ui } from '../stores/precision'
import { messages } from '../i18n'
import { notice, errorMessage } from './lifecycle'
import { publish } from './smart'
import { readings } from '../engines/precision/math'
import { drawMark } from '../engines/precision/draw'
import { targets } from '../engines/transform/selection'
import { maskBounds } from '../engines/clipboard/mask'
import { render } from '../engines/file/output'
import { downloadProject } from './files'
export function commit(
  tab: Tab,
  type: Action,
  precision: Precision,
  resolution = tab.doc.resolution,
) {
  try {
    if (!(resolution > 0 && resolution <= 1e5)) throw Error('invalidSize')
    precisionSchema.parse(precision)
    publish(tab, type, { ...tab.doc, precision, resolution })
    return true
  } catch (e) {
    notice(errorMessage(e, 'precInvalid'))
    return false
  }
}
export function editable(p: Precision, ids: string[]) {
  const set = new Set(ids)
  return new Set(
    indexed(p)
      .filter((g) => set.has(g.id) && !g.locked && !settings().prefs.lock)
      .map((g) => g.id),
  )
}
export function changeGuides(
  tab: Tab,
  ids: string[],
  patch: Partial<Guide>,
  type: Action = 'guideEdit',
) {
  const p = available(tab.doc),
    selected = editable(p, ids)
  const flags = Object.keys(patch).every((k) => ['visible', 'locked'].includes(k))
  if (!flags && !selected.size) return notice(messages().precLocked)
  commit(tab, type, {
    ...p,
    guides: p.guides.map((g) =>
      (flags ? ids.includes(g.id) : selected.has(g.id))
        ? { ...g, ...patch, revision: g.revision + 1 }
        : g,
    ),
  })
}
export function removeGuides(tab: Tab, ids: string[]) {
  const p = available(tab.doc),
    selected = editable(p, ids)
  if (!selected.size) return notice(messages().precLocked)
  const t = messages()
  if (
    (ids.length > 1 || selected.size < ids.length) &&
    !confirm(
      t.precConfirm +
        ' ' +
        selected.size +
        ' / ' +
        ids.length +
        ' · ' +
        t.precLockOne +
        ' ' +
        (ids.length - selected.size),
    )
  )
    return
  if (commit(tab, 'guideDelete', { ...p, guides: p.guides.filter((g) => !selected.has(g.id)) }))
    ui({ selected: [] })
}
export function removeMarks(tab: Tab, id?: string) {
  const p = available(tab.doc)
  if (commit(tab, 'measureDelete', { ...p, marks: p.marks.filter((m) => id && m.id !== id) }))
    ui({ mark: undefined })
}
export function activeMark(s: Precision, id = settings().mark) {
  return s.marks.find((m) => m.id === id) ?? s.marks.at(-1)
}
export function describe(m: Mark, s: Precision, doc: Tab['doc']) {
  const v = readings(m, s, doc),
    t = messages(),
    n = (x: number) => +x.toFixed(4)
  return [
    v.value,
    m.points.map((p) => n(p.x) + ', ' + n(p.y)).join(' → ') + ' px',
    m.kind === 'area'
      ? t.precPerimeter +
        ' ' +
        n(v.perimeter) +
        ' ' +
        v.unit +
        ' · ' +
        m.points.length +
        ' · ' +
        n(v.box.width) +
        ' × ' +
        n(v.box.height) +
        ' px'
      : 'ΔX ' + n(v.dx) + '  ΔY ' + n(v.dy) + ' ' + v.unit + ' · ' + n(v.angle) + '°',
  ].join('\n')
}
export async function copyMark(tab: Tab, m: Mark) {
  try {
    await navigator.clipboard.writeText(describe(m, available(tab.doc), tab.doc))
  } catch {
    notice(messages().precCopyFailed)
  }
}
export function exportMarks(tab: Tab) {
  try {
    const { doc } = tab,
      s = available(doc),
      c = render(doc)
    for (const m of s.marks) if (m.dimension) drawMark(c, m, s, doc, (p) => p, false, true)
    c.canvas.toBlob((blob) => {
      c.canvas.width = c.canvas.height = 0
      if (blob) downloadProject(blob, doc.name + '-dimensions.png')
      else notice(messages().canvasError)
    })
  } catch (e) {
    notice(errorMessage(e, 'canvasError'))
  }
}
export function ranges(tab: Tab) {
  const sel = targets(tab)
  const layer = sel.leaves.length ? sel.area : undefined
  const mask = tab.selectionMask ? maskBounds(tab.selectionMask) : undefined
  return { layer, mask, sel }
}
