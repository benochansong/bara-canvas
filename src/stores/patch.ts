import { create } from 'zustand'
import {
  defaults,
  type Draft,
  type FillResult,
  type Options,
  type Progress,
  type Task,
} from '../engines/patch/model'
import { transform } from '../engines/clone/mapping'
import { capture } from '../engines/clone/source'
import type { Snapshot } from '../engines/clone/sampler'
import { getTab, valid } from '../services/selection'
import { prepare } from '../engines/patch/geometry'
import { run } from '../engines/patch/jobs'
import { useWorkspace, type Tab } from './workspace'
import { messages, type TextKey } from '../i18n'
import { commit } from '../services/patchOutput'
import { at, pixels, type Mask } from '../engines/selection/mask'
import { index } from '../engines/healing/model'
export type Session = {
  tab: Tab
  snapshot: Snapshot
  prior: ReturnType<typeof useWorkspace.getState>['tool']
  id: string
}
type Patch = {
  session?: Session
  draft: Draft
  past: Draft[]
  future: Draft[]
  progress?: Progress
  message?: TextKey
  results: FillResult[]
  choice: number
  weak?: Mask
  revision: number
  armed: boolean
  confirm: boolean
}
const clean = () => ({
  results: [],
  choice: 0,
  weak: undefined,
  message: undefined,
  progress: undefined,
  confirm: false,
})
export const usePatch = create<Patch>(() => ({
  ...clean(),
  draft: { o: defaults() },
  past: [],
  future: [],
  revision: 0,
  armed: false,
}))
export const patch = usePatch.getState,
  update = usePatch.setState
let timer = 0,
  job: AbortController | undefined,
  serial = 0
export function compatible(s: Session) {
  return (
    patch().session === s &&
    valid(s.tab) &&
    getTab()?.doc === s.tab.doc &&
    (patch().draft.o.auto || useWorkspace.getState().tool === 'patchTool')
  )
}
function invalidate() {
  clearTimeout(timer)
  job?.abort()
  job = undefined
  return patch().revision + 1
}
export function stop() {
  update({ revision: invalidate(), progress: undefined, message: 'hlCancelled' })
}
export function closePatch(cancel = true, restore = true) {
  const {
    session,
    draft: { o },
  } = patch()
  session?.snapshot.clear()
  update({
    ...clean(),
    session: undefined,
    draft: { o: { ...o, ...transform(), auto: false } },
    armed: false,
    revision: invalidate(),
    past: [],
    future: [],
    message: cancel ? 'hlCancelled' : undefined,
  })
  if (cancel && restore && session && valid(session.tab)) {
    const { tab } = session
    useWorkspace.setState((s) => ({
      tabs: s.tabs.map((v) => (v.session === tab.session ? { ...v, view: tab.view } : v)),
      tool: session.prior,
    }))
  }
}
export function start(tab = getTab(), fill = false) {
  if (!tab || !valid(tab)) return
  const old = patch()
  if (old.session && !compatible(old.session)) closePatch(true, false)
  const { session, draft } = patch(),
    selection = session ? draft.selection : tab.doc.marquee?.active
  if (fill && !selection?.count) {
    update({ message: 'ptEmpty' })
    return
  }
  if (session && !fill) return session
  const o = {
    ...draft.o,
    auto: fill,
    aware: false,
    ...(fill
      ? {
          ...transform(),
          intent: 'ptRemoval' as const,
          quality: 'hlBalanced' as const,
          output: 'hlNew' as const,
        }
      : {}),
  }
  const s = session ?? {
    id: crypto.randomUUID(),
    tab,
    snapshot: capture(tab.doc, tab.doc.activeLayerId, o.scope, 'clImage'),
    prior: useWorkspace.getState().tool,
  }
  update({
    ...clean(),
    revision: invalidate(),
    session: s,
    draft: { selection, o },
    past: [],
    future: [],
    armed: fill,
  })
  if (fill) schedule()
  return s
}
export function error(e: unknown) {
  const k = e instanceof Error ? (e.message as TextKey) : 'hlFailed'
  update({ message: messages()[k] ? k : 'hlFailed', progress: undefined })
}
function schedule() {
  clearTimeout(timer)
  if (!patch().session || !patch().armed) return
  timer = window.setTimeout(() => void calculate(), 145)
}
function install(d: Draft, past: Draft[], future: Draft[], armed: boolean) {
  const { draft, session: s } = patch()
  if (s && draft.o.scope !== d.o.scope) {
    s.snapshot.clear()
    s.snapshot = capture(s.tab.doc, s.tab.doc.activeLayerId, d.o.scope, 'clImage')
  }
  update({ ...clean(), draft: d, past, future, revision: invalidate(), armed })
  schedule()
}
export function edit(delta: Partial<Draft>, arm = patch().armed) {
  const { draft, past } = patch()
  if (Object.entries(delta).every(([k, v]) => draft[k as keyof Draft] === v)) return
  install({ ...draft, ...delta }, [...past.slice(-29), draft], [], arm)
}
export function change(delta: Partial<Options>, arm = patch().armed) {
  const { o } = patch().draft
  if (Object.entries(delta).every(([k, v]) => o[k as keyof Options] === v)) return
  edit({ o: { ...o, ...delta } }, arm)
}
export function history(redo = false) {
  const { past, future, draft, armed } = patch(),
    d = (redo ? future : past).at(-1)
  if (!d) return false
  install(
    d,
    redo ? [...past, draft] : past.slice(0, -1),
    redo ? future.slice(0, -1) : [...future, draft],
    armed && !!d.selection?.count,
  )
  return true
}
export function reset() {
  const {
    session,
    draft: { o },
  } = patch()
  edit(
    {
      o: { ...defaults(), auto: o.auto },
      selection: session?.tab.doc.marquee?.active,
      include: undefined,
      exclude: undefined,
      invert: false,
      protection: undefined,
    },
    o.auto,
  )
}
export function weakSelection() {
  const { session, results, choice } = patch(),
    r = results[choice]
  if (!session || !r) return
  const m = pixels(session.tab.doc, r.box, (x, y) => {
    const i = index(r.box, x, y)
    return r.requested[i] && r.confidence[i]! < 150 ? 255 : 0
  })
  update({ weak: m })
}
function merge(old: FillResult, r: FillResult, m: Mask) {
  const { box: b } = r
  if (old.box.width !== b.width || old.box.height !== b.height) return
  for (let i = 0; i < r.coverage.length; i++) {
    if (at(m, b.x + (i % b.width), b.y + Math.floor(i / b.width))) continue
    r.confidence[i] = old.confidence[i]!
    r.coverage[i] = old.coverage[i]!
    for (let c = 0; c < 3; c++) r.rgb[3 * i + c] = old.rgb[3 * i + c]!
    const k = old.offsets[i]!
    if (k < 0) r.offsets[i] = -1
    if (k >= 0) {
      const f = old.field
      r.offsets[i] = index(r.field, f.x + (k % f.width), f.y + Math.floor(k / f.width))
    }
  }
  r.usage.fill(0)
  let total = 0,
    score = 0
  for (let i = 0; i < r.offsets.length; i++) {
    if (!r.requested[i]) continue
    const j = r.offsets[i]!
    if (j >= 0) r.usage[j] = r.usage[j]! + 1
    total++
    score += r.confidence[i]!
  }
  r.score = score / Math.max(1, total) / 255
  r.missing = r.requested.reduce((sum, x, i) => sum + Number(!!x && !r.coverage[i]), 0)
}
export function apply() {
  const { session: s, results, choice, progress, draft: d, confirm } = patch(),
    r = results[choice]
  if (!s || !compatible(s) || progress) return
  if (!r || r.quality !== d.o.final) {
    void calculate('final')
    return
  }
  if (r.missing && !confirm) {
    update({ confirm: true, message: 'ptPartial' })
    return
  }
  try {
    commit(s.tab, d, r)
    closePatch(false)
  } catch (e) {
    error(e)
  }
}
export async function calculate(mode: 'preview' | 'alternatives' | 'final' | 'weak' = 'preview') {
  const { session: s, draft: d, results, choice, weak } = patch()
  if (!s || !compatible(s) || !d.selection?.count) return
  const revision = invalidate(),
    controller = new AbortController()
  job = controller
  const live = () => !controller.signal.aborted && compatible(s) && patch().revision === revision
  const old = results[choice],
    quality = mode === 'final' || mode === 'weak' ? d.o.final : d.o.quality
  const rebuild = mode === 'weak' && old && old.quality !== quality
  let base = old
  const list: FillResult[] = []
  if (mode !== 'weak') update({ weak: undefined })
  update({
    revision,
    armed: true,
    progress: { stage: 'ptPreparing' },
    message: undefined,
    confirm: false,
  })
  try {
    for (let i = 0; i < (mode === 'alternatives' ? 3 : rebuild ? 2 : 1); i++) {
      await new Promise((resolve) => setTimeout(resolve, 0))
      if (!live()) return
      const seed =
        (mode === 'final' || mode === 'weak' ? (old?.seed ?? d.o.seed) : d.o.seed) +
        (mode === 'weak' ? (rebuild && !i ? 0 : 1009) : i * 7919)
      const input = prepare(s.snapshot, { ...d, o: { ...d.o, quality, seed } })
      const task: Task = {
        input,
        taskId: ++serial,
        sessionId: s.id,
        sourceRevision: s.tab.doc.revision,
        targetRevision: s.tab.doc.revision,
        documentId: s.tab.doc.id,
        revision,
      }
      const r = await run(
        task,
        (progress) => {
          if (live()) update({ progress })
        },
        controller.signal,
      )
      if (!live()) return
      if (rebuild && !i) {
        base = r
        continue
      }
      if (weak && base && mode === 'weak') merge(base, r, weak)
      if (!list.some((v) => v.rgb.every((x, i) => x === r.rgb[i]))) list.push(r)
      if (mode === 'alternatives') update({ results: list.slice(), choice: 0 })
    }
    const r = list[0]!
    update({
      results: list,
      choice: 0,
      progress: undefined,
      message: r.missing
        ? 'ptPartial'
        : r.fallback
          ? 'hlFallback'
          : r.score < 0.45
            ? 'hlLowScore'
            : mode === 'final' && d.o.auto
              ? 'ptReviewHigh'
              : 'ptPreview',
    })
    if (
      (mode === 'final' && !d.o.auto && !r.missing) ||
      (!d.o.auto && !d.o.review && !r.missing && mode === 'preview')
    )
      apply()
  } catch (e) {
    if (live()) error(e)
  }
}
