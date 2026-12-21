import { Tasks } from '../engines/color/tasks'
import { reader } from '../engines/color/source'
import { createModify, type Job, type Result } from '../engines/modify/job'
import {
  mattes,
  matteDefaults,
  library,
  type Plan,
  type Command,
  type Step,
  type MatteOptions,
  type Preset,
} from '../engines/modify/settings'
import { initial } from '../engines/modify/presets'
import { current, update, type State } from '../stores/modify'
import { active, base, valid, record } from './selection'
import { publish } from './smart'
import { resources } from './resources'
import { layerDefaults, type Layer } from '../core/layer/model'
import { plan as insert } from '../core/layer/operations'
import { messages } from '../i18n'
import type { Tab } from '../stores/workspace'
const tasks = new Tasks<Job, Result>(
  () => new Worker(new URL('../workers/modify.worker.ts', import.meta.url), { type: 'module' }),
  createModify,
)
let revision = 0,
  timer = 0
const key = 'bara.modify.1'
export function store(custom: Preset[]) {
  library.parse(custom)
  update({ custom })
  try {
    localStorage.setItem(key, JSON.stringify(custom))
  } catch {
    update({ error: 'moStorage' })
  }
}
function local() {
  try {
    return library.parse(JSON.parse(localStorage.getItem(key) ?? '[]'))
  } catch {
    return []
  }
}
function cancelJob() {
  clearTimeout(timer)
  revision++
  tasks.clear()
}
export function close() {
  cancelJob()
  update({ tab: undefined, result: undefined, seeds: [], busy: false, committing: false })
}
export function open(tab: Tab, cmd: Command) {
  const matte = mattes.find((k) => k === cmd)
  if (!valid(tab) || (!matte && !active(tab)?.count)) return
  close()
  const recipe = base(tab).recipe
  const seeds =
    recipe?.kind === 'quick'
      ? recipe.strokes.flatMap((s) =>
          s.points.map(({ x, y }) => ({ x, y, back: s.mode === 'subtract' })),
        )
      : []
  const custom = local()
  for (const item of base(tab).modification?.presets ?? [])
    if (custom.length < 64 && !custom.some((p) => p.name === item.name)) custom.push(item)
  update({
    tab,
    cmd,
    plan: initial(cmd),
    index: 0,
    panel: 'moSteps',
    matte,
    options: matteDefaults,
    custom,
    seeds,
    view: matte ? 'moTransparent' : 'moRed',
    compare: 'moResult',
    map: 3,
    original: false,
    preview: true,
    error: undefined,
  })
  schedule()
}
export function schedule(change: Partial<State> = {}) {
  if (current().busy) cancelJob()
  else revision++
  update({ ...change, busy: true, progress: 0, result: undefined, error: undefined })
  const id = revision
  timer = window.setTimeout(async () => {
    const { tab: t, plan, options, matte, map, seeds, view } = current()
    if (!t || !valid(t)) {
      close()
      return
    }
    const live = () => id === revision && valid(t)
    try {
      const { width, height } = t.doc
      if (matte && width * height > 33554432) throw Error('tooLarge')
      const result = await tasks.run(
        {
          session: t.session,
          document: t.doc.id,
          selectionRevision: base(t).revision,
          settingsRevision: id,
          mask: active(t),
          plan,
          map: view === 'moTrimap' ? map : 0,
          seeds,
          matte,
          options,
          width,
          height,
        },
        reader(t.doc, { source: 'mgRendered', effects: true }),
        (progress) => {
          if (live()) update({ progress })
        },
      )
      if (live()) update({ result, busy: false })
    } catch (e) {
      if (live())
        update({
          busy: false,
          error: e instanceof Error && e.message === 'tooLarge' ? 'tooLarge' : 'selError',
        })
    }
  }, 80)
}
export function change(patch: Partial<Plan>, index = current().index) {
  schedule({ plan: { ...current().plan, ...patch }, index })
}
export function edit(patch: Partial<Step>) {
  const { plan, index } = current()
  change({ steps: plan.steps.map((s, i) => (i === index ? { ...s, ...patch } : s)) })
}
export function adjust(patch: Partial<MatteOptions>) {
  schedule({ options: { ...current().options, ...patch } })
}
export async function commit() {
  const v = current(),
    t = v.tab,
    r = v.result,
    id = revision
  if (!t || !r || !valid(t) || v.busy || v.committing) return
  update({ committing: true })
  try {
    if (r.selection && (r.selection.added || r.selection.removed)) {
      const steps = v.plan.steps.filter((s) => s.enabled)
      record(t, steps.length === 1 ? steps[0]!.op : 'moCleanup', {
        active: r.selection.mask,
        alphaSource: t.doc.marquee?.alphaSource,
        modification: { version: 1, plan: v.plan, presets: v.custom },
      })
    }
    if (v.matte && r.layer?.changed) {
      const { width, height, data } = r.layer
      const bitmap = await createImageBitmap(
        new ImageData(new Uint8ClampedArray(data), width, height),
      )
      if (!valid(t) || id !== revision) {
        bitmap.close()
        return
      }
      const resourceId = resources.add(bitmap)
      try {
        const layer: Layer = {
          ...layerDefaults(messages()[v.matte], width, height),
          type: 'image',
          resourceId,
        }
        const after = insert(t.doc, t.selected, { kind: 'insert', layer })?.after
        if (!after) throw Error('selProtect')
        const { selected, ...next } = after
        const layers = next.layers.map((l) =>
          v.options.hide && l.type !== 'group' && l.id === t.doc.activeLayerId
            ? { ...l, visible: false }
            : l,
        )
        publish(t, v.matte, { ...t.doc, ...next, layers }, selected)
      } catch (e) {
        resources.release(resourceId)
        throw e
      }
    }
    if (revision === id) close()
  } catch (e) {
    update({
      error: e instanceof Error && e.message === 'tooLarge' ? 'tooLarge' : 'selError',
      committing: false,
    })
  }
}
