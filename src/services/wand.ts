import { describe } from '../engines/color/space'
import { Tasks } from '../engines/color/tasks'
import { reader, sourceKey } from '../engines/color/source'
import { createEngine } from '../engines/wand/engine'
import { same } from '../engines/lasso/raster'
import { getTab, valid, active, apply, base, problem } from './selection'
import { useWorkspace } from '../stores/workspace'
import { configure, update, wand, type Input } from '../stores/wand'
import { ui } from '../stores/selection'
import type { Kind, Settings } from '../engines/wand/settings'
import type { Action } from '../core/commands/layers'
const tasks = new Tasks(
  () => new Worker(new URL('../workers/wand.worker.ts', import.meta.url), { type: 'module' }),
  createEngine,
)
let revision = 0,
  timer = 0
export function cancelWand(clear = false) {
  clearTimeout(timer)
  revision++
  if (clear || wand().progress !== undefined) tasks.clear()
  const t = getTab(),
    recipe = t && base(t).recipe,
    sample = recipe?.kind === 'wand' ? recipe.samples[0] : undefined
  const undo =
    wand().draft && t ? { mask: active(t), sample: sample ? describe(sample) : undefined } : {}
  update({
    ...undo,
    draft: undefined,
    progress: undefined,
    ...(clear
      ? {
          mask: undefined,
          sample: undefined,
          last: undefined,
          hover: undefined,
          cursor: undefined,
          panel: undefined,
        }
      : {}),
  })
  ui({ draft: undefined, error: undefined })
}
export function schedule(input: Input, commit = false, delay = 0) {
  clearTimeout(timer)
  const id = ++revision
  update({ draft: input })
  const execute = async () => {
    const t = getTab(),
      o = { ...wand().options, mode: input.mode }
    if (!t || t.pending || useWorkspace.getState().tool !== 'wand') return
    const key = sourceKey(t, o)
    const fresh = () =>
      id === revision &&
      valid(t) &&
      sourceKey(getTab()!, o) === key &&
      useWorkspace.getState().tool === 'wand'
    const old = active(t),
      recipe = base(t).recipe
    update({ progress: 0 })
    ui({ error: undefined })
    try {
      const { width, height } = t.doc
      const result = await tasks.run(
        {
          doc: { width, height },
          o,
          source: key,
          kind: input.kind,
          old,
          seed: input.point,
          last: recipe?.kind === 'wand' ? recipe.samples[0] : undefined,
        },
        reader(t.doc, o),
        (v) => {
          if (fresh()) update({ progress: v })
        },
      )
      if (!fresh()) return
      const { mask, samples } = result
      update({ progress: undefined, sample: samples[0], mask })
      if (!commit) {
        ui({ draft: { session: t.session, mask }, hidden: false })
        return
      }
      const label: Action =
        input.kind !== 'wand'
          ? input.kind
          : input.drag
            ? 'cwDrag'
            : o.alpha === 'cwClear'
              ? 'cwClear'
              : (
                  {
                    replace: 'cwNew',
                    add: 'cwAdd',
                    subtract: 'cwSubtract',
                    intersect: 'cwIntersect',
                  } as const
                )[input.mode]
      update({ draft: undefined, last: input })
      ui({ draft: undefined, hidden: false })
      if (!same(old, mask))
        apply(t, mask, 'replace', label, {
          kind: 'wand',
          version: 1,
          settings: o,
          samples: samples.map((s) => s.rgba),
        })
    } catch (e) {
      if (fresh()) {
        update({ progress: undefined })
        problem(e)
      }
    } finally {
      if (id === revision) update({ progress: undefined })
    }
  }
  if (delay) timer = window.setTimeout(() => void execute(), delay)
  else void execute()
}
export function beginWand(kind: Kind) {
  const t = getTab()
  if (!t || t.pending) return
  useWorkspace.getState().selectTool('wand')
  const { last, options: o } = wand()
  const input = { kind, point: last?.point ?? { x: 0, y: 0 }, mode: o.mode }
  if (kind === 'cwBackground') update({ panel: 'cwSettings' })
  schedule(input, false, 30)
}
export function change(patch: Partial<Settings>) {
  configure(patch)
  const { draft, last, options: o } = wand()
  const target = draft ?? (o.live ? last : undefined)
  if (target) schedule({ ...target, mode: patch.mode ?? target.mode }, false, 105)
}
