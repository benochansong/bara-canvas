import type { MenuItem } from '../menus/MenuBar'
import type { TextKey } from '../../i18n'
import { getTab } from '../../services/selection'
import { transparency } from '../../services/selectedPixels'
import { accessMask, addMask, bake, changeMask, loadMask, fillMask } from '../../services/masks'
import { maskUI, maskView, useMasks } from '../../services/maskSession'
import { gray, ink, maskActive } from '../../stores/brush'
import type { Tab } from '../../stores/workspace'
import { target } from '../../services/brush'
import { enter, unavailable } from '../refine/Entry'
import { askTransfer, copyMask, accepts } from '../../services/maskTransfer'
import { appearance, canTransform, startDraft } from '../../services/maskEditor'
import { showPanel } from '../layout/store'

export function safely(fn: () => unknown) {
  const fail = () => maskUI({ failure: 'lmFail' })
  try {
    Promise.resolve(fn()).catch(fail)
  } catch {
    fail()
  }
}
export function maskMenu(tab?: Tab, busy = false) {
  const list: MenuItem[] = [],
    a = tab && accessMask(tab),
    m = a?.m,
    selection = !!tab?.doc.marquee?.active
  const mutable = !!(m && a?.edit),
    enabled = !!(mutable && m?.enabled !== false)
  const item = (
    key: TextKey,
    ok: boolean,
    fn: (t: Tab) => unknown,
    hint?: TextKey,
    shortcut?: string,
  ) => {
    list.push({
      key,
      section: 'smMask',
      disabled: !ok || busy,
      shortcut,
      hint: !ok ? hint : undefined,
      run: () => {
        if (tab && ok && !busy) safely(() => fn(tab))
      },
    })
  }
  for (const k of ['lmReveal', 'lmHide', 'lmShowSelection', 'lmHideSelection'] as const)
    item(k, !!a?.create && (k === 'lmReveal' || k === 'lmHide' || selection), (t) => addMask(t, k))
  item('lmSource', !!a?.view && !!a.l.resourceId, (t) =>
    transparency(t, t.doc.activeLayerId, false, true),
  )
  item(
    'lmTransfer',
    !!a?.create && a.bake,
    (t) => maskUI({ confirm: { t, action: 'lmTransfer' } }),
    'lmUnsupported',
  )
  item(m?.enabled === false ? 'lmEnable' : 'lmDisable', mutable, (t) => changeMask(t, 'toggle'))
  item(
    'smInvertMask',
    mutable,
    (t) => changeMask(t, 'invert'),
    undefined,
    tab && maskActive(tab) ? 'Ctrl+I' : undefined,
  )
  item(m?.linked ? 'lmUnlink' : 'lmLink', mutable, (t) => changeMask(t, 'link'))
  item('lmInvertArea', enabled && selection && !!m?.pixels, (t) => fillMask(t, 'invert'))
  for (const [k, op] of [
    ['smLoadMask', 'replace'],
    ['lmAddSelection', 'add'],
    ['lmSubtract', 'subtract'],
    ['lmIntersect', 'intersect'],
  ] as const)
    item(k, !!m && (op === 'replace' || op === 'add' || selection), (t) => loadMask(t, op))
  for (const [key, value] of [
    ['lmWhite', 255],
    ['lmBlack', 0],
    ['lmGray', 128],
    ['lmFront', 'foreground'],
    ['lmBack', 'background'],
  ] as const)
    item(key, enabled && !!m?.pixels, (t) =>
      fillMask(t, typeof value === 'number' ? value : gray(ink(value).hex)),
    )
  item('lmReset', enabled && !!m?.pixels, (t) => fillMask(t, 255, true))
  for (const [key, view] of [
    ['lmOnly', 'only'],
    ['lmOverlay', 'overlay'],
  ] as const)
    item(key, !!m, (t) => {
      target(t, true)
      maskView(useMasks.getState().view === view ? 'normal' : view)
      if (view === 'overlay') showPanel('properties')
    })
  item('lmProperties', !!m, (t) => {
    target(t, true)
    showPanel('properties')
  })
  item('lmRefine', enabled && !unavailable(tab) && !a?.special, (t) => enter(t, true))
  item(
    'lmApply',
    enabled && !!a?.bake,
    (t) => maskUI({ confirm: { t, action: 'lmApply' } }),
    !enabled ? 'lmReenable' : 'lmUnsupported',
  )
  item(
    'smRemoveMask',
    mutable && !a?.special,
    (t) => maskUI({ confirm: { t, action: 'smRemoveMask' } }),
    a?.special ? 'lmNeeded' : undefined,
  )
  const raster = !!m?.pixels,
    editable = raster && mutable,
    clip = useMasks.getState()
  item('mxTransform', !!tab && canTransform(tab), (t) => startDraft(t, 'mxTransform'), 'brLocked')
  item('mxRefine', editable, (t) => startDraft(t, 'mxRefine'))
  item('mxGradient', editable, (t) => startDraft(t, 'mxGradient'))
  item('mxCopy', raster, (t) => copyMask(t))
  item('mxPaste', !!clip.clipboard && !!tab && accepts(tab, tab.doc.activeLayerId), (t) =>
    askTransfer(t, 'mxPaste'),
  )
  item('mxDuplicate', raster, (t) => askTransfer(t, 'mxDuplicate'))
  item('mxMove', editable && !a?.special, (t) => askTransfer(t, 'mxMove'))
  item('mxCopyProps', raster, (t) => copyMask(t, true))
  item('mxPasteProps', editable && !!clip.properties, (t) =>
    appearance(t, clip.properties!, 'mxPasteProps'),
  )
  for (const [k, op] of [
    ['mxRawSel', 'replace'],
    ['mxFinalSel', 'replace'],
    ['mxFinalAdd', 'add'],
    ['mxFinalSub', 'subtract'],
    ['mxFinalAnd', 'intersect'],
  ] as const)
    item(k, raster && (selection || op === 'replace' || op === 'add'), (t) =>
      loadMask(t, op, k !== 'mxRawSel'),
    )
  return list
}
export function confirmMask(remove = false) {
  const c = useMasks.getState().confirm
  maskUI({ confirm: undefined })
  if (!c || getTab()?.doc !== c.t.doc) return
  safely(() => (remove ? changeMask(c.t, 'delete') : bake(c.t, c.action === 'lmTransfer')))
}
