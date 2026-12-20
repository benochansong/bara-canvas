import { recordFault } from '../../services/faults'
import { create } from 'zustand'
import { Command, type Action } from '../../core/commands/layers'
import { validSize, type RasterDocument } from '../../core/document/model'
import { resources } from '../../services/resources'
import { startWork, endWork } from '../../services/history'
import { current, useWorkspace, type Tab } from '../../stores/workspace'
import { sideLimit } from '../file/registry'
import { move, requestNext } from '../transform/session'
import { processStats, type Progress } from './processing'
import type { TextKey } from '../../i18n'
import { crop, cropSize, validCrop, type RotationFit, rotatedBox, fitBox } from './geometry'
import type { Bounds, Point, Size } from '../../core/types/geometry'
import { mapQuad, pt, translate, validateQuad, type Quad } from '../transform/matrix'
import { roundSize, swapped, size, type Unit } from './units'
import type { Layer } from '../../core/layer/model'

export type ImageDialog =
  | 'size'
  | 'canvasSize'
  | 'trimImage'
  | 'rotateImage'
  | 'revealAll'
  | 'batchResize'
  | 'processingInfo'
  | 'cropSettings'
export const grids = [
  'none',
  'thirds',
  'gridLines',
  'diagonalLines',
  'triangles',
  'goldenRatio',
  'goldenSpiral',
  'centerCross',
] as const
export type CropState = {
  id: string
  tab: Tab
  box: Bounds
  angle: number
  ratioName: string
  lock: number
  custom: Size
  quad?: Quad
  line?: [Point, Point]
  straight: boolean
  vertical: boolean
  rotationFit: RotationFit
  fixed: boolean
  output: Size
  unit: Unit
  ppi: number
  method: Layer['interpolation']
  grid: (typeof grids)[number]
  turn: number
  opacity: number
  color: string
  guides: string
  divisions: number
  hide: boolean
  center: boolean
  measure: boolean
  straightened: boolean
}
interface UI {
  modal?: ImageDialog
  crop?: CropState
  problem?: TextKey
  next?: () => void
  worker?: AbortController
  fraction?: number
  dragging: boolean
}
export const useImage = create<UI>(() => ({ dragging: false }))
export const image = useImage.getState,
  setImage = useImage.setState
export const openImage = (modal?: ImageDialog) => setImage({ modal, problem: undefined })
export const workspace = useWorkspace.getState
export function errorKey(e: unknown): TextKey {
  const key =
    e instanceof Error &&
    [
      'invalidSize',
      'tooLarge',
      'emptyTrim',
      'unsupported',
      'canvasError',
      'badCrop',
      'decodeError',
      'exportError',
      'historyError',
      'badTransform',
    ].includes(e.message)
      ? (e.message as TextKey)
      : 'canvasError'
  recordFault(key, 'image', e)
  return key
}
export function recordImage(tab: Tab, action: Action, doc: RasterDocument, pending?: string) {
  const t = current(workspace())
  if (!t || t.session !== tab.session || t.stateId !== tab.stateId || !validSize(doc, sideLimit()))
    throw Error('invalidSize')
  if (doc === tab.doc) return
  if (
    !workspace().record(t.session, new Command(action, t, { doc, selected: t.selected }), pending)
  )
    throw Error('historyError')
}
export async function work(
  tab: Tab,
  fn: (
    signal: AbortSignal,
    tick: Progress,
    created: string[],
  ) => Promise<{ doc: RasterDocument; action: Action } | void>,
) {
  if (image().worker) return
  const worker = new AbortController(),
    id = crypto.randomUUID(),
    created: string[] = [],
    start = performance.now()
  let committed = false
  setImage({ worker, fraction: 0, problem: undefined })
  try {
    startWork(tab, id)
    const result = await fn(worker.signal, (fraction) => setImage({ fraction }), created)
    worker.signal.throwIfAborted()
    if (result) {
      recordImage(tab, result.action, result.doc, id)
      committed = true
      openImage()
    }
  } catch (e) {
    if (!worker.signal.aborted) setImage({ problem: errorKey(e) })
  } finally {
    if (!committed) for (const id of created) resources.release(id)
    endWork(tab, id, committed)
    processStats.ms = performance.now() - start
    setImage({ worker: undefined, fraction: undefined })
  }
}
export function initialCrop(tab: Tab): CropState {
  const { width, height, resolution } = tab.doc
  return {
    id: crypto.randomUUID(),
    tab,
    box: { x: 0, y: 0, width, height },
    angle: 0,
    ratioName: 'freeRatio',
    lock: 0,
    custom: size(1, 1),
    straight: false,
    straightened: false,
    vertical: false,
    rotationFit: 'validArea',
    fixed: false,
    output: size(width, height),
    unit: 'px',
    ppi: resolution,
    method: 'automatic',
    grid: 'thirds',
    turn: 0,
    opacity: 60,
    color: '#000000',
    guides: '#ffffff',
    divisions: 6,
    hide: false,
    center: true,
    measure: true,
  }
}
export const cropQuad = (s: CropState) => s.quad ?? rotatedBox(s.box, s.angle)
export function output(s: CropState) {
  return s.fixed ? roundSize(s.output) : cropSize(cropQuad(s))
}
export function cropPreview(s: CropState) {
  return validCrop(s.tab.doc, cropQuad(s), output(s), s.ppi)
}
export function updateCrop(patch: Partial<CropState>) {
  const s = image().crop
  if (s) {
    const crop = { ...s, ...patch }
    try {
      validateQuad(cropQuad(crop))
      if (!Number.isFinite(crop.angle) || Math.abs(crop.angle) > 36000) throw Error()
      setImage({ crop, problem: undefined })
    } catch {
      setImage({ problem: 'badCrop' })
    }
  }
}
export function setRatio(s: CropState, name: string, lock: number) {
  if (!Number.isFinite(lock) || lock < 0) return
  const b = fitBox(s.box, lock)
  updateCrop({
    lock,
    ratioName: name,
    output: s.fixed && lock ? size(s.output.width, s.output.width / lock) : s.output,
    box: { ...b, x: s.box.x + b.x, y: s.box.y + b.y },
    quad: undefined,
  })
}
export function swap(s: CropState) {
  const { width, height, x, y } = s.box
  const name = s.ratioName.includes(':')
    ? s.ratioName.split(':').reverse().join(':')
    : s.lock
      ? 'customRatio'
      : 'freeRatio'
  updateCrop({
    box: { width: height, height: width, x: x + (width - height) / 2, y: y + (height - width) / 2 },
    output: swapped(s.output),
    lock: s.lock ? 1 / s.lock : 0,
    custom: s.lock ? size(height, width) : swapped(s.custom),
    ratioName: name,
  })
}
export function startCrop() {
  const tab = current(workspace())
  if (!tab || tab.pending || image().crop) return
  workspace().selectTool('crop')
  setImage({ crop: initialCrop(tab), problem: undefined })
}
export function requestEdit(fn: () => void) {
  if (move().active) requestNext(fn)
  else if (image().crop) setImage({ next: fn })
  else fn()
}
export function selectEditorTool(tool: ReturnType<typeof workspace>['tool']) {
  if (tool === 'crop') startCrop()
  else workspace().selectTool(tool)
}
export function finishCrop(commit: boolean) {
  const s = image().crop
  if (!s) return
  const start = performance.now()
  try {
    if (commit) {
      const doc = crop(s.tab.doc, cropQuad(s), output(s), s.ppi, s.fixed ? s.method : undefined)
      recordImage(
        s.tab,
        s.quad ? 'perspectiveCrop' : s.straightened ? 'straighten' : 'cropImage',
        doc,
      )
    } else workspace().patch(s.tab.session, (t) => ({ ...t, view: s.tab.view }))
    const next = image().next
    workspace().selectTool('hand')
    setImage({
      crop: undefined,
      problem: undefined,
      next: undefined,
      dragging: false,
      modal: undefined,
    })
    processStats.ms = performance.now() - start
    next?.()
  } catch (e) {
    setImage({ problem: errorKey(e), next: undefined })
  }
}
export function cropKey(e: KeyboardEvent) {
  const s = image().crop
  if (!s || e.altKey || e.ctrlKey || e.metaKey) return false
  const key = e.key.toLowerCase()
  if (key === 'escape' || key === 'enter') finishCrop(key === 'enter')
  else if (key === 'x') swap(s)
  else if (key === 'o')
    updateCrop(
      e.shiftKey
        ? { turn: (s.turn + 1) % 4 }
        : { grid: grids[(grids.indexOf(s.grid) + 1) % grids.length] },
    )
  else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
    const step = e.shiftKey ? 10 : 1
    const d = pt(
      key === 'arrowleft' ? -step : key === 'arrowright' ? step : 0,
      key === 'arrowup' ? -step : key === 'arrowdown' ? step : 0,
    )
    updateCrop({
      box: { ...s.box, x: s.box.x + d.x, y: s.box.y + d.y },
      quad: s.quad ? mapQuad(translate(d.x, d.y), s.quad) : undefined,
    })
  } else return false
  return true
}
