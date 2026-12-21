import type { Action } from '../core/commands/layers'
import { LayerTree } from '../core/layer/tree'
import { plan } from '../core/layer/operations'
import type { Tab } from '../stores/workspace'
import { maskActive } from '../stores/brush'
import { attached, coverage, inDocument, type AlphaMask } from '../engines/clipboard/mask'
import { matrix, project, identity } from '../engines/transform/matrix'
import { build, combine, walk, type Mode, type Tile } from '../engines/selection/mask'
import { same } from '../engines/lasso/raster'
import {
  createMask,
  linkMask,
  shiftMask,
  editMask,
  maskBytes,
  type Creation,
} from '../engines/masks/raster'
import { publish } from './smart'
import { layer, existing } from './layerMask'
import { active, record } from './selection'
import { resources } from './resources'
import { trackMaskEdit } from './maskSession'
import { currentMaskTask, compute, maskTask } from './maskJobs'

export function accessMask(t: Tab) {
  const l = layer(t),
    tree = new LayerTree(t.doc.layers),
    m = l.pasteMask
  const view =
    t.selected.length === 1 && !t.pending && !t.solo && l.type !== 'background' && tree.visible(l)
  const edit = view && tree.allowed(l, 'pixels')
  const special = !!(l.retouch || l.localFilter)
  const simple =
    edit &&
    !special &&
    tree.allowed(l, 'alpha') &&
    !!l.resourceId &&
    !l.smart &&
    (l.type === 'image' || l.type === 'raster') &&
    !l.clip &&
    !t.doc.layers.some((p) => p.clip?.base === l.id) &&
    !l.effects?.length &&
    !l.style?.effects.length &&
    !l.projection &&
    l.transform.every((v, i) => v === [1, 0, 0, 1, 0, 0][i]) &&
    Number.isInteger(l.x) &&
    Number.isInteger(l.y)
  return {
    l,
    m,
    view,
    edit,
    special,
    create: edit && !m && !special,
    bake: simple,
    move: edit && !!m && !m.linked && tree.allowed(l, 'position'),
  }
}
export function replace(t: Tab, type: Action, m?: AlphaMask, editing = maskActive(t)) {
  const l = layer(t)
  if (m === l.pasteMask || !currentMaskTask(t)) return
  const before = maskActive(t)
  const layers = t.doc.layers.map((p) =>
    p === l
      ? { ...l, pasteMask: m, modifiedAt: Date.now(), thumbnailRevision: l.thumbnailRevision + 1 }
      : p,
  )
  if (maskBytes(layers, t.doc.marquee) > 192 * 1024 ** 2) throw Error('tooLarge')
  publish(t, type, { ...t.doc, layers })
  trackMaskEdit(t, editing, before)
}
export function addMask(t: Tab, k: Creation) {
  const { l, create } = accessMask(t)
  if (!create || !currentMaskTask(t)) return
  replace(t, 'lmAdd', createMask(l, t.doc, k, active(t)), true)
}
export function changeMask(t: Tab, cmd: 'toggle' | 'invert' | 'link' | 'delete') {
  const { l, m, edit, special } = accessMask(t)
  if (!m || !edit) return
  switch (cmd) {
    case 'toggle':
      return replace(t, m.enabled === false ? 'lmEnable' : 'lmDisable', {
        ...m,
        enabled: m.enabled === false,
      })
    case 'invert':
      return replace(t, 'smInvertMask', { ...m, inverted: !m.inverted })
    case 'link':
      return replace(t, m.linked ? 'lmUnlink' : 'lmLink', linkMask(l, m, !m.linked))
    case 'delete':
      if (!special) replace(t, 'smRemoveMask', undefined, false)
  }
}
export function moveMask(t: Tab, x: number, y: number) {
  const { m, move } = accessMask(t)
  if (m && move) replace(t, 'lmMove', shiftMask(m, x, y))
}
export async function fillMask(t: Tab, value: number | 'invert', all = false) {
  const { m, l, edit } = accessMask(t)
  if (!m?.pixels || !edit || m.enabled === false) return
  const v = all
    ? editMask(l, m, undefined, value)
    : await compute(t, () => editMask(l, m, active(t), value), value)
  if (v && v !== m) replace(t, value === 'invert' ? 'smInvertMask' : 'lmFill', v)
}
export async function loadMask(t: Tab, mode: Mode = 'replace', effective = false) {
  if (!layer(t).pasteMask || !currentMaskTask(t)) return
  const m = await compute(t, () => existing(t, effective), undefined, effective)
  if (!m || !currentMaskTask(t)) return
  const result = combine(active(t), m, mode)
  if (!same(active(t), result) || t.doc.marquee?.alphaSource)
    record(t, 'smLoadMask', { active: result })
}

// Bake only at native integer pixel centers. Keep a hidden, unmodified source for transfers.
export async function bake(t: Tab, transfer = false) {
  const { l, m, bake: allowed } = accessMask(t)
  if (
    (l.type !== 'image' && l.type !== 'raster') ||
    !allowed ||
    !currentMaskTask(t) ||
    (transfer ? !!m : !m || m.enabled === false)
  )
    return
  const before = maskActive(t)
  const backup = transfer ? plan(t.doc, t.selected, { kind: 'duplicateLayer' }) : undefined
  if (transfer && !backup) throw Error('lmFail')
  const fork = resources.fork(l.resourceId, l)
  let committed = false
  try {
    const result = await maskTask(t, async (signal) => {
      const tiles: Record<number, Tile> = {},
        boxes: number[][] = []
      const read = m ? coverage(inDocument(l, m)) : undefined,
        transform = matrix(l)
      walk(l, (...box) => boxes.push(box))
      let start = performance.now()
      for (const box of boxes) {
        if (signal.aborted) throw Error('cancel')
        const [k, x, y, w, h] = box as [number, number, number, number, number]
        const original = fork.read(k, x, y, w, h),
          data = new Uint8ClampedArray(original)
        const alpha = transfer ? new Uint8Array(w * h) : undefined
        let changed = false
        for (let j = 0; j < w * h; j++) {
          const i = j * 4 + 3,
            a = data[i]!
          if (alpha) alpha[j] = a
          if (!a) continue
          if (transfer) data[i] = 255
          else {
            const p = project(transform, { x: x + (j % w) + 0.5, y: y + Math.floor(j / w) + 0.5 })
            data[i] = Math.round(a * read!(p.x, p.y))
          }
          changed ||= data[i] !== a
        }
        if (alpha) tiles[k] = alpha
        if (changed) fork.bitmap.write(k, { x, y, width: w, height: h, data })
        if (performance.now() - start >= 16) {
          await new Promise(requestAnimationFrame)
          start = performance.now()
        }
      }
      return { pixels: transfer ? build(l, 0, (k) => tiles[k]) : undefined }
    })
    if (!result || !currentMaskTask(t)) return
    const mask = result.pixels ? { ...attached(l, result.pixels), transform: identity } : undefined
    const layers = (backup?.after.layers ?? t.doc.layers).map((p) =>
      p.id === l.id
        ? {
            ...l,
            resourceId: fork.id,
            pasteMask: mask,
            contentRevision: l.contentRevision + 1,
            thumbnailRevision: l.thumbnailRevision + 1,
            modifiedAt: Date.now(),
          }
        : p.id === backup?.after.activeLayerId
          ? { ...p, visible: false }
          : p,
    )
    if (maskBytes(layers, t.doc.marquee) > 192 * 1024 ** 2) throw Error('tooLarge')
    publish(t, transfer ? 'lmTransfer' : 'lmApply', { ...t.doc, layers })
    committed = true
    trackMaskEdit(t, transfer, before)
  } finally {
    if (!committed) resources.release(fork.id)
  }
}
