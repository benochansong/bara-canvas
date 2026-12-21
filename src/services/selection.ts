import {
  build,
  combine,
  full,
  invert,
  type Mode,
  type Mask,
  type Selection,
} from '../engines/selection/mask'
import { processSelection, type Job } from '../engines/selection/job'
import { options, type Options, shape } from '../engines/selection/shapes'
import type { Action } from '../core/commands/layers'
import { publish } from './smart'
import { prefs, ui, setTool } from '../stores/selection'
import { current, useWorkspace, type Tab } from '../stores/workspace'
import type { Bounds } from '../core/types/geometry'
import { identity, translate, type Matrix } from '../engines/transform/matrix'
import { check } from '../engines/file/project/limits'
import { selectionSchema } from '../engines/selection/persistence'
export const getTab = () => current(useWorkspace.getState())
export const valid = (t: Tab) => {
  const v = getTab()
  return !!v && !v.pending && v.session === t.session && v.stateId === t.stateId
}
export const active = (t: Tab) => t.doc.marquee?.active
export const base = (t: Tab): Selection => t.doc.marquee ?? { saved: [], revision: 0 }
export const labels = {
  replace: 'selNew',
  add: 'selAdd',
  subtract: 'selSubtract',
  intersect: 'selIntersect',
} as const
let worker: Worker | undefined,
  abort: (() => void) | undefined,
  serial = 0
export function stop() {
  serial++
  worker?.terminate()
  worker = undefined
  abort?.()
  abort = undefined
  ui({ working: undefined })
}
export function cancel() {
  stop()
  ui({
    panel: undefined,
    menu: undefined,
    transform: undefined,
    draft: undefined,
    radius: undefined,
    error: undefined,
  })
}
export function problem(e: unknown) {
  ui({ error: e instanceof Error && e.message === 'selProtect' ? 'selProtect' : 'selError' })
}
export function run(f: () => unknown) {
  try {
    ui({ error: undefined })
    Promise.resolve(f()).catch(problem)
  } catch (e) {
    problem(e)
  }
}
export function record(t: Tab, type: Action, patch: Partial<Selection>) {
  if (!valid(t)) return
  const marquee = {
    ...base(t),
    ...('active' in patch ? { recipe: undefined, alphaSource: undefined } : {}),
    ...patch,
    revision: base(t).revision + 1,
  }
  selectionSchema.parse(marquee)
  let bytes = 0
  for (const m of new Set([
    marquee.active,
    marquee.previous,
    ...marquee.saved.map((v) => v.mask),
    ...t.doc.layers.map((l) => l.pasteMask?.pixels),
  ]))
    if (m) {
      bytes += m.bytes
    }
  check(bytes <= 192 * 1024 ** 2, 'tooLarge')
  publish(t, type, { ...t.doc, marquee })
  cancel()
  ui({ hidden: false })
}
export function apply(
  t: Tab,
  m: Mask,
  mode: Mode = 'replace',
  action: Action = labels[mode],
  recipe?: Selection['recipe'],
  alphaSource?: string,
) {
  check(m.width === t.doc.width && m.height === t.doc.height)
  const next = combine(active(t), m, mode)
  record(t, action, { active: next, recipe, alphaSource })
}
export function command(t: Tab, a: 'selAll' | 'selClear' | 'selBack' | 'selInvert') {
  const m = active(t)
  if (a === 'selAll') apply(t, full(t.doc), 'replace', a)
  if (a === 'selClear') {
    if (m)
      record(t, a, { active: undefined, previous: m, previousAlphaSource: base(t).alphaSource })
    else useWorkspace.getState().patch(t.session, (v) => ({ ...v, selectionMask: undefined }))
  }
  if (a === 'selBack' && base(t).previous)
    apply(t, base(t).previous!, 'replace', a, undefined, base(t).previousAlphaSource)
  if (a === 'selInvert' && m) apply(t, invert(m), 'replace', a)
}
export function save(t: Tab, name: string, id?: string, source = active(t)) {
  if (!source || !name.trim()) return
  const now = Date.now(),
    old = base(t).saved.find((v) => v.id === id)
  const slot = {
    name: name.trim(),
    id: id ?? crypto.randomUUID(),
    mask: source,
    alphaSource:
      source === active(t)
        ? base(t).alphaSource
        : old?.mask === source
          ? old.alphaSource
          : undefined,
    recipe: source === active(t) ? base(t).recipe : old?.mask === source ? old.recipe : undefined,
    created: old?.created ?? now,
    modified: now,
    revision: (old?.revision ?? 0) + 1,
  }
  const saved = old ? base(t).saved.map((s) => (s === old ? slot : s)) : [...base(t).saved, slot]
  record(t, 'selSave', { saved })
}
export async function compute(t: Tab, job: Job, done: (m: Mask) => void) {
  stop()
  const n = serial
  const work = job.mask.width * job.mask.height >= 1048576 && typeof Worker !== 'undefined'
  try {
    const result = work
      ? await new Promise<Mask | undefined>((resolve, reject) => {
          ui({ working: t.session })
          abort = () => resolve(undefined)
          worker = new Worker(new URL('../workers/selection.worker.ts', import.meta.url), {
            type: 'module',
          })
          worker.onmessage = ({ data }) => (data ? resolve(data) : reject(Error('invalidSize')))
          worker.onerror = () => reject(Error('invalidSize'))
          worker.postMessage(job)
        })
      : processSelection(job)
    if (n === serial && result && valid(t)) done(result)
  } finally {
    if (n === serial) stop()
  }
}
export function marquee(t: Tab, box: Bounds, o: Options = prefs().tool) {
  const m = shape(t.doc, box, o.shape === 'selEllipse', o.aa)
  if (o.style === 'selRatio') setTool({}, true)
  if (o.feather && o.shape !== 'selColumn' && o.shape !== 'selRow')
    return compute(t, { mask: m, radius: o.feather }, (v) => apply(t, v, o.mode))
  apply(t, m, o.mode)
}
export function soften(t: Tab, radius: number, confirm = false) {
  const mask = active(t)
  if (!mask) return
  ui({ radius, hidden: false })
  return compute(t, { mask, radius }, (m) => {
    if (confirm) apply(t, m, 'replace', 'selFeather', undefined, base(t).alphaSource)
    else ui({ draft: { session: t.session, mask: m } })
  })
}
export function transform(t: Tab, matrix: Matrix = prefs().transform ?? identity, moving = false) {
  const mask = active(t)
  if (!mask?.count) return
  return compute(t, { mask, matrix, method: prefs().method }, (m) =>
    apply(t, m, 'replace', moving ? 'selMove' : 'selTransform'),
  )
}
export const nudge = (t: Tab, x: number, y: number) => transform(t, translate(x, y), true)
export const resetTool = () => setTool({ ...options, shape: prefs().tool.shape })
export const empty = (t: Tab) => build(t.doc)
