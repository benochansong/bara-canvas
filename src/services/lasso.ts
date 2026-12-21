import { configureMagnet, mg } from '../stores/magnetic'
import type { Meta } from '../engines/magnetic/model'
import {
  box,
  collapse,
  runIndices,
  clean,
  History,
  node,
  segment,
  shift,
  spliceEdge,
  valid,
  maxPoints,
  type Node,
  type Outline,
  type SavedPath,
} from '../engines/lasso/path'
import { calculate, stop } from '../engines/lasso/worker'
import { remember } from '../engines/selection/contours'
import { useLasso, configure, idle, lp, update } from '../stores/lasso'
import { ui, prefs } from '../stores/selection'
import { active, apply, base, getTab, record, valid as current } from './selection'
import type { Tab } from '../stores/workspace'
import type { Point } from '../core/types/geometry'

let history = new History(),
  generation = 0
export function interrupt() {
  generation++
  stop()
  if (lp().preview) ui({ draft: undefined })
  update({ busy: false })
}
export function discard() {
  interrupt()
  if (lp().preview) ui({ quick: false })
  history = new History()
  update({ ...idle, revision: lp().revision + 1, menu: undefined })
}
function sync() {
  interrupt()
  update({
    path: history.value,
    pick: [],
    edge: -1,
    replace: false,
    compare: false,
    error: undefined,
    revision: lp().revision + 1,
    undo: !!history.before.length,
    redo: !!history.after.length,
  })
}
export function push(points: Node[], closed = lp().path.closed, magnetic?: Meta) {
  if (points.length > maxPoints) {
    update({ error: 'lpLimit' })
    return
  }
  if (closed && !valid(points)) {
    update({ error: 'lpInvalid' })
    return
  }
  if (magnetic && magnetic.anchors.length > 10000) {
    update({ error: 'lpLimit' })
    return
  }
  history.push({ points, closed, magnetic })
  sync()
}
export function travel(redo = false) {
  history.travel(redo)
  sync()
}
export function select(pick: number[], edge = -1) {
  update({ pick, edge, replace: false, error: undefined })
}
export function nudge(delta: Point) {
  const { pick, path, edge } = lp()
  if (!pick.length) return
  push(shift(path.points, pick, delta))
  select(pick, edge)
}
export function insert(i: number, p: Point) {
  const a = lp().path.points
  push(spliceEdge(a, i, [node(p)], a[(i + 1) % a.length]!.k))
  select([i + 1])
}
export function edit(kind: 'line' | 'free' | 'smooth' | 'delete' | 'corner' | 'soft' | 'reset') {
  const {
    path: { points },
    pick,
    edge,
    original,
  } = lp()
  if (kind === 'delete') {
    const remove = new Set(edge < 0 ? pick : pick.slice(1))
    if (remove.size) push(points.filter((_, i) => !remove.has(i)))
  } else if (kind === 'corner' || kind === 'soft') {
    const ids = new Set(pick)
    push(points.map((p, i) => (ids.has(i) ? node(p, kind === 'corner' ? 'line' : 'smooth') : p)))
    select(pick)
    if (kind === 'soft') configure({ smooth: lp().options.smooth || 45 })
  } else if (edge >= 0) {
    if (kind === 'reset') {
      const previous =
        history.before
          .slice()
          .reverse()
          .find((o) => o.closed && o.points[edge] && o.points[edge - 1] === points[edge - 1]) ??
        original
      if (previous?.points[edge]) {
        const indices = runIndices(previous.points, edge)
        if (indices[0] !== edge) return
        const dest = collapse(points, pick).slice()
        dest[edge] = previous.points[edge]!
        const last = previous.points[indices.at(-1)!]!
        dest[(edge + 1) % dest.length] = last
        push(
          spliceEdge(
            dest,
            edge,
            indices.slice(1, -1).map((i) => previous.points[i]!),
            last.k,
          ),
        )
      }
    } else {
      const result = segment(collapse(points, pick), edge, kind)
      push(result)
      if (lp().path.points === result) select(runIndices(result, edge), edge)
    }
  }
}
export function close(forceEdit = false) {
  const v = lp()
  if (v.busy) return
  if (!v.path.closed) {
    const points = clean(v.path.points)
    if (!valid(points)) {
      update({ error: 'lpInvalid' })
      return
    }
    const shape = { points, closed: true }
    if (!v.original) update({ original: shape })
    push(points, true)
    if (forceEdit || v.options.edit) return
  }
  void compute('apply')
}
export function resetPath() {
  const original = lp().original
  if (original) push(original.points, true)
}
export function preview() {
  const next = !lp().preview
  interrupt()
  update({ preview: next })
  if (next) ui({ hidden: false, quick: true })
  else ui({ quick: false })
}
function fail(e: unknown) {
  const k = e instanceof Error ? e.message : ''
  update({ error: k === 'lpEmpty' || k === 'lpLimit' || k === 'lpInvalid' ? k : 'selError' })
}
export async function compute(
  action: 'apply' | 'preview' | 'simplify' | 'smooth' | 'save',
  name?: string,
  id?: string,
) {
  const t = getTab(),
    v = lp()
  if (!t || t.pending || !v.path.points.length) return
  interrupt()
  const token = generation
  const { options: o, mode = o.mode } = v,
    revision = base(t).revision
  const processOnly = action !== 'apply' && action !== 'preview'
  const settings = {
    ...o,
    ...(v.path.magnetic ? { corner: 55, deviation: 1 } : {}),
    smooth: action === 'simplify' ? 0 : action === 'smooth' ? o.smooth || 40 : o.smooth,
    simplify:
      v.path.magnetic || action === 'smooth'
        ? 0
        : action === 'simplify'
          ? o.simplify || 0.5
          : o.simplify,
  }
  update({ busy: true, error: undefined })
  try {
    const result = await calculate({
      width: t.doc.width,
      height: t.doc.height,
      points: v.path.points,
      old: processOnly ? undefined : active(t),
      mode,
      settings,
      processOnly,
    })
    if (
      !result ||
      token !== generation ||
      !current(t) ||
      revision !== base(getTab()!).revision ||
      v.revision !== lp().revision ||
      v.options !== lp().options
    )
      return
    const { mask, points, lines } = result
    if (action === 'save') {
      const prev = base(t).paths?.find((s) => s.id === id)
      const slot: SavedPath = {
        id: prev?.id ?? crypto.randomUUID(),
        version: 1,
        name: name!.trim(),
        closed: true,
        created: prev?.created ?? Date.now(),
        revision: (prev?.revision ?? 0) + 1,
        points: v.path.magnetic ? v.path.points : points,
        magnetic: v.path.magnetic
          ? { ...v.path.magnetic, settings: mg().options, smooth: o.smooth }
          : undefined,
        original: prev?.original ?? box(points),
        rule: o.rule,
        aa: o.aa,
        radius: o.radius,
      }
      const paths = base(t).paths ?? []
      record(t, prev ? 'lpUpdate' : v.path.magnetic ? 'mgSave' : 'lpSave', {
        paths: prev ? paths.map((s) => (s === prev ? slot : s)) : [...paths, slot],
      })
      update({ source: slot.id, panel: undefined, revision: v.revision + 1 })
    } else if (processOnly) {
      push(points, true)
      configure(action === 'smooth' ? { smooth: 0 } : { simplify: 0 })
    } else if (mask && lines) {
      remember(mask, lines)
      if (action === 'preview') {
        ui({ draft: { session: t.session, mask }, hidden: false })
        return
      }
      const cmd = v.path.magnetic
        ? (
            {
              replace: v.source ? 'mgLoad' : 'lpMagnetic',
              add: 'mgAdd',
              subtract: 'mgSubtract',
              intersect: 'mgIntersect',
            } as const
          )[mode]
        : mode === 'replace'
          ? v.source
            ? 'lpConvert'
            : o.type
          : ({ add: 'lpAdd', subtract: 'lpSubtract', intersect: 'lpIntersect' } as const)[mode]
      if (!result.unchanged) apply(t, mask, 'replace', cmd)
      discard()
    }
  } catch (e) {
    if (token === generation) fail(e)
  } finally {
    if (token === generation) update({ busy: false })
  }
}
export function loadPath(s: SavedPath, convert = false) {
  discard()
  if (s.magnetic) configureMagnet(s.magnetic.settings)
  configure({
    type: s.magnetic
      ? 'lpMagnetic'
      : lp().options.type === 'lpMagnetic'
        ? 'lpPolygon'
        : lp().options.type,
    rule: s.rule,
    radius: s.radius,
    aa: s.aa,
    simplify: 0,
    smooth: s.magnetic?.smooth ?? 0,
  })
  const path: Outline = { points: s.points, closed: true, magnetic: s.magnetic }
  history.value = path
  update({ source: s.id, original: path, mode: lp().options.mode, panel: undefined })
  sync()
  if (convert) void compute('apply')
}
export function manage(
  t: Tab,
  s: SavedPath,
  action: 'lpDelete' | 'lpDuplicate' | 'lpRename',
  name: string,
) {
  try {
    const paths = base(t).paths ?? [],
      id = crypto.randomUUID()
    const next =
      action === 'lpDelete'
        ? paths.filter((p) => p.id !== s.id)
        : action === 'lpRename'
          ? paths.map((p) =>
              p.id === s.id ? { ...p, name: name.trim(), revision: s.revision + 1 } : p,
            )
          : [...paths, { ...s, name: name.trim(), id, created: Date.now(), revision: 1 }]
    record(t, action, { paths: next })
    if (action === 'lpDelete' && lp().source === s.id) update({ source: undefined })
    update({ error: undefined, revision: lp().revision + 1 })
  } catch (e) {
    fail(e)
  }
}
export function watchPreview() {
  let timer = 0
  function schedule() {
    clearTimeout(timer)
    if (lp().preview && lp().path.points.length >= 3)
      timer = window.setTimeout(() => {
        if (!lp().busy) void compute('preview')
      }, 180)
  }
  const off = subscribePreview(schedule)
  schedule()
  return () => {
    clearTimeout(timer)
    off()
    if (lp().preview && prefs().draft) ui({ draft: undefined })
  }
}
function subscribePreview(schedule: () => void) {
  return useLasso.subscribe((v, b) => {
    if (v.options !== b.options || v.preview !== b.preview || v.revision !== b.revision) {
      if (v.busy && v.options !== b.options) interrupt()
      schedule()
    }
  })
}
