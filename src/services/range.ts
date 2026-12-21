import type { Tab } from '../stores/workspace'
import { range, update, persist, type Tool } from '../stores/range'
import { active, apply, base, valid } from './selection'
import { Tasks } from '../engines/color/tasks'
import { sourceKey, reader } from '../engines/color/source'
import { pick } from '../engines/color/sample'
import { sample } from '../engines/magnetic/source'
import { initial } from '../engines/magnetic/settings'
import { createRange } from '../engines/range/engine'
import {
  requires,
  included,
  swatch,
  remap,
  keying,
  type Saved,
  type Swatch,
  type Options,
} from '../engines/range/settings'
import { polar } from '../engines/color/polar'
import type { RGBA } from '../engines/color/space'
import type { Point } from '../core/types/geometry'
import type { Action } from '../core/commands/layers'
const tasks = new Tasks(
  () => new Worker(new URL('../workers/range.worker.ts', import.meta.url), { type: 'module' }),
  createRange,
)
let job = 0,
  timer = 0,
  session = 0
export function closeRange() {
  session++
  job++
  clearTimeout(timer)
  tasks.clear()
  update({
    tab: undefined,
    progress: undefined,
    result: undefined,
    samples: [],
    committing: false,
    error: undefined,
    note: undefined,
  })
}
export function openRange(t: Tab) {
  if (!valid(t)) return
  closeRange()
  const recipe = base(t).recipe
  const last = recipe?.kind === 'range' ? recipe : undefined
  const o = last?.settings ?? range().options
  update({
    tab: t,
    options: { ...o, operation: 'replace' },
    samples: last ? remap(last, t.doc) : [],
    index: 0,
    panel: 'crSettings',
    tool: 'crPick',
    selected: '',
    view: range().view === 'crSpill' && !keying(o.mode) ? 'crSelection' : range().view,
  })
  schedule(0)
}
export function recipe(): Saved {
  const { tab, options, samples } = range()
  const { width, height } = tab!.doc
  return { kind: 'range', version: 1, width, height, settings: options, samples }
}
export function change(
  patch: Partial<Options>,
  points?: Swatch[],
  extras: Partial<ReturnType<typeof range>> = {},
) {
  const v = range()
  if (!v.tab || v.committing) return
  const options = { ...v.options, ...patch }
  const samples = points ?? v.samples
  if (samples.length > 64) {
    update({ error: 'crLimit' })
    return
  }
  update({
    options,
    samples,
    index: Math.min(Math.max(0, samples.length - 1), v.index),
    note: undefined,
    error: undefined,
    selected: '',
    view: v.view === 'crSpill' && !keying(options.mode) ? 'crSelection' : v.view,
    ...extras,
  })
  schedule()
}
export function action(o: Options): Action {
  if (o.operation !== 'replace')
    return ({ add: 'crAdd', subtract: 'crSubtract', intersect: 'crIntersect' } as const)[
      o.operation
    ]
  if (keying(o.mode)) return 'crUseKey'
  if (o.mode === 'crHighlights') return 'crUseHigh'
  if (o.mode === 'crMidtones') return 'crUseMid'
  if (o.mode === 'crShadows') return 'crUseLow'
  if (o.mode === 'crAlpha') return 'crUseAlpha'
  if (o.mode === 'crHigh' || o.mode === 'crLow') return 'crUseSat'
  if (o.mode === 'crHue') return 'crUseHue'
  return 'crApply'
}
function schedule(delay = 54) {
  clearTimeout(timer)
  const id = ++job
  update({ progress: 0 })
  timer = window.setTimeout(() => void render(id, false), delay)
}
export const allowed = () => !requires(range().options.mode) || included(range().samples)
export function commit() {
  if (!range().tab || range().committing || !allowed()) return
  clearTimeout(timer)
  return render(++job, true)
}
async function render(id: number, commit: boolean) {
  const v = range(),
    t = v.tab
  if (id !== job || !t) return
  if (!valid(t)) {
    closeRange()
    return
  }
  const { doc } = t,
    { width, height } = doc,
    { options: o, samples } = v
  const scale = commit ? 1 : Math.max(1, Math.ceil(Math.max(width, height) / 800))
  const key = sourceKey(t, o)
  const current = () => id === job && valid(t) && key === sourceKey(t, range().options)
  update({ progress: 0, committing: commit, error: undefined })
  try {
    const result = await tasks.run(
      {
        doc: { width, height },
        source: key,
        o,
        samples,
        scale,
        old: o.operation === 'replace' ? undefined : active(t),
        preview: !commit,
      },
      scale === 1
        ? reader(doc, o)
        : async (box) =>
            sample(doc, { ...initial, source: o.source, effects: o.effects }, box, scale),
      (progress) => {
        if (current()) update({ progress })
      },
    )
    if (!current()) return
    if (commit) {
      apply(t, result.mask, 'replace', action(o), recipe())
      persist(true)
      closeRange()
    } else update({ result, progress: undefined })
  } catch (e) {
    if (current() && !(e instanceof Error && e.name === 'AbortError'))
      update({ progress: undefined, committing: false, error: 'selError' })
  }
}
export const tool = (e: { shiftKey: boolean; altKey: boolean }): Tool =>
  e.altKey ? 'crMinus' : e.shiftKey ? 'crPlus' : range().tool
export function add(p: Point, rgba: RGBA, op: Tool, size: Options['size'] = 1) {
  const v = range(),
    o = v.options
  if (!rgba[3]) {
    update({ error: 'crNeed' })
    return
  }
  const list = op === 'crPick' ? [] : v.samples
  const patch: Partial<Options> =
    o.mode === 'crAlpha' ? { mode: 'crSampled', restrict: true } : { restrict: true }
  if (keying(o.mode) && op === 'crPick') patch.angle = polar(rgba[0], rgba[1], rgba[2]).h ?? o.angle
  change(patch, [...list, swatch(p, rgba, op === 'crMinus', size)], { index: list.length })
}
export async function samplePoint(p: Point, op: Tool) {
  const { tab: t, options: o } = range(),
    id = session
  if (!t) return
  try {
    const value = await pick(reader(t.doc, o), t.doc, p, o.size, o.average)
    if (session !== id || !valid(t) || range().committing) return
    if (o.mode === 'crAlpha') {
      change({ alpha: [value.rgba[3], value.rgba[3], 0, 0] })
      return
    }
    add(p, value.rgba, op, o.size)
  } catch {
    if (session === id) update({ error: 'cwOutside' })
  }
}
export function updateSample(patch: Partial<Swatch>) {
  const { index, samples } = range()
  change(
    {},
    samples.map((s, i) => (i === index ? { ...s, ...patch } : s)),
  )
}
