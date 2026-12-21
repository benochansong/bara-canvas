import type { Action } from '../core/commands/layers'
import { LayerTree } from '../core/layer/tree'
import { inDocument, maskSchema, type AlphaMask } from '../engines/clipboard/mask'
import { hydrate } from '../engines/masks/feather'
import { defaultGradient, emptyEdges, type Edges } from '../engines/masks/edits'
import { calculate, type Work, type Session, type Tool, type Result } from '../engines/masks/studio'
import { resetTransform, unchanged } from '../engines/masks/geometry'
import { linkMask } from '../engines/masks/raster'
import { maskActive, useBrush } from '../stores/brush'
import { useWorkspace, type Tab } from '../stores/workspace'
import { usePaintPreview, target } from './brush'
import { maskUI, useMasks, maskView } from './maskSession'
import { accessMask, replace } from './masks'
import { currentMaskTask } from './maskJobs'
import { showPanel } from '../workspace/layout/store'
export const draft = () => useMasks.getState().draft
let job = 0,
  worker: Worker | undefined,
  timer: ReturnType<typeof setTimeout> | undefined
function stop() {
  clearTimeout(timer)
  worker?.terminate()
  worker = undefined
}
export function cancelDraft() {
  stop()
  if (usePaintPreview.getState().frame?.cancel === cancelDraft)
    usePaintPreview.setState({ frame: undefined })
  const s = draft()
  if (s)
    maskUI({
      draft: undefined,
      ...(currentMaskTask(s.tab) && maskActive(s.tab) ? { view: s.previous } : {}),
    })
}
function fail() {
  cancelDraft()
  maskUI({ failure: 'mxBad' })
}
export function canRefineMask(t: Tab) {
  const { m, edit } = accessMask(t)
  return !!m?.pixels && edit
}
export function canTransform(t: Tab) {
  const a = accessMask(t),
    tree = new LayerTree(t.doc.layers)
  return !!(
    a.edit &&
    a.m?.pixels &&
    tree.allowed(a.l, 'position') &&
    tree.allowed(a.l, 'transform')
  )
}
export function startDraft(t: Tab, kind: Tool, panel = true) {
  const { l, m, edit } = accessMask(t)
  if (
    draft() ||
    !edit ||
    !m?.pixels ||
    !currentMaskTask(t) ||
    (kind === 'mxTransform' && !canTransform(t))
  )
    return
  usePaintPreview.getState().frame?.cancel()
  useMasks.getState().cancel?.()
  const previous = useMasks.getState().view
  target(t, true)
  maskView('normal')
  const s: Session = {
    id: crypto.randomUUID(),
    tab: t,
    l,
    source: m,
    mask: m,
    shown: m,
    kind,
    action: kind,
    edges: { ...emptyEdges },
    gradient: defaultGradient(t.doc),
    lock: true,
    previous,
    preview: 'mxNormal',
    raw: false,
    compare: 'mxAfter',
    split: 50,
    hold: false,
    job: ++job,
    pending: false,
    finish: false,
  }
  maskUI({ draft: s })
  if (panel) showPanel('properties')
  if (kind === 'mxGradient') changeDraft({})
  return s
}
export function displayDraft(
  patch: Partial<Pick<Session, 'preview' | 'compare' | 'split' | 'hold' | 'raw' | 'lock'>>,
) {
  const s = draft()
  if (s) maskUI({ draft: { ...s, ...patch } })
}
export function applyDraft() {
  const s = draft()
  if (!s) return
  if (s.pending) {
    maskUI({ draft: { ...s, finish: true } })
    return
  }
  cancelDraft()
  if (!currentMaskTask(s.tab) || !maskActive(s.tab) || unchanged(s.source, s.shown)) return
  try {
    maskSchema.parse(s.shown)
    replace(s.tab, s.action, s.shown, true)
  } catch {
    fail()
  }
}
function actionFor(v: Edges): Action {
  const keys = (Object.keys(v) as (keyof Edges)[]).filter((k) => v[k] !== 0)
  if (keys.length !== 1) return 'mxRefine'
  return (
    {
      expand: 'mxExpand',
      contract: 'mxContract',
      smooth: 'mxSmooth',
      contrast: 'mxContrast',
      shift: 'mxShift',
    } as const
  )[keys[0]!]
}
export function changeDraft(
  patch: Partial<Pick<Session, 'mask' | 'edges' | 'gradient' | 'action'>>,
) {
  const prev = draft()
  if (!prev || !currentMaskTask(prev.tab)) return cancelDraft()
  const s = { ...prev, ...patch, job: ++job, pending: true, finish: false }
  if (patch.edges) s.action = actionFor(patch.edges)
  stop()
  const { mask: m, tab: t } = s
  if (!maskSchema.safeParse(m).success) return fail()
  const world = inDocument(s.l, m).transform
  const warm = !!(
    m.feather &&
    m.density &&
    (m.feather !== s.source.feather ||
      s.kind === 'mxTransform' ||
      s.kind === 'mxGradient' ||
      s.kind === 'mxRefine' ||
      !s.source.density)
  )
  const data: Work = {
    id: s.id,
    job: s.job,
    document: t.doc.id,
    revision: t.doc.revision,
    mask: m,
    world,
    width: t.doc.width,
    height: t.doc.height,
    edges: s.kind === 'mxRefine' ? s.edges : undefined,
    gradient: s.kind === 'mxGradient' ? s.gradient : undefined,
    selection: s.kind === 'mxGradient' ? t.doc.marquee?.active : undefined,
    warm,
  }
  const show = (r: Result) => {
    const d = draft()
    if (!d || d.id !== s.id || d.job !== s.job || !currentMaskTask(t)) return
    const shown = r.pixels ? { ...m, pixels: r.pixels } : m
    if (r.patches.length) hydrate({ ...shown, transform: world }, r.patches)
    const doc = {
      ...t.doc,
      layers: t.doc.layers.map((l) =>
        l === s.l ? { ...l, pasteMask: shown, thumbnailRevision: l.thumbnailRevision + 1 } : l,
      ),
    }
    usePaintPreview.setState({
      frame: { source: t.doc, session: t.session, doc, cancel: cancelDraft },
    })
    maskUI({ draft: { ...d, shown, pending: false } })
    if (d.finish) applyDraft()
  }
  maskUI({ draft: s })
  const work = warm || !!(data.edges && Object.values(data.edges).some(Boolean)) || !!data.gradient
  if (!work || typeof Worker === 'undefined' || (!warm && m.width * m.height < 130000)) {
    try {
      show(calculate(data))
    } catch {
      fail()
    }
    return
  }
  timer = setTimeout(() => {
    if (draft()?.job !== s.job) return
    try {
      const w = (worker = new Worker(new URL('../workers/maskPreview.worker.ts', import.meta.url), {
        type: 'module',
      }))
      w.onerror = w.onmessageerror = () => {
        if (worker === w) fail()
      }
      w.onmessage = ({ data: r }) => {
        if (worker !== w) return
        stop()
        if (
          r.id !== data.id ||
          r.document !== data.document ||
          r.maskId !== m.id ||
          r.revision !== data.revision ||
          r.job !== data.job
        )
          return fail()
        show(r.result)
      }
      w.postMessage(data)
    } catch {
      fail()
    }
  }, 50)
}
export function changeAppearance(t: Tab, key: 'density' | 'feather', n: number) {
  if (!Number.isFinite(n)) return
  if (!draft()) startDraft(t, key === 'density' ? 'mxDensity' : 'mxFeather', false)
  const s = draft()
  if (!s) return
  const value = Math.max(0, Math.min(key === 'density' ? 100 : 1000, n))
  changeDraft({ mask: { ...s.mask, [key]: key === 'density' ? value / 100 : value } })
}
export function appearance(
  t: Tab,
  value: Pick<AlphaMask, 'density' | 'feather'>,
  action: Action = 'mxPreset',
) {
  const d = draft() ?? startDraft(t, 'mxPreset', false)
  if (!d) return
  changeDraft({ action, mask: { ...d.mask, density: value.density, feather: value.feather } })
  if (d.kind === 'mxPreset') applyDraft()
}
export function resetMask(
  t: Tab,
  key: 'mxResetDensity' | 'mxResetFeather' | 'mxResetTransform' | 'mxResetAppearance' | 'mxReset',
) {
  const { m, edit, l } = accessMask(t)
  if (!edit || !m?.pixels) return
  const geometry = key === 'mxReset' || key === 'mxResetTransform'
  if (geometry && !canTransform(t)) return
  let next = geometry ? resetTransform(m) : m
  if (key === 'mxReset') next = { ...linkMask(l, next, true), inverted: false, enabled: true }
  if (key !== 'mxResetTransform')
    next = {
      ...next,
      density: key === 'mxResetFeather' ? m.density : 1,
      feather: key === 'mxResetDensity' ? m.feather : 0,
    }
  if (!unchanged(m, next)) replace(t, key, next)
}
function stale() {
  const s = draft()
  if (s && (!currentMaskTask(s.tab) || !maskActive(s.tab))) cancelDraft()
}
useWorkspace.subscribe(stale)
useBrush.subscribe(stale)
