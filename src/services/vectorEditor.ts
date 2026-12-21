import { create as zustand } from 'zustand'
import type { TextKey } from '../i18n'
import type { Action } from '../core/commands/layers'
import type { Layer } from '../core/layer/model'
import type { Point } from '../core/types/geometry'
import { LayerTree } from '../core/layer/tree'
import {
  type Vector,
  type Path,
  type Part,
  type Vectors,
  base,
  world,
  copyPath,
  createVector,
  path,
  vectorSchema,
  vectorsSchema,
  mapPath,
  validateVectors,
  duplicateVector,
  mapVector,
  shape,
} from '../engines/vector/model'
import {
  identity,
  inverse,
  mul,
  project,
  translate,
  type Matrix,
} from '../engines/transform/matrix'
import { type Tab, current, useWorkspace } from '../stores/workspace'
import { layer } from './layerMask'
import { target, usePaintPreview } from './brush'
import { maskActive, useBrush } from '../stores/brush'
import { getTab } from './selection'
import { publish } from './smart'
import { showPanel } from '../workspace/layout/store'
import { cancelDraft } from './maskEditor'
import { maskUI, useMasks } from './maskSession'
export const tools = [
  'pen',
  'vxCurve',
  'vxPoint',
  'vxDeletePoint',
  'vxConvert',
  'vxPick',
  'vxDirect',
] as const
export type Tool = (typeof tools)[number]
type Focus = {
  session: string
  owner: string
  slot: string
  parts: string[]
  points: string[]
  drawing?: string
}
type Draft = { t: Tab; action: Action; path: Path; v?: Vector }
type Confirm = { key: TextKey; yes: () => void }
type State = Focus & {
  tool: Tool
  color: string
  op: Part['op']
  draft?: Draft
  preserve: boolean
  snap: boolean
  transform?: { delta: Matrix; pivot: Point }
  clip?: Vector
  copied?: Path
  confirm?: Confirm
  busy?: () => void
  error?: TextKey
  traceError?: number
}
const clear = { parts: [] as string[], points: [] as string[], drawing: undefined }
const reset = { ...clear, slot: 'work', owner: '', session: '' }
export const useVector = zustand<State>(() => ({
  ...reset,
  tool: 'pen',
  color: '#39e3ff',
  op: 'wind',
  snap: true,
  preserve: true,
}))
export const vx = useVector.getState,
  setVector = useVector.setState
export const problem = (error: TextKey = 'vxFailed') => setVector({ error })
export const active = (t: Tab, s = vx()) =>
  s.session === t.session && s.owner === t.doc.activeLayerId
export const vectorTarget = (t: Tab, s = vx()) =>
  active(t, s) && s.slot === 'mask' && !!layer(t).vectorMask
export const live = (t: Tab) =>
  getTab()?.doc === t.doc && getTab()?.session === t.session && !getTab()?.pending
export const store = (t: Tab): Vectors => t.doc.vectors ?? { saved: [], version: 1 }
export function supports(t: Tab, l = layer(t)) {
  const tree = new LayerTree(t.doc.layers)
  return (
    !t.pending &&
    !t.solo &&
    l.type !== 'background' &&
    !l.localFilter &&
    !l.retouch &&
    tree.visible(l) &&
    tree.allowed(l, 'pixels')
  )
}
export function editable(t: Tab) {
  return live(t) && (!vectorTarget(t) || (supports(t) && t.selected.length === 1))
}
export function vector(t: Tab, s = vx()) {
  return (s.draft?.t.doc === t.doc && s.draft.v) || layer(t).vectorMask
}
export function local(t: Tab, s = vx()) {
  if (s.draft?.t.doc === t.doc) return s.draft.path
  if (vectorTarget(t, s)) return layer(t).vectorMask?.path
  return active(t, s) && s.slot !== 'work'
    ? store(t).saved.find((p) => p.id === s.slot)
    : store(t).work
}
const views = new WeakMap<Path, { key: string; path: Path }>()
export function documentPath(t: Tab, s = vx()) {
  const p = local(t, s)
  if (!p || !vectorTarget(t, s)) return p
  const m = world(layer(t), vector(t, s)!),
    key = m.join('/')
  let view = views.get(p)
  if (view?.key !== key) {
    view = { key, path: mapPath(p, m) }
    views.set(p, view)
  }
  return view.path
}
export function cancel() {
  vx().busy?.()
  if (usePaintPreview.getState().frame?.cancel === cancel)
    usePaintPreview.setState({ frame: undefined })
  setVector({ draft: undefined, transform: undefined, busy: undefined, confirm: undefined })
}
export function focus(t: Tab, slot = 'work', tool: Tool = 'vxDirect', panel = true) {
  if (!live(t)) return
  cancelDraft()
  cancel()
  useMasks.getState().cancel?.()
  maskUI({ view: 'normal' })
  target(t, false)
  useWorkspace.getState().selectTool('pen')
  setVector({
    ...clear,
    slot,
    tool,
    session: t.session,
    owner: t.doc.activeLayerId,
    traceError: undefined,
  })
  if (panel) showPanel(slot === 'mask' ? 'properties' : 'vxPaths')
}
export function chooseTool(t: Tab, tool: Tool) {
  if (!active(t) || useWorkspace.getState().tool !== 'pen')
    focus(t, vectorTarget(t) ? 'mask' : 'work', tool)
  else {
    cancel()
    setVector({ tool })
  }
}
export function leave() {
  cancel()
  setVector(reset)
  if (useWorkspace.getState().tool === 'pen') useWorkspace.getState().selectTool('hand')
}
export const ask = (key: TextKey, yes: () => void) => setVector({ confirm: { key, yes } })
export const snapshot = (): Focus => {
  const { slot, session, points, owner, parts, drawing } = vx()
  return { slot, session, points, owner, parts, drawing }
}
const targets = new WeakMap<object, { before: Focus; after: Focus }>()
export function save(
  t: Tab,
  action: Action,
  layers = t.doc.layers,
  vectors = t.doc.vectors,
  slot = vx().slot,
  owner = t.doc.activeLayerId,
  selection: Partial<Focus> = {},
) {
  if (!live(t)) return
  const before = snapshot()
  try {
    if (vectors !== t.doc.vectors) vectorsSchema.parse(vectors)
    for (const l of layers)
      if (l.vectorMask && !t.doc.layers.includes(l)) vectorSchema.parse(l.vectorMask)
    validateVectors(layers, vectors)
    const changed = owner !== t.doc.activeLayerId
    publish(
      t,
      action,
      { ...t.doc, vectors, layers, activeLayerId: owner },
      changed ? [owner] : t.selected,
    )
    const now = getTab()!
    if (now.stateId === t.stateId) return
    const step = now.past.at(-1)
    const after = {
      ...(changed || slot !== before.slot ? reset : before),
      owner,
      slot,
      session: t.session,
      ...selection,
    }
    setVector(after)
    if (step) targets.set(step, { before, after })
    return true
  } catch {
    problem()
  }
}
export const setLayer = (l: Layer, vectorMask?: Vector): Layer => ({
  ...l,
  vectorMask,
  thumbnailRevision: l.thumbnailRevision + 1,
  modifiedAt: Date.now(),
})
export function replaceVector(
  t: Tab,
  v: Vector | undefined,
  action: Action,
  selection: Partial<Focus> = {},
) {
  if (!supports(t) || !live(t) || t.selected.length !== 1) return problem('vxProtected')
  const l = layer(t)
  if (l.vectorMask === v) return
  const layers = t.doc.layers.map((a) => (a === l ? setLayer(a, v) : a))
  return save(t, action, layers, t.doc.vectors, v ? 'mask' : 'work', l.id, selection)
}
export function preview(t: Tab, p: Path, action: Action, v?: Vector) {
  if (!editable(t)) return problem('vxProtected')
  try {
    if (vectorTarget(t)) {
      const original = layer(t).vectorMask!
      const m = v ?? { ...original, path: mapPath(p, inverse(world(layer(t), original))) }
      v = { ...m, revision: original.revision + 1 }
      p = v.path
      const doc = {
        ...t.doc,
        layers: t.doc.layers.map((l) => (l === layer(t) ? setLayer(l, v) : l)),
      }
      usePaintPreview.setState({ frame: { doc, source: t.doc, session: t.session, cancel } })
    }
    setVector({ draft: { t, action, path: p, v } })
  } catch {
    cancel()
    problem()
  }
}
export function commit(selection: Partial<Focus> = {}, prior?: Focus) {
  const d = vx().draft
  cancel()
  if (!d || !live(d.t)) return
  const { t, path: p, v, action } = d
  if (prior) {
    selection = { ...snapshot(), ...selection }
    setVector(prior)
  }
  if (v) {
    const original = layer(t).vectorMask
    if (
      original &&
      ((action === 'vxDensity' && v.density === original.density) ||
        (action === 'vxFeather' && v.feather === original.feather))
    )
      return
    return replaceVector(t, v, action, selection)
  }
  const a = store(t),
    slot = active(t) ? vx().slot : 'work'
  const next = { ...p, revision: p.revision + 1 }
  const vectors =
    slot === 'work'
      ? { ...a, work: next }
      : { ...a, saved: a.saved.map((b) => (b.id === slot ? next : b)) }
  return save(t, action, t.doc.layers, vectors, slot, t.doc.activeLayerId, selection)
}
export function edit(t: Tab, p: Path, action: Action, selection: Partial<Focus> = {}) {
  preview(t, p, action)
  return commit(selection)
}
export function properties(t: Tab, patch: Partial<Vector>, action: Action, immediate = true) {
  if (!vectorTarget(t)) return
  const v = vector(t)!
  if (immediate && Object.entries(patch).every(([k, value]) => v[k as keyof Vector] === value))
    return
  preview(t, v.path, action, { ...v, ...patch })
  if (immediate) commit()
}
export function work(t: Tab, p: Path, action: Action = 'vxNew') {
  const a = store(t)
  const saved = a.work?.parts.length ? [...a.saved, a.work] : a.saved
  if (
    save(
      t,
      action,
      t.doc.layers,
      { version: 1, work: p, saved },
      'work',
      t.doc.activeLayerId,
      clear,
    )
  )
    focus(getTab()!, 'work', action === 'vxNew' ? 'pen' : 'vxDirect', false)
}
export function saveWork(t: Tab, name: string) {
  const a = store(t)
  if (!a.work?.parts.length) return
  const item = { ...a.work, name }
  save(
    t,
    'vxSave',
    t.doc.layers,
    { version: 1, saved: [...a.saved, item] },
    item.id,
    t.doc.activeLayerId,
    clear,
  )
}
export function deletePath(t: Tab) {
  if (vectorTarget(t)) return replaceVector(t, undefined, 'vxRemove', clear)
  const a = store(t),
    slot = vx().slot
  if (!local(t)) return
  save(
    t,
    'vxDelete',
    t.doc.layers,
    slot === 'work'
      ? { ...a, work: undefined }
      : { ...a, saved: a.saved.filter((p) => p.id !== slot) },
    'work',
    t.doc.activeLayerId,
    clear,
  )
}
export function create(t: Tab, mode: 'show' | 'hide' | 'current' | 'work' | 'shape', name: string) {
  const l = layer(t)
  if (l.vectorMask || !supports(t) || t.selected.length !== 1) return problem('vxProtected')
  const p =
    mode === 'work'
      ? store(t).work
      : mode === 'current'
        ? documentPath(t)
        : path(name, mode === 'shape' ? [shape(box(t), true)] : [])
  if (
    !p ||
    ((mode === 'current' || mode === 'work') && !p.parts.length) ||
    p.parts.some((s) => new Set(s.anchors.map((a) => a.x + ',' + a.y)).size < 3)
  )
    return problem('vxNeed')
  const ok = () => {
    if (!live(t)) return
    const mask = createVector(
      l,
      { ...p, visible: true, parts: p.parts.map((s) => ({ ...s, closed: true })) },
      mode === 'show' ? 'show' : 'hide',
    )
    if (replaceVector(t, mask, 'vxCreate', clear))
      focus(getTab()!, 'mask', p.parts.length ? 'vxDirect' : 'pen')
  }
  if (p.parts.some((s) => !s.closed)) ask('vxOpenWarn', ok)
  else ok()
}
export const box = (t: Tab) => ({
  x: t.doc.width * 0.2,
  y: t.doc.height * 0.2,
  width: t.doc.width * 0.6,
  height: t.doc.height * 0.6,
})
export function addShape(t: Tab, ellipse: boolean, name: string) {
  const p = documentPath(t) ?? path(name)
  const b = box(t),
    part = shape(
      p.parts.length
        ? { x: b.x + b.width / 4, y: b.y + b.height / 4, width: b.width / 2, height: b.height / 2 }
        : b,
      ellipse,
      vx().op,
    )
  edit(t, { ...p, parts: [...p.parts, part] }, 'vxShape', { ...clear, parts: [part.id] })
}
export function toClipboard(t: Tab) {
  if (layer(t).vectorMask)
    setVector({
      clip: mapVector(
        layer(t).vectorMask!,
        layer(t).vectorMask!.linked ? base(layer(t)) : identity,
      ),
    })
}
export function transfer(t: Tab, dest: string, mode: 'copy' | 'move' | 'paste') {
  const from = layer(t),
    l = t.doc.layers.find((a) => a.id === dest)
  if (
    !l ||
    !live(t) ||
    !supports(t, l) ||
    (mode !== 'paste' && from.id === dest) ||
    (mode === 'move' && !supports(t, from))
  )
    return problem('vxProtected')
  const src = mode === 'paste' ? vx().clip : from.vectorMask
  if (!src) return
  const yes = () => {
    if (!live(t)) return
    const source = mode === 'move' ? src : duplicateVector(src)
    const m = source.linked
      ? mul(inverse(base(l)), mode === 'paste' ? identity : base(from))
      : identity
    const layers = t.doc.layers.map((a) =>
      a === l ? setLayer(a, mapVector(source, m)) : mode === 'move' && a === from ? setLayer(a) : a,
    )
    if (
      save(t, mode === 'move' ? 'vxMove' : 'vxCopyTo', layers, t.doc.vectors, 'mask', l.id, clear)
    )
      focus(getTab()!, 'mask', 'vxDirect', false)
  }
  if (l.vectorMask) ask('vxConflict', yes)
  else yes()
}
export function transform(t: Tab, delta: Matrix, pivot?: Point) {
  const p = local(t, { ...vx(), draft: undefined })
  if (!p || !editable(t)) return
  const s = vx(),
    v = vectorTarget(t) ? layer(t).vectorMask : undefined,
    l = layer(t)
  if (
    v &&
    (!new LayerTree(t.doc.layers).allowed(l, 'transform') ||
      !new LayerTree(t.doc.layers).allowed(l, 'position'))
  )
    return problem('vxProtected')
  const partial = s.points.length || (s.parts.length && s.parts.length !== p.parts.length)
  try {
    inverse(delta)
    if (v && !partial) {
      const m = mul(delta, world(l, v))
      preview(t, p, 'vxTransform', {
        ...v,
        origin: pivot ? project(inverse(m), pivot) : v.origin,
        transform: v.linked ? mul(inverse(base(l)), m) : m,
      })
    } else {
      const map = v ? world(l, v) : identity
      const selected = new Set(s.points.length ? s.points : s.parts)
      const next = mapPath(
        p,
        mul(inverse(map), mul(delta, map)),
        (a, b) => !partial || selected.has(s.points.length ? a.id : b.id),
      )
      preview(t, next, 'vxTransform', v ? { ...v, path: next } : undefined)
    }
  } catch {
    problem()
  }
}
export function nudge(t: Tab, x: number, y: number) {
  if (!documentPath(t)) return
  transform(t, translate(x, y))
  commit()
}
export function duplicate(t: Tab, name: string) {
  const p = documentPath(t)
  if (p) work(t, copyPath(p, name), 'vxDuplicate')
}
useWorkspace.subscribe((state, old) => {
  const t = current(state),
    prev = current(old)
  if (t?.doc !== prev?.doc || t?.pending || state.tool !== old.tool) {
    cancel()
    if (!t || t.session !== prev?.session || t.doc.activeLayerId !== prev.doc.activeLayerId)
      setVector(reset)
    if (t && prev && t.session === prev.session && t.stateId !== prev.stateId) {
      const redo = t.past.at(-1),
        undo = t.future.at(-1)
      const info =
        undo?.afterId === prev.stateId
          ? targets.get(undo)?.before
          : redo?.beforeId === prev.stateId
            ? targets.get(redo)?.after
            : undefined
      if (info) setVector(info)
    }
    if (state.tool !== 'pen' && old.tool === 'pen') setVector(reset)
  }
})
useBrush.subscribe(() => {
  const t = getTab()
  if (t && maskActive(t) && active(t)) leave()
})
