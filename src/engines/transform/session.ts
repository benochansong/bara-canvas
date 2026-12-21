import { contentBox, placement, type Placement } from './clipped'
import { align } from '../../stores/alignment'
import { physicalToDocument } from '../precision/math'
import { objects, plain } from '../alignment/bounds'
import { LayerTree } from '../../core/layer/tree'
import { recordFault } from '../../services/faults'
import { create } from 'zustand'
import { z } from 'zod'
import { Command, type Action, type EditState } from '../../core/commands/layers'
import type { Point } from '../../core/types/geometry'
import type { Layer } from '../../core/layer/model'
import { current, useWorkspace, type Tab } from '../../stores/workspace'
import { useHistoryPrefs } from '../../stores/history'
import { applyMatrix, targets, type Alignment } from './selection'
import {
  around,
  identity,
  inverse,
  mul,
  scale,
  rotate,
  translate,
  homography,
  decompose,
  reference,
  project,
  guard,
  pt,
  sub,
  shear,
  type Matrix,
  type Quad,
} from './matrix'

export const modes = [
  'transformScale',
  'transformRotate',
  'transformSkew',
  'distort',
  'perspective',
] as const
export type Mode = (typeof modes)[number]
export const presets = [
  'flipX',
  'flipY',
  'rotateRight',
  'rotateLeft',
  'halfTurn',
  'clearRotation',
  'clearSkew',
  'clearProjection',
] as const
const prefs = z.object({
  pick: z.enum(['pickOff', 'layer', 'pickGroup']),
  controlsBox: z.boolean(),
  showPivot: z.boolean(),
  lockRatio: z.boolean(),
  smartGuides: z.boolean(),
  snapEnabled: z.boolean(),
  snapPixels: z.boolean(),
  showMeasure: z.boolean(),
  guideColor: z.string().regex(/^#[a-f0-9]{6}$/i),
  nudge: z.number().min(0.00001).max(1000),
  bigNudge: z.number().min(0.00001).max(1000),
  angleStep: z.number().min(0.1).max(180),
  snapDistance: z.number().min(0).max(60),
  minAlpha: z.number().int().min(1).max(255),
})
const key = 'bara.move.1'
function defaults(): z.infer<typeof prefs> {
  try {
    return prefs.parse(JSON.parse(localStorage.getItem(key) ?? ''))
  } catch {
    return {
      pick: 'layer',
      controlsBox: true,
      showPivot: true,
      lockRatio: true,
      smartGuides: true,
      snapEnabled: true,
      snapPixels: false,
      showMeasure: true,
      guideColor: '#ff3bbf',
      nudge: 1,
      bigNudge: 10,
      angleStep: 15,
      snapDistance: 6,
      minAlpha: 1,
    }
  }
}
export type Session = {
  clipEdit?: boolean
  outside?: boolean
  delta?: Matrix
  id: string
  source: Tab
  draft: EditState
  mode: Mode
  action: Action
  free: boolean
  pivot: Point
  quad: Quad
  custom: boolean
}
type UI = {
  settings: ReturnType<typeof defaults>
  active?: Session
  problem?: 'badTransform' | 'lockedTransform'
  guides?: Partial<Point>
  readout?: string
  panel?: 'alignLayers' | 'movePrefs' | 'transformInfo'
  next?: () => void
  dragging: boolean
}
export const useMove = create<UI>(() => ({ settings: defaults(), dragging: false }))
export const change = useMove.setState,
  move = useMove.getState,
  workspace = useWorkspace.getState
export function setting(v: Partial<UI['settings']>) {
  const p = prefs.safeParse({ ...move().settings, ...v })
  if (!p.success) return
  change({ settings: p.data })
  try {
    localStorage.setItem(key, JSON.stringify(p.data))
  } catch {
    /* in-memory settings remain available */
  }
}
export function safe(fn: () => void) {
  try {
    fn()
  } catch (e) {
    const problem =
      e instanceof Error && e.message === 'lockedTransform' ? 'lockedTransform' : 'badTransform'
    recordFault(problem, 'transform', e)
    change({ problem })
  }
}
export function begin(
  tab: Tab,
  free = true,
  mode: Mode = 'transformScale',
  state: EditState = tab,
  transform = free,
) {
  const { allowed, canTransform, leaves, quad } = targets(state, transform)
  if (!allowed || (free && !canTransform) || tab.pending) throw Error('lockedTransform')
  const custom = leaves.length === 1 ? leaves[0]!.pivot : undefined
  return {
    source: tab,
    draft: state,
    id: crypto.randomUUID(),
    free,
    mode,
    action: 'freeTransform',
    quad,
    pivot: custom ?? reference(quad),
    custom: !!custom,
  } satisfies Session
}
export function start(mode: Mode = 'transformScale') {
  safe(() => {
    const t = current(workspace())
    if (!t) return
    const active = move().active
    const s = active ? { ...active, mode } : begin(t, true, mode)
    workspace().selectTool('move')
    change({ active: s, problem: undefined })
  })
}
export function preview(
  s: Session,
  m: Matrix,
  action: Action,
  pivot = project(m, s.pivot),
  custom = s.custom,
  quality?: Layer['interpolation'],
): Session {
  const draft = applyMatrix(
    s.draft,
    m,
    custom ? pivot : undefined,
    quality,
    s.free || (action !== 'moveLayer' && action !== 'duplicateMove'),
  )
  return {
    ...s,
    delta: mul(m, s.delta ?? identity),
    draft,
    pivot,
    custom,
    action,
    quad: s.quad.map((p) => project(m, p)) as Quad,
  }
}
export function changed(a: EditState, b: EditState) {
  return (
    a.doc.layers.length !== b.doc.layers.length ||
    a.doc.layers.some((l, i) => {
      const v = b.doc.layers[i]!
      if (v === l) return false
      return (
        l.id !== v.id ||
        l.interpolation !== v.interpolation ||
        l.pivot?.x !== v.pivot?.x ||
        l.pivot?.y !== v.pivot?.y ||
        Math.abs(l.x - v.x) > 1e-9 ||
        Math.abs(l.y - v.y) > 1e-9 ||
        l.transform.some((p, k) => Math.abs(p - v.transform[k]!) > 1e-10) ||
        l.projection?.[0] !== v.projection?.[0] ||
        l.projection?.[1] !== v.projection?.[1]
      )
    })
  )
}
export function cancel() {
  change({
    active: undefined,
    readout: undefined,
    problem: undefined,
    guides: undefined,
    dragging: false,
    next: undefined,
  })
}
export function apply(s = move().active, gesture?: string) {
  if (!s) return
  const t = current(workspace())
  guard(t?.session === s.source.session && t.doc.layers === s.source.doc.layers && !t.pending)
  if (changed(s.source, s.draft)) {
    const tree = new LayerTree(s.source.doc.layers)
    const direct = new Set(tree.roots(s.source.selected).flatMap((r) => tree.branch(r)))
    const command = new Command(
      s.clipEdit
        ? s.action === 'cxFit' ||
          s.action === 'cxFill' ||
          s.action === 'cxCenter' ||
          s.action === 'cxReset'
          ? s.action
          : 'cxEdit'
        : s.action !== 'duplicateMove' &&
            targets(s.source, s.free || s.action !== 'moveLayer').leaves.some((l) => !direct.has(l))
          ? s.action === 'moveLayer'
            ? 'moveLinked'
            : 'transformLinked'
          : s.free
            ? 'freeTransform'
            : s.action,
      s.source,
      s.draft,
      [],
      useHistoryPrefs.getState().coalesce ? gesture : undefined,
    )
    guard(workspace().record(t.session, command))
    if (s.delta) workspace().patch(t.session, (tab) => ({ ...tab, repeatMatrix: s.delta }))
  }
  cancel()
}
export function requestNext(next: () => void) {
  if (move().active) {
    change({ next })
    return
  }
  next()
}
export function clipTransform(t: Tab, op?: Placement) {
  const current = move().active
  guard(
    t.selected.length === 1 &&
      (!current || (current.clipEdit && current.source.session === t.session)),
  )
  const s: Session = current ?? { ...begin(t), clipEdit: true }
  if (!op) {
    workspace().selectTool('move')
    workspace().patch(t.session, (v) => ({ ...v, clipPreview: undefined }))
    change({ active: s, problem: undefined })
    return
  }
  const { leaves } = targets(s.draft, true)
  const next = preview(
    s,
    placement(s.quad, contentBox(s.draft.doc), op, leaves.length === 1 ? leaves[0] : undefined),
    op,
  )
  if (current) change({ active: next, problem: undefined })
  else apply(next)
}
export function resetSession() {
  const s = move().active
  if (s)
    change({
      active: { ...begin(s.source, true, s.mode), clipEdit: s.clipEdit, outside: s.outside },
      problem: undefined,
    })
}
export function runPreset(op: (typeof presets)[number]) {
  safe(() => {
    const t = current(workspace())
    if (!t) return
    const s = move().active ?? begin(t, false, 'transformScale', t, true),
      q = s.quad,
      d = decompose(q)
    let m: Matrix,
      action: Action = 'transformRotate'
    if (op === 'flipX' || op === 'flipY') {
      m = around(s.pivot, op === 'flipX' ? scale(-1, 1) : scale(1, -1))
      action = op
    } else if (op === 'clearProjection') {
      const p = sub(q[1], q[0]),
        a = sub(q[3], q[0])
      m = homography(q, [q[0], q[1], pt(q[0].x + p.x + a.x, q[0].y + p.y + a.y), q[3]])
      action = 'resetTransform'
    } else if (op === 'clearSkew') {
      m = around(
        s.pivot,
        mul(
          rotate(d.rotation),
          mul(shear(-Math.tan((d.skew * Math.PI) / 180), 0), rotate(-d.rotation)),
        ),
      )
      action = 'resetTransform'
    } else
      m = around(
        s.pivot,
        rotate(
          op === 'rotateRight'
            ? 90
            : op === 'rotateLeft'
              ? -90
              : op === 'halfTurn'
                ? 180
                : -d.rotation,
        ),
      )
    const next = preview(s, m, action)
    if (s.free) change({ active: next, problem: undefined })
    else apply(next)
  })
}
export function numeric(s: Session, key: string, n: number) {
  guard(Number.isFinite(n))
  const { quad: q, pivot: p } = s,
    d = decompose(q)
  if (key === 'px' || key === 'py')
    return preview(s, identity, 'freeTransform', key === 'px' ? pt(n, p.y) : pt(p.x, n), true)
  if (key === 'x' || key === 'y')
    return preview(s, key === 'x' ? translate(n - p.x, 0) : translate(0, n - p.y), 'moveLayer')
  if (key === 'rotation') return preview(s, around(p, rotate(n - d.rotation)), 'transformRotate')
  if (key.startsWith('corner')) {
    const i = Number(key.charAt(6)),
      to = structuredClone(q)
    to[i]![key.endsWith('x') ? 'x' : 'y'] = n
    return preview(s, homography(q, to), 'distort')
  }
  const axis = rotate(d.rotation)
  let local: Matrix
  const skew = key === 'kx' || key === 'ky'
  if (skew) {
    guard(Math.abs(n) < 89)
    const delta = Math.tan((n * Math.PI) / 180)
    local = key === 'kx' ? shear(delta - Math.tan((d.skew * Math.PI) / 180), 0) : shear(0, delta)
  } else {
    const factor = key === 'w' ? n / d.width : key === 'h' ? n / d.height : n / 100
    guard(factor > 0 && factor <= 10000)
    const horizontal = key === 'w' || key === 'sx'
    local = move().settings.lockRatio
      ? scale(factor)
      : horizontal
        ? scale(factor, 1)
        : scale(1, factor)
  }
  return preview(
    s,
    around(p, mul(axis, mul(local, inverse(axis)))),
    skew ? 'transformSkew' : 'transformScale',
  )
}
export function setQuality(s: Session, quality: Layer['interpolation']) {
  change({ active: preview(s, identity, 'freeTransform', s.pivot, s.custom, quality) })
}
export function recordLayout(t: Tab, state: EditState, op: Alignment) {
  if (changed(t, state))
    workspace().record(
      t.session,
      new Command(op.startsWith('align') ? 'alignLayers' : 'spaceLayers', t, state),
    )
}
let previous = { code: '', time: 0, id: '' }
export function moveKey(e: KeyboardEvent) {
  const t = current(workspace()),
    s = move().active
  if (!t || move().dragging) return false
  const prefs = move().settings
  if (s?.clipEdit && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    cancel()
    return true
  }
  if (s && (e.key === 'Escape' || e.key === 'Enter')) {
    safe(() => (e.key === 'Escape' ? cancel() : apply()))
    return true
  }
  if (e.key === 't' && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
    start()
    return true
  }
  if (
    workspace().tool !== 'move' ||
    !['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft'].includes(e.key) ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey
  )
    return false
  safe(() => {
    const step = physicalToDocument(
      e.shiftKey ? prefs.bigNudge : prefs.nudge,
      align().config.unit,
      t.doc.resolution,
      e.key === 'ArrowUp' || e.key === 'ArrowDown' ? t.doc.height : t.doc.width,
    )
    const m = translate(
      e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0,
      e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0,
    )
    const editable = s
      ? t.selected
      : objects(t, plain)
          .items.filter((i) => !i.locked)
          .flatMap((i) => i.roots.map((l) => l.id))
    const next = preview(
      s ?? begin(t, false, 'transformScale', { ...t, selected: editable }),
      m,
      'moveLayer',
    )
    if (!s) next.draft = { ...next.draft, selected: t.selected }
    if (s) change({ active: next })
    else {
      const code = e.key + step + ':' + t.session
      const time = performance.now()
      previous = {
        code,
        time,
        id:
          previous.code === code && time - previous.time < 360 ? previous.id : crypto.randomUUID(),
      }
      apply(next, previous.id)
    }
  })
  return true
}
