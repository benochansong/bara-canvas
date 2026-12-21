import { getTab, active, base, valid, apply, problem, record } from './selection'
import { Tasks } from '../engines/color/tasks'
import { reader, sourceKey } from '../engines/color/source'
import { createQuick } from '../engines/quick/engine'
import { type Stroke, type Options, saved } from '../engines/quick/settings'
import { configure, quick, update } from '../stores/quick'
import { useWorkspace, type Tab } from '../stores/workspace'
import { ui } from '../stores/selection'
const tasks = new Tasks(
  () => new Worker(new URL('../workers/quick.worker.ts', import.meta.url), { type: 'module' }),
  createQuick,
)
let current = 0
export function strokes(t: Tab) {
  const recipe = base(t).recipe
  return recipe?.kind === 'quick' ? recipe.strokes : []
}
export function cancelQuick(clear = false) {
  current++
  if (clear || quick().progress !== undefined) tasks.clear()
  update({ progress: undefined, draft: undefined, drawing: false, ready: false, result: undefined })
  ui({ draft: undefined, error: undefined })
}
export function clearSeeds(type: 'qsClear' | 'qsClearFG' | 'qsClearBG') {
  const t = getTab()
  if (!t) return
  cancelQuick()
  const left = strokes(t).filter(
    (s) => type !== 'qsClear' && (s.mode === 'subtract') === (type === 'qsClearFG'),
  )
  if (strokes(t).length !== left.length)
    record(t, type, {
      recipe: left.length
        ? { kind: 'quick', version: 1, settings: quick().options, strokes: left }
        : undefined,
    })
}
export function collect(stroke: Stroke): Stroke[] {
  const t = getTab()!
  return [...(stroke.mode === 'replace' ? [] : strokes(t)), stroke]
}
export async function processBrush(
  list: Stroke[],
  mode: 'draw' | 'preview' | 'commit' | 'refine' | 'apply',
) {
  const t = getTab()
  if (!t || !list.length || t.pending) return
  const o = quick().options,
    id = ++current
  const key = sourceKey(t, o),
    final = list.at(-1)!
  const fresh = () =>
    id === current &&
    valid(t) &&
    sourceKey(getTab()!, o) === key &&
    useWorkspace.getState().tool === 'quick'
  if (!saved.safeParse({ kind: 'quick', version: 1, settings: o, strokes: list }).success) {
    cancelQuick()
    ui({ error: 'lpLimit' })
    return
  }
  update({ draft: list, progress: 0, ready: false })
  ui({ error: undefined })
  try {
    const { width, height } = t.doc
    const result = await tasks.run(
      {
        doc: { width, height },
        o,
        source: key,
        strokes: list,
        old: active(t),
        preview: mode === 'draw',
        refine: mode === 'refine',
      },
      reader(t.doc, o),
      (n) => {
        if (fresh()) update({ progress: n })
      },
    )
    if (!fresh()) return
    update({ result, progress: undefined })
    if (mode === 'draw' || mode === 'preview' || mode === 'refine') {
      ui({ draft: { mask: result.mask, session: t.session }, hidden: false })
      update({ ready: mode !== 'draw' })
      return
    }
    update({ draft: undefined })
    apply(
      t,
      result.mask,
      'replace',
      mode === 'apply'
        ? 'qsApply'
        : ({ replace: 'qsReplace', add: 'qsAdd', subtract: 'qsSubtract' } as const)[final.mode],
      { kind: 'quick', version: 1, settings: o, strokes: list },
    )
    if (final.mode === 'replace' && o.auto) configure({ mode: 'add' })
  } catch (e) {
    if (fresh()) {
      cancelQuick()
      problem(e)
    }
  }
}
export function refine() {
  const t = getTab()
  if (!t) return
  const list = quick().draft ?? strokes(t)
  if (list.length) void processBrush(list, 'refine')
}
export function change(patch: Partial<Options>) {
  configure(patch)
  if (quick().draft && !quick().drawing) refine()
}
export function accept() {
  const v = quick(),
    t = getTab()
  if (!v.ready || !v.result || !v.draft || !t || t.pending) return
  const last = v.draft.at(-1)!
  update({ draft: undefined, ready: false })
  try {
    apply(t, v.result.mask, 'replace', v.draft === strokes(t) ? 'qsRefine' : 'qsApply', {
      kind: 'quick',
      version: 1,
      settings: v.options,
      strokes: v.draft,
    })
    if (v.options.auto && last.mode === 'replace') configure({ mode: 'add' })
  } catch (e) {
    problem(e)
  }
}
