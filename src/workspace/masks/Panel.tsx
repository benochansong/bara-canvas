import { useRef, useLayoutEffect, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { startDrag, endDrag } from './Transfer'
import { Advanced, SessionPanel } from './Controls'
import { Link2, Unlink } from 'lucide-react'
import { Dialog } from '../../components/Dialog'
import { type Layer } from '../../core/layer/model'
import { useText, type TextKey } from '../../i18n'
import { coverage, inDocument } from '../../engines/clipboard/mask'
import { target, usePaintPreview, onMask } from '../../services/brush'
import { useInk, gray, grayHex, choose } from '../../stores/brush'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { getTab } from '../../services/selection'
import { accessMask, addMask, changeMask, loadMask } from '../../services/masks'
import { maskUI, maskView, useMasks } from '../../services/maskSession'
import { maskMenu, safely, confirmMask } from './commands'
import './mask.css'

function Thumbnail({ tab, l, large = false }: { tab: Tab; l: Layer; large?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null),
    t = useText()
  const width = large ? 156 : 36,
    height = large ? 96 : 32
  useLayoutEffect(() => {
    const c = ref.current!,
      g = c.getContext('2d')!
    const paint = (row: Layer) => {
      const m = row.pasteMask
      if (!m) return
      const read = coverage(inDocument(row, m)),
        img = g.createImageData(width, height)
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const i = 4 * (y * width + x)
          img.data[i] =
            img.data[i + 1] =
            img.data[i + 2] =
              read(((x + 0.5) * tab.doc.width) / width, ((y + 0.5) * tab.doc.height) / height) * 255
          img.data[i + 3] = 255
        }
      g.putImageData(img, 0, 0)
    }
    paint(l)
    if (l.id !== tab.doc.activeLayerId) return
    let frame = 0
    const off = usePaintPreview.subscribe(() => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const v = usePaintPreview.getState().frame
        paint(v?.source === tab.doc ? (v.doc.layers.find((p) => p.id === l.id) ?? l) : l)
      })
    })
    return () => {
      off()
      cancelAnimationFrame(frame)
    }
  }, [tab.doc, l, width, height])
  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      aria-label={large ? t.lmPreview : t.smMask}
      className={
        large
          ? 'lm-preview'
          : 'sm-thumb' + (tab.doc.activeLayerId === l.id && onMask(tab) ? ' br-target' : '')
      }
    />
  )
}
const quickKeys: TextKey[] = [
  'mxTransform',
  'mxRefine',
  'mxGradient',
  'mxCopy',
  'mxPaste',
  'mxDuplicate',
  'mxMove',
  'lmEnable',
  'lmDisable',
  'lmLink',
  'lmUnlink',
  'smInvertMask',
  'smLoadMask',
  'lmOnly',
  'lmOverlay',
  'lmRefine',
  'lmProperties',
  'lmApply',
  'smRemoveMask',
]
function Popup({ tab, x, y, close }: { tab: Tab; x: number; y: number; close: () => void }) {
  const t = useText(),
    ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const menu = ref.current!,
      box = menu.getBoundingClientRect()
    menu.style.left = Math.max(4, Math.min(x, innerWidth - box.width - 6)) + 'px'
    menu.style.top = Math.max(4, Math.min(y, innerHeight - box.height - 6)) + 'px'
    menu.querySelector<HTMLButtonElement>('button:enabled')?.focus()
    const hide = (e: PointerEvent) => {
      if (!menu.contains(e.target as Node)) close()
    }
    window.addEventListener('pointerdown', hide)
    return () => window.removeEventListener('pointerdown', hide)
  }, [x, y, close])
  function key(e: KeyboardEvent) {
    const list = Array.from(ref.current!.querySelectorAll<HTMLButtonElement>('button:enabled'))
    const i = list.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Escape' || e.key === 'Tab') close()
    else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key))
      list[
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? list.length - 1
            : (i + list.length + (e.key === 'ArrowUp' ? -1 : 1)) % list.length
      ]?.focus()
    else return
    e.preventDefault()
    e.stopPropagation()
  }
  return createPortal(
    <div
      role="menu"
      className="dropdown lm-popup"
      ref={ref}
      onKeyDown={key}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {maskMenu(tab)
        .filter((v) => quickKeys.includes(v.key))
        .map((v) => (
          <button
            role="menuitem"
            key={v.key}
            disabled={v.disabled}
            title={v.hint && t[v.hint]}
            onClick={() => {
              close()
              v.run?.()
            }}
          >
            {t[v.key]}
          </button>
        ))}
    </div>,
    document.body,
  )
}
export function MaskThumb({ tab, l }: { tab: Tab; l: Layer }) {
  const t = useText(),
    [pos, open] = useState<{ x: number; y: number }>()
  const m = l.pasteMask!
  const pick = () => {
    if (l.id !== tab.doc.activeLayerId || tab.selected.length !== 1)
      useWorkspace.getState().selectLayer(l.id)
    return getTab()!
  }
  const link = m.linked ? t.lmUnlink : t.lmLink
  return (
    <>
      <span
        className="lm-link"
        role="button"
        aria-label={link}
        title={link}
        tabIndex={0}
        onKeyDown={activate}
        onClick={(e) => {
          e.stopPropagation()
          safely(() => changeMask(pick(), 'link'))
        }}
      >
        {m.linked ? <Link2 /> : <Unlink />}
      </span>
      <span
        draggable={!!m.pixels}
        onDragStart={(e) => startDrag(e, pick())}
        onDragEnd={endDrag}
        className={'lm-target' + (m.enabled === false ? ' lm-off' : '')}
        role="button"
        tabIndex={0}
        aria-label={t.lmEdit}
        title={t.lmHint}
        onKeyDown={activate}
        onDoubleClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => {
          e.preventDefault()
          e.stopPropagation()
          target(pick(), true)
          open({ x: e.clientX, y: e.clientY })
        }}
        onClick={(e) => {
          e.stopPropagation()
          const a = pick()
          if (e.ctrlKey || e.metaKey)
            safely(() =>
              loadMask(
                a,
                e.altKey && e.shiftKey
                  ? 'intersect'
                  : e.shiftKey
                    ? 'add'
                    : e.altKey
                      ? 'subtract'
                      : 'replace',
              ),
            )
          else if (e.shiftKey) safely(() => changeMask(a, 'toggle'))
          else {
            target(a, true)
            if (e.altKey) maskView(useMasks.getState().view === 'only' ? 'normal' : 'only')
          }
        }}
      >
        <Thumbnail tab={tab} l={l} />
      </span>
      {pos && l.id === tab.doc.activeLayerId && (
        <Popup tab={tab} {...pos} close={() => open(undefined)} />
      )}
    </>
  )
}
function activate(e: KeyboardEvent<HTMLElement>) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.click()
  }
}
export function AddMask({ tab }: { tab: Tab }) {
  const t = useText()
  return (
    <button
      title={t.lmAddHint}
      aria-label={t.lmAdd}
      disabled={!accessMask(tab).create}
      onClick={(e) =>
        safely(() =>
          addMask(
            tab,
            tab.doc.marquee?.active
              ? e.altKey
                ? 'lmHideSelection'
                : 'lmShowSelection'
              : e.altKey
                ? 'lmHide'
                : 'lmReveal',
          ),
        )
      }
    >
      <svg className="lm-add" viewBox="0 0 18 18">
        <rect x="1" y="3" width="16" height="12" rx="2" fill="currentColor" />
        <circle cx="9" cy="9" r="4" fill="#191d24" />
      </svg>
    </button>
  )
}
export function MaskProperties({ tab }: { tab: Tab }) {
  const t = useText(),
    s = useMasks(),
    { l, m } = accessMask(tab),
    color = useInk((i) => i.foreground)
  if (!m) return null
  return (
    <div className="lm-panel">
      <strong>{t.lmProperties}</strong>
      <small>
        {l.name} · {m.width} × {m.height}
      </small>
      <details className="mx-preview" open>
        <summary>
          {t.lmPreview} · {t[m.enabled === false ? 'lmDisable' : 'lmEnable']} ·{' '}
          {t[m.linked ? 'lmLink' : 'lmUnlink']}
        </summary>
        <Thumbnail tab={tab} l={l} large />
      </details>
      {s.draft && !['mxDensity', 'mxFeather', 'mxPreset'].includes(s.draft.kind) && (
        <SessionPanel s={s.draft} />
      )}
      {(!s.draft || ['mxDensity', 'mxFeather', 'mxPreset'].includes(s.draft.kind)) && m.pixels && (
        <Advanced tab={tab} l={l} />
      )}
      {!s.draft && (
        <>
          <label>
            {t.lmValue}
            <input
              type="range"
              min={0}
              max={255}
              value={gray(color)}
              onChange={(e) =>
                choose('foreground', { hex: grayHex(e.target.valueAsNumber), alpha: 100 })
              }
            />
            <input
              type="number"
              min={0}
              max={255}
              aria-label={t.lmValue}
              value={gray(color)}
              onChange={(e) => {
                if (Number.isFinite(e.target.valueAsNumber))
                  choose('foreground', { hex: grayHex(e.target.valueAsNumber), alpha: 100 })
              }}
            />
          </label>
          <div className="lm-actions">
            {maskMenu(tab)
              .filter(
                (v) =>
                  (quickKeys.includes(v.key) &&
                    !v.key.startsWith('mx') &&
                    (!m.pixels
                      ? v.key !== 'lmProperties'
                      : ![
                          'lmProperties',
                          'smInvertMask',
                          'lmRefine',
                          'lmApply',
                          'smRemoveMask',
                        ].includes(v.key))) ||
                  v.key === 'lmReset',
              )
              .map((v) => (
                <button
                  key={v.key}
                  disabled={v.disabled}
                  title={v.hint && t[v.hint]}
                  aria-pressed={
                    v.key === 'lmOnly'
                      ? s.view === 'only'
                      : v.key === 'lmOverlay'
                        ? s.view === 'overlay'
                        : undefined
                  }
                  onClick={() => v.run?.()}
                >
                  {t[v.key]}
                </button>
              ))}
          </div>
          <label>
            {t.lmColor}
            <input
              type="color"
              value={s.color}
              onChange={(e) => maskUI({ color: e.target.value })}
            />
          </label>
          <label>
            {t.lmOpacity}
            <input
              type="range"
              min={0}
              max={100}
              value={s.opacity}
              onChange={(e) => maskUI({ opacity: e.target.valueAsNumber })}
            />
            {s.opacity}%
          </label>
          <select
            value={+s.selected}
            aria-label={t.lmOverlay}
            onChange={(e) => maskUI({ selected: e.target.value === '1' })}
          >
            <option value="0">{t.lmHidden}</option>
            <option value="1">{t.lmShow}</option>
          </select>
          <button onClick={() => target(tab, false)}>{t.lmLayer}</button>
        </>
      )}
    </div>
  )
}
export function MaskDialog() {
  const t = useText(),
    { confirm: c, failure, cancel } = useMasks()
  const close = () => maskUI({ confirm: undefined, failure: undefined })
  if (failure)
    return (
      <Dialog title={t.smMask} dismiss={close}>
        <p>{t[failure]}</p>
        <button onClick={close}>{t.close}</button>
      </Dialog>
    )
  if (cancel)
    return (
      <div className="lm-busy">
        {t.lmBusy} <button onClick={cancel}>{t.cancel}</button>
      </div>
    )
  if (!c) return null
  const transfer = c.action === 'lmTransfer',
    remove = c.action === 'smRemoveMask',
    a = accessMask(c.t),
    disabled = !transfer && (!a.bake || a.m?.enabled === false)
  return (
    <Dialog title={t[c.action]} className="lm-dialog" dismiss={close}>
      <p>{transfer ? t.lmTransferInfo : t.lmWarning}</p>
      {disabled && <p>{a.m?.enabled === false ? t.lmReenable : t.lmUnsupported}</p>}
      <footer>
        <button onClick={close}>{t.cancel}</button>
        {remove && <button onClick={() => confirmMask(true)}>{t.lmDelete}</button>}
        <button className="primary" disabled={disabled} onClick={() => confirmMask()}>
          {transfer ? t.lmTransfer : t.lmConfirm}
        </button>
      </footer>
    </Dialog>
  )
}
