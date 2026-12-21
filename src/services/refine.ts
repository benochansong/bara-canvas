import { analysisPlot } from '../engines/matting/settings'
import { Tasks } from '../engines/color/tasks'
import { reader } from '../engines/color/source'
import { createEngine, globalPlan } from '../engines/refine/engine'
import {
  defaults,
  hasColor,
  initView,
  initOutput,
  brushDefaults,
  type Frame,
  type Settings,
  type Display,
  type Output,
  type Stroke,
  type Reply,
  type Job,
} from '../engines/refine/model'
import { blocked, deliver, original, existing, layer } from '../engines/refine/output'
import { share, enforce } from '../engines/refine/brush'
import { build, type Mask } from '../engines/selection/mask'
import { centered } from '../engines/render/coordinates'
import { get, update, useRefine, type Session } from '../stores/refine'
import { LayerTree } from '../core/layer/tree'
import { active, valid } from './selection'
import { useWorkspace, type Tab } from '../stores/workspace'
export { toggle, maskCommand } from './layerMask'
import { area } from '../engines/quick/brush'
import { stroke } from '../engines/refine/brush'
const tasks = new Tasks<Job, Reply>(
  () => new Worker(new URL('../workers/refine.worker.ts', import.meta.url), { type: 'module' }),
  createEngine,
)
let id = 0,
  timer = 0
const waiting: Stroke[] = []
export function stop() {
  waiting.length = 0
  id++
  clearTimeout(timer)
  tasks.clear()
  update({
    busy: undefined,
    draft: undefined,
    progress: undefined,
    cancelId: (get()?.cancelId ?? 0) + 1,
  })
}
let unsubscribe: (() => void) | undefined
export function close() {
  unsubscribe?.()
  unsubscribe = undefined
  stop()
  useRefine.setState({ session: undefined })
}
export function session(t: Tab, edit = false): Session {
  const old = existing(t),
    a = active(t),
    empty = build(t.doc),
    l = layer(t),
    editing = !!old && (edit || !a)
  const initial = {
    working: editing ? old : (a ?? empty),
    fg: empty,
    bg: empty,
    settings: defaults,
  }
  return {
    id: crypto.randomUUID(),
    tab: t,
    createdAt: Date.now(),
    original: a,
    existing: old,
    initial,
    frame: initial,
    tool: initial.working.count ? 'smRefine' : 'smQuick',
    undo: [],
    redo: [],
    display: initView(),
    view: centered(1, true),
    brush: brushDefaults,
    output: {
      ...initOutput(),
      name: l.name.slice(0, 100) + '-cutout',
      hide: new LayerTree(t.doc.layers).allowed(l),
      target: editing ? 'smMask' : 'smSelection',
      // Loading layer transparency already includes its enabled mask.
      replace:
        editing || (!!old && l.pasteMask?.enabled !== false && t.doc.marquee?.alphaSource === l.id),
      finalAlpha: !editing && t.doc.marquee?.alphaSource === l.id,
    },
    revision: 0,
    cancelId: 0,
  }
}
export function open(t: Tab, edit = false) {
  if (!valid(t)) return
  close()
  const value = session(t, edit)
  // The dialog may still be loading when the document changes.
  unsubscribe = useWorkspace.subscribe(() => {
    if (!valid(t)) close()
  })
  useRefine.setState({ session: value })
  preview(0)
}
export function bounded(list: Frame[]) {
  const seen = new Set<Uint8Array>()
  let total = 0
  const add = (m: Mask) => {
    for (const t of Object.values(m.tiles))
      if (typeof t !== 'number' && !seen.has(t)) {
        total += t.byteLength
        seen.add(t)
      }
  }
  for (let i = list.length - 1; i >= 0; i--) {
    const f = list[i]!
    add(f.working)
    add(f.fg)
    add(f.bg)
    for (const m of [f.unknown, f.detail, f.zone, f.focus]) if (m) add(m)
    if (f.baseline) total += f.baseline.bytes
    if (total > 96 * 1024 ** 2 || list.length - i > 40) return list.slice(i + 1)
  }
  return list
}
export const matches = (v: Session, n: number) =>
  get()?.id === v.id && get()?.revision === v.revision && n === id && valid(v.tab)
async function execute(v: Session, n: number, s?: Stroke, final = false) {
  if (!matches(v, n)) return
  const t = v.tab,
    all = s?.tool === 'smQuick' && s.brush.all
  const region = s
    ? area(t.doc, [stroke(s)], Math.max(s.brush.radius, v.frame.settings.max))
    : v.frame.working.box
  try {
    const job: Job = {
      sessionId: v.id,
      documentId: t.doc.id,
      taskId: n,
      revision: v.revision,
      sourceRevision: [t.session, t.stateId, all].join(':'),
      processingRegion: region,
      priority: s ? 'stroke' : 'preview',
      frame: v.frame,
      plot: v.display.mode,
      final,
      stroke: s,
      diagnostic: v.display.diagnostic,
      finalAlpha: v.output.finalAlpha,
    }
    const opts = v.frame.settings
    const k = Math.ceil(Math.max(t.doc.width, t.doc.height) / 768)
    if (
      !s &&
      !final &&
      !v.frame.mat?.enabled &&
      v.gesture &&
      k > 1 &&
      !opts.radius &&
      !opts.smart &&
      !hasColor(opts) &&
      v.display.diagnostic === 'smOff' &&
      !['smLayers', 'moAnts'].includes(v.display.mode)
    ) {
      const first = await tasks.run(
        { ...job, draftScale: k },
        reader(original(t), { source: 'mgRendered', effects: true }),
      )
      if (!matches(v, n)) return
      if (first.result) update({ draft: { mask: first.result.mask, scale: k } })
      await new Promise((resolve) => setTimeout(resolve, 55))
      if (!matches(v, n)) return
    }
    const r = await tasks.run(
      job,
      reader(original(t), { source: all ? 'mgAll' : 'mgRendered', effects: true }),
      (progress) => {
        if (matches(v, n)) update({ progress })
      },
    )
    if (!matches(v, n)) return
    if (r.frame) {
      const { working, fg, bg } = v.frame
      update({ busy: undefined })
      push(
        {
          ...r.frame,
          baseline:
            s?.tool === 'mtHairPen' && !v.frame.zone && v.preview?.evidence
              ? { ...v.preview, mask: v.preview.evidence.raw ?? v.preview.mask }
              : r.frame.baseline,
          working: share(working, r.frame.working),
          fg: share(fg, r.frame.fg),
          bg: share(bg, r.frame.bg),
        },
        undefined,
        0,
        !!waiting.length,
      )
      const next = waiting.shift()
      if (next) draw(next)
    } else if (r.result) {
      update({
        draft: undefined,
        preview: r.result,
        busy: undefined,
        progress: undefined,
        error: undefined,
      })
    }
  } catch (e) {
    if (matches(v, n)) fail(e)
  }
}
function fail(e: unknown) {
  waiting.length = 0
  const k = e instanceof Error ? e.message : ''
  update({
    busy: undefined,
    draft: undefined,
    progress: undefined,
    error:
      k === 'tooLarge' || k === 'smEmpty' || k === 'lpLimit' || k === 'smLocked' ? k : 'smError',
  })
}
export function preview(delay = 90) {
  const v = get()
  if (!v) return
  if (v.busy) stop()
  const { settings: s, working, fg, bg } = v.frame
  if (
    !v.frame.mat?.enabled &&
    !s.radius &&
    !s.smart &&
    !hasColor(s) &&
    !globalPlan(s).steps.length &&
    v.display.diagnostic === 'smOff'
  ) {
    const mask = enforce(working, fg, bg)
    update({
      busy: undefined,
      error: undefined,
      progress: undefined,
      preview: { mask, bytes: mask.bytes, patches: [], pixels: 0 },
    })
    return
  }
  const n = ++id
  update({ busy: 'preview', progress: 0, error: undefined })
  timer = window.setTimeout(() => void execute(v, n), delay)
}
export function draw(s: Stroke) {
  const v = get()
  if (!v || !s.points.length || v.busy === 'output') return
  if (v.busy === 'stroke') {
    waiting.push(s)
    return
  }
  if (v.busy) stop()
  update({ busy: 'stroke', progress: 0, error: undefined })
  void execute(v, ++id, s)
}
export function push(frame: Frame, gesture?: string, delay?: number, defer = false) {
  const v = get()
  if (!v) return
  const merge = gesture && v.gesture === gesture
  update({
    frame,
    undo: merge ? v.undo : bounded([...v.undo, v.frame]),
    redo: [],
    revision: v.revision + 1,
    gesture,
  })
  if (!defer) preview(delay ?? (gesture ? 40 : undefined))
}
export function settings(patch: Partial<Settings>, gesture?: string) {
  const v = get()!
  push({ ...v.frame, settings: { ...v.frame.settings, ...patch } }, gesture)
}
export function display(patch: Partial<Display>) {
  const v = get()!
  update({ display: { ...v.display, ...patch } })
  if (v.busy === 'stroke' || v.busy === 'output') return
  const plot = analysisPlot(patch.mode)
  const changedMap =
    patch.diagnostic &&
    patch.diagnostic !== 'smOff' &&
    patch.diagnostic !== 'smAffected' &&
    patch.diagnostic !== v.display.diagnostic
  if (
    changedMap ||
    (plot && v.frame.mat?.enabled && (v.display.mode !== plot || v.display.diagnostic !== 'smOff'))
  )
    preview()
}
export function output(patch: Partial<Output>) {
  if (get()?.busy === 'output') return
  update({ output: { ...get()!.output, ...patch } })
  if ('finalAlpha' in patch) preview()
}
export function clearProtection() {
  const v = get()!,
    m = build(v.tab.doc)
  push({ ...v.frame, fg: m, bg: m, unknown: undefined, detail: undefined })
}
export function reset() {
  const v = get()!
  push(v.initial)
}
export function travel(back: boolean) {
  const v = get()!,
    src = back ? v.undo : v.redo,
    dest = back ? v.redo : v.undo
  const frame = src.at(-1)
  if (!frame) return
  const next = bounded([...dest, v.frame]),
    rest = src.slice(0, -1)
  update({
    frame,
    undo: back ? rest : next,
    redo: back ? next : rest,
    gesture: undefined,
    revision: v.revision + 1,
    cancelId: v.cancelId + 1,
  })
  preview(0)
}
export async function apply() {
  const v = get()
  if (!v || !v.preview || v.busy || v.error || blocked(v) || !valid(v.tab)) return
  const n = ++id
  update({ busy: 'output', progress: undefined, error: undefined })
  try {
    let ready = v
    if (v.frame.mat?.enabled && v.preview.evidence?.stats.quality !== v.frame.mat.final) {
      await execute(v, n, undefined, true)
      if (!matches(v, n) || get()?.error) return
      ready = get()!
      update({ busy: 'output', progress: undefined })
    }
    await deliver({ ...ready, output: v.output }, () => matches(ready, n))
    if (get()?.id === v.id && id === n) close()
  } catch (e) {
    if (matches(v, n)) fail(e)
  }
}
